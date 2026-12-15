import {paintTracks,sampleAtmosphere} from './meteorology.js'
import {plateLines,geologyAt} from './geology.js'
import {climateAt} from './climate.js'
import {currentAt} from './currents.js'
import {Matrix3} from 'three'
import {Vector3 as V} from 'three'
import {terrainHeight} from './terrain.js'
import {DAY,J2000,frame,rad,clamp,exoOrbit} from './catalog.js'
import {generatedOrbit} from './generate.js'
import {icon} from './icon.js'

const $=id=>document.getElementById(id)
const {PI,sin,cos,max,min,abs,round}=Math
const TAU=2*PI
const wrap=a=>a-TAU*Math.floor((a+PI)/TAU)
const direction=(a,b)=>new V(cos(a)*cos(b),sin(b),sin(a)*cos(b))
const height=(o,n)=>terrainHeight(n,o.k,o.seed,o.r,!!o.map,o.eq||o.temp||0)*o.r
const terrainScale=o=>min(o.r*.024,o.k===1?8.5:o.k===2?10:6)
const meters=h=>round(h*1000).toLocaleString('en-US')+' m'
const degrees=(v,a,b)=>abs(v/rad).toFixed(2)+'° '+(v<0?a:b)
const coast=['Coast',-54.099336,-15.125088]
const oceanPixel=(r,g,b)=>b>max(r,g)+13
const cardinal=['N','NE','E','SE','S','SW','W','NW']

function sunward(o,day){
  const d=o.generated?generatedOrbit(o.primary||o,day):o.star?exoOrbit(o,day):o.pos.clone()
  if(o.primary)d.add(generatedOrbit(o,day))
  return d.normalize().negate().applyMatrix3(frame(o,day).transpose())
}
function sheet(w,h){
  const el=document.createElement('canvas')
  el.width=w;el.height=h
  return el
}
// The map projection uses exactly the direction and height convention of
// the navigation and collision models. Work in short strips between inputs.
async function raster(o,w,image,valid){
  const h=w/2,terrain=sheet(w,h),ctx=terrain.getContext('2d',{willReadFrequently:true})
  if(image)ctx.drawImage(image,0,0,w,h)
  const pixels=ctx.getImageData(0,0,w,h),d=pixels.data
  const ocean=o.k===1?new Uint8Array(w*h):null
  if(ocean&&image)terrain.rgb=d.slice()
  const field=new Float32Array(w*h),x=new Float32Array(w),z=new Float32Array(w)
  const n=new V(),scale=terrainScale(o)
  for(let i=0;i<w;i++){
    const a=TAU*((i+.5)/w-.5)
    x[i]=cos(a);z[i]=sin(a)
  }
  let time=performance.now()
  for(let y=0;y<h;y++){
    const b=PI*(.5-(y+.5)/h),v=cos(b),k=sin(b)
    for(let i=0;i<w;i++)field[y*w+i]=height(o,n.set(x[i]*v,k,z[i]*v))/scale
    if(performance.now()-time>6){
      await new Promise(resolve=>setTimeout(resolve,0))
      if(!valid())return
      time=performance.now()
    }
  }
  for(let y=0;y<h;y++){
    const c=abs((y+.5)/h-.5)*2
    for(let i=0;i<w;i++){
      const j=y*w+i,k=4*j,t=field[j]
      const left=field[y*w+((i+w-1)%w)],right=field[y*w+((i+1)%w)]
      const up=field[max(0,y-1)*w+i],down=field[min(h-1,y+1)*w+i]
      const slope=.85*(right-left)+.69*(down-up)
      const shade=1+clamp(slope*2.16,-.46,.57)
      let r,g,b
      if(image){
        r=d[k];g=d[k+1];b=d[k+2]
        if(ocean&&t<=0&&oceanPixel(r,g,b))ocean[j]=1
      }else if(o.k===1){
        if(t<=0){
          ocean[j]=1
          const shore=(left+right+up+down)>0?1:0
          r=10+20*shore;g=40+91*shore+10*c;b=73+86*shore+15*c
        }else{
          const altitude=min(1,t*1.8)
          const dune=max(0,cos((c-.29)*13))*(1-altitude)
          r=54+99*altitude+78*dune;g=103+32*altitude+23*dune;b=79+25*altitude+7*dune
          const snow=clamp((t+.77*c*c-.49)*4,0,1)
          r+=(225-r)*snow;g+=(234-g)*snow;b+=(233-b)*snow
        }
        if(c>.84){
          const frost=clamp((c-.84)*9,0,1)
          r+=(195-r)*frost;g+=(222-g)*frost;b+=(234-b)*frost
        }
      }else{
        const mineral=o.tint||(o.k===6?0xcbe1eb:o.k===2?0xd48b56:0xaca7a1)
        const lift=.77+.64*t
        r=(mineral>>16)*lift;g=((mineral>>8)&255)*lift;b=(mineral&255)*lift
        if(o.k===6)b+=9
        if(o.k===2&&o.eq>1100&&t<-.23){r=252;g=107;b=44}
      }
      d[k]=r*shade;d[k+1]=g*shade;d[k+2]=b*shade;d[k+3]=255
    }
  }
  ctx.putImageData(pixels,0,0)
  terrain.ocean=ocean
  return terrain
}

// Orthographic east/north components need a cosine correction to point
// along the right track on a longitude/latitude chart. Keep the mask in
// chart space so an arrow never runs aground on a small island.
function flowChart(o,terrain,day,compact) {
  const w=terrain.width,h=terrain.height
  const arrows=sheet(w,h),ctx=arrows.getContext('2d')
  if(!terrain.ocean||o.map&&!terrain.rgb)return arrows
  const cols=compact?18:30,rows=cols/2,dx=w/cols,dy=h/rows
  ctx.lineCap=ctx.lineJoin='round'
  for(let j=0;j<rows;j++){
    const y=(j+.5)*dy,b=PI*(.5-y/h)
    if(abs(b)>1.39)continue
    for(let i=0;i<cols;i++){
      const x=(i+(j%2?.69:.31))*dx
      if(!terrain.ocean[Math.floor(y)*w+Math.floor(x)])continue
      const n=direction(TAU*(x/w-.5),b)
      const f=currentAt(o,n,day)
      if(!f||!(f.speed>.015))continue
      const size=dx*(.36+.31*clamp(f.speed/1.3,0,1))
      const stroke=dx*.063
      ctx.save()
      ctx.translate(x,y)
      ctx.rotate(Math.atan2(-f.north,f.east/cos(b)))
      ctx.beginPath()
      ctx.moveTo(-size*.48,0);ctx.lineTo(size*.52,0)
      ctx.moveTo(size*.52-stroke*2.1,-stroke*1.65);ctx.lineTo(size*.52,0);ctx.lineTo(size*.52-stroke*2.1,stroke*1.65)
      ctx.lineWidth=stroke*2.22;ctx.strokeStyle='#020b1b99';ctx.stroke()
      ctx.lineWidth=stroke;ctx.strokeStyle=f.temp<9?'#75caff':f.temp<21?'#a0f2e3':'#ffd492';ctx.stroke()
      ctx.restore()
    }
  }
  const p=ctx.getImageData(0,0,w,h)
  for(let i=0;i<terrain.ocean.length;i++)if(!terrain.ocean[i])p.data[i*4+3]=0
  ctx.putImageData(p,0,0)
  return arrows
}

// Shade in geographic coordinates, independently of the relief lighting.
function shadow(sun,canvas,ctx){
  const w=canvas.width,h=canvas.height,im=ctx.createImageData(w,h)
  for(let y=0;y<h;y++){
    const b=PI*(.5-y/h),sb=sin(b),cb=cos(b)
    for(let x=0;x<w;x++){
      const a=TAU*(x/w-.5)
      const light=(cos(a)*sun.x+sin(a)*sun.z)*cb+sb*sun.y
      const i=4*(y*w+x)
      im.data[i]=5;im.data[i+1]=12;im.data[i+2]=27
      im.data[i+3]=clamp(.48-3*light,0,1)*159
    }
  }
  ctx.putImageData(im,0,0)
}

export function initSurfaceMap(app){
  const s=app.state,cache=new Map()
  app.canSurvey=o=>!!o&&!o.gal&&!o.qso&&[0,1,2,6].includes(o.k)
  app.surfaceMap=(o=s.o)=>{
    if(!app.canSurvey(o))return
    if(s.panel==='surface'){app.close();return}
    app.open('surface')
    $('title').textContent=o.name+' · Surface map'
    const panel=$('panel')
    const current=s.o.id===o.id&&!s.map
    const day=()=> (s.date-J2000)/DAY
    let sunlight=sunward(o,day())
    const initial=current?{a:wrap(s.a),b:s.b}:{
      a:Math.atan2(sunlight.z,sunlight.x),b:Math.asin(clamp(sunlight.y,-1,1))}
    let a=initial.a,b=initial.b
    if(!current&&o.id==='u1:mw:0:2'){a=-160.2*rad;b=-28.2*rad}
    const points=o.id==='u1:mw:0:2'?[['Forest',-160.2,-28.2],['Rainforest',-56.045,6.18],['Dunes',-146.4,-27.18],['Snow peaks',-36.6,-11.4],['River',-44.229697,-14.02812],coast]:
      o.id==='u1:mw:0:0'?[['Lava lake',150,0],['South flank',150,-.12]]:o.id==='s3'?[['Alps',7,45.5],['Tibet',86.8,27.9],['Atlantic',-38,13]]:[]
    const ocean=o.k===1
    const active=()=>s.last?.obj===o?s.last.tracks||[]:[]
    const hasStorms=active().length>0
    panel.innerHTML=`<section id="geography">
      <div class="ground-tools"><span>Choose a landing site</span><label><input id="dayShade" type="checkbox" checked>Daylight</label>${ocean?'<label><input id="showCurrents" type="checkbox">Currents</label><label><input type="checkbox" id="stormMap" checked>Storms</label>':''}<label><input id="plates" type="checkbox">Plates</label><label><input id="showGrid" type="checkbox" checked>Grid</label></div>
      <div class="mapSheet"><canvas id="groundSheet" width="1024" height="512" tabindex="0" aria-label="Surface chart. Tap a site or use the arrow keys to move the marker"></canvas><div id="reliefProgress">Sampling terrain…</div></div>
      ${ocean?'<div id="flowTools" hidden><span id="flowKey">Cool<i></i>Warm</span><span id="flowValue"></span></div>':''}
      <div id="sitePresets">${hasStorms?'<button data-site="storm">Next storm</button>':''}${current?'<button data-site="current">'+icon('focus',14)+'Current position</button>':''}<button data-site="lit">${icon('star',14)}High noon</button>${points.map(([name],i)=>'<button data-site="'+i+'">'+name+'</button>').join('')}</div>
      <div id="geoData"><div><small>Latitude</small><b id="siteLat"></b></div><div><small>Longitude</small><b id="siteLon"></b></div><div><small>Elevation</small><b id="siteHeight"></b></div><div><small>Local light</small><b id="siteLight"></b></div></div>
      <div id="plateTools" hidden><span id="plateInfo"></span><div class="plateKey"><span>Convergent</span><span>Divergent</span><span>Transform</span></div><button id="boundary">Nearest boundary</button><button id="simulate">Simulate quake here</button></div>
      <div id="siteClimate"></div>
      <div class="arrival"><label>Altitude above terrain<select id="siteAltitude"><option value=".002">2 m</option><option value=".1" selected>100 m</option>${points.includes(coast)?'<option value=".57">570 m</option>':''}<option value="1">1 km</option><option value="10">10 km</option><option value="50">50 km</option></select></label>
        <div><button id="seeSite">${icon('eye',16)}View site</button><button class="cta" id="flySite">${icon('ship',16)}Fly here</button></div>
      </div>
      <small id="surveyNote">${o.id==='s3'?'Earth imagery with terrain from the elevation model':o.map?'Mapped surface with simulated relief':'Simulated terrain'} · Elevation relative to mean radius</small>
    </section>`
    const canvas=$('groundSheet'),ctx=canvas.getContext('2d')
    const valid=()=>canvas.isConnected&&s.panel==='surface'
    const w=canvas.width,h=canvas.height
    const mask=sheet(384,192),maskCtx=mask.getContext('2d')
    let base=cache.get(o.id),stopped=false
    const texture=o.map?app.view.texture(o.map):null
    const currents=$('showCurrents')
    let hover=null,shoreView=false
    const mappedColor=(lon,lat)=>{
      if(!base?.rgb)return null
      const x=Math.floor((.5+wrap(lon)/TAU)*base.width)%base.width
      const y=clamp(Math.floor((.5-lat/PI)*base.height),0,base.height-1)
      const j=4*(y*base.width+x)
      return base.rgb.subarray(j,j+3)
    }
    function readFlow(){
      if(!currents?.checked)return
      const [lon,lat]=hover||[a,b]
      const rgb=mappedColor(lon,lat),n=direction(lon,lat)
      const water=(!o.map||(rgb&&oceanPixel(...rgb)))&&height(o,n)<=0
      let text=hover?'Land · Point to the ocean':'Select an ocean site to inspect the current'
      if(water){
        const f=currentAt(o,n,day())
        const bearing=round(f.bearing)%360,heading=cardinal[round(bearing/45)%8]
        text=(hover?'Cursor':'Site')+' · '+f.speed.toFixed(2)+' m/s '+heading+' '+bearing+'° · '+f.temp.toFixed(1)+' °C sea surface'
      }
      $('flowValue').textContent=text
    }
    function paintFlow(){
      if(!currents)return
      $('flowTools').hidden=!currents.checked
      if(!currents.checked)return
      if(base){
        const compact=canvas.clientWidth<480,month=Math.floor(day()/30)
        if(base.flow?.month!==month||base.flow.compact!==compact){
          base.flow={month,compact,canvas:flowChart(o,base,day(),compact)}
        }
        ctx.drawImage(base.flow.canvas,0,0,w,h)
      }
      readFlow()
    }
    function mark(lon,lat,here){
      const x=(lon/TAU+.5)*w,y=(.5-lat/PI)*h
      ctx.save()
      for(const dx of [0,-w,w]){
        ctx.beginPath();ctx.arc(x+dx,y,here?6:11,0,TAU)
        ctx.lineWidth=6;ctx.strokeStyle='#03101e';ctx.stroke()
        ctx.lineWidth=3;ctx.strokeStyle=here?'#abcfff':'#ffd29b'
        if(here){ctx.fillStyle='#a6dcff';ctx.fill()}
        ctx.stroke()
        if(!here){
          ctx.beginPath()
          for(let j=0;j<4;j++){
            const u=cos(j*PI*.5),v=sin(j*PI*.5)
            ctx.moveTo(x+dx+u*13,y+v*13);ctx.lineTo(x+dx+u*22,y+v*22)
          }
          ctx.stroke()
          ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(x+dx,y,3,0,TAU);ctx.fill()
        }
      }
      ctx.restore()
    }
    const colors={Convergent:'#ff955a',Divergent:'#43e5fb',Transform:'#f4da65'}
    let lines
    function paint(){
      if(!valid())return
      if(base)ctx.drawImage(base,0,0,w,h)
      else{ctx.fillStyle='#0d2435';ctx.fillRect(0,0,w,h)}
      if($('dayShade').checked)ctx.drawImage(mask,0,0,w,h)
      paintFlow()
      if($('showGrid').checked){
        ctx.font='600 16px Manrope, sans-serif';ctx.fillStyle='#d6e5efa8'
        ctx.shadowColor='#091725';ctx.shadowBlur=3
        for(let lon=-150;lon<=150;lon+=30){
          const x=(lon/360+.5)*w
          ctx.fillStyle=lon?'#ddebff36':'#f1f6fc7a'
          ctx.fillRect(x,0,1,h)
          if(lon%60===0){ctx.fillStyle='#f3f6fabe';ctx.fillText(abs(lon)+'°'+(lon<0?'W':lon?'E':''),x+5,h-9)}
        }
        for(let lat=-60;lat<=60;lat+=30){
          const y=(.5-lat/180)*h
          ctx.fillStyle=lat?'#ddebff36':'#f1f6fc7a';ctx.fillRect(0,y,w,1)
          ctx.fillStyle='#f3f6fabe';ctx.fillText(abs(lat)+'°'+(lat<0?'S':lat?'N':''),9,y-6)
        }
        ctx.shadowBlur=0
      }
      const plates=$('plates').checked
      $('plateTools').hidden=!plates
      if(plates){
        lines??=plateLines(o)
        ctx.save()
        ctx.lineJoin=ctx.lineCap='round'
        for(const type of Object.keys(colors)){
         ctx.beginPath()
         for(const [x,y,xx,yy,t] of lines){
          if(type!==t)continue
          ctx.moveTo((.5+x/360)*w,(.5-y/180)*h)
          ctx.lineTo((.5+xx/360)*w,(.5-yy/180)*h)
         }
         ctx.strokeStyle='#090b13a8';ctx.lineWidth=4.3;ctx.stroke()
         ctx.strokeStyle=colors[type];ctx.lineWidth=2;ctx.stroke()
        }
        ctx.restore()
        const g=geologyAt(o,direction(a,b))
        $('plateInfo').textContent='Simulated plate '+g.plate+'   ·   '+Math.round(g.distance).toLocaleString('en-US')+' km to '+g.type.toLowerCase()+' boundary   ·   '+g.rate.toFixed(1)+' mm/yr relative motion'
      }
      if($('stormMap')?.checked&&active().length)paintTracks(ctx,w,h,s.last)
      if(current)mark(initial.a,initial.b,true)
      mark(a,b,false)
      const n=direction(a,b),elev=height(o,n),light=n.dot(sunlight)
      const site=$('siteClimate')
      if(o.k===1&&o.air){
       const c=climateAt({obj:o,eye:n,local:new Matrix3(),light:sunlight,dayNumber:day()},mappedColor(a,b))
       if(s.last?.obj===o)sampleAtmosphere({...s.last,eye:n,climate:c,clearance:0,event:null})
       site.textContent='Estimated   ·   '+c.biome+'   ·   '+Math.round(c.temp)+' °C   ·   '+Math.round(c.humidity*100)+'% humidity   ·   Wind '+Math.round(c.wind)+' m/s'
      }
      $('siteLat').textContent=degrees(b,'S','N')
      $('siteLon').textContent=degrees(a,'W','E')
      $('siteHeight').textContent=elev===0&&o.k===1?'Sea level':meters(elev)
      $('siteLight').textContent=light>.14?'Daylight':light<-.14?'Night':'Twilight'
    }
    function tick(){
      if(!valid())return
      const sun=sunward(o,day())
      if(sun.distanceToSquared(sunlight)>.000001||currents?.checked&&base&&(base.flow?.month!==Math.floor(day()/30)||base.flow.compact!==(canvas.clientWidth<480))){
        sunlight=sun;shadow(sunlight,mask,maskCtx);paint()
      }
      if($('stormMap')?.checked&&active().length)paint()
      if(!stopped&&texture?.image?.width&&base?.width===w&&!base.mapped)prepare(true)
      setTimeout(tick,255)
    }
    async function prepare(force=false){
      if(stopped)return
      stopped=true
      if(!base){
        base=await raster(o,320,texture?.image,valid)
        if(!base||!valid())return
        paint()
      }
      if(base.width<w||force){
        const image=texture?.image
        const next=await raster(o,w,image,valid)
        if(!next||!valid())return
        next.mapped=!!image
        base=next
        if(cache.size>=3)cache.delete(cache.keys().next().value)
        cache.set(o.id,base)
      }
      $('reliefProgress').hidden=true
      stopped=false
      paint()
    }
    function place(lon,lat,isCoast=false){
      hover=null;shoreView=isCoast
      a=wrap(lon);b=clamp(lat,-1.56,1.56);paint()
    }
    function pointer(e,inspect=false){
      const r=canvas.getBoundingClientRect()
      const lon=(clamp((e.clientX-r.left)/r.width,0,1)-.5)*TAU
      const lat=(.5-clamp((e.clientY-r.top)/r.height,0,1))*PI
      if(inspect){hover=[lon,lat];readFlow()}
      else place(lon,lat)
    }
    canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pointer(e)}
    canvas.onpointermove=e=>{
      if(canvas.hasPointerCapture(e.pointerId))pointer(e)
      else if(currents?.checked)pointer(e,true)
    }
    canvas.onpointerleave=()=>{hover=null;readFlow()}
    canvas.onkeydown=e=>{
      if(!e.key.startsWith('Arrow'))return
      e.preventDefault();e.stopPropagation()
      const step=rad*(e.shiftKey?.1:1)
      place(a+step*((e.key==='ArrowRight')-(e.key==='ArrowLeft')),b+step*((e.key==='ArrowUp')-(e.key==='ArrowDown')))
    }
    let nextStorm=0
    $('sitePresets').onclick=e=>{
      const key=e.target.closest('button')?.dataset.site
      if(key==null)return
      if(key==='current')place(initial.a,initial.b)
      else if(key==='storm'){
       const t=active()[nextStorm++%active().length]
       if(!t)return
       $('stormMap').checked=true
       $('siteAltitude').value='10'
       place(t.a,t.b)
      }
      else if(key==='lit')place(Math.atan2(sunlight.z,sunlight.x),Math.asin(clamp(sunlight.y,-1,1)))
      else {
        const p=points[+key]
        if(p===coast||p[0]==='Atlantic')currents.checked=true
        if(p===coast)$('siteAltitude').value='.57'
        place(p[1]*rad,p[2]*rad,p===coast)
      }
    }
    $('boundary').onclick=()=>{const g=geologyAt(o,direction(a,b));place(g.lon*rad,g.lat*rad)}
    $('simulate').onclick=()=>{
      app.landHere(o,{a,b,h:.002,heading:0,look:.08},false)
      app.nav.tick(0);app.quake()
    }
    $('plates').onchange=$('dayShade').onchange=$('showGrid').onchange=paint
    if($('stormMap'))$('stormMap').onchange=paint
    if(currents)currents.onchange=()=>{hover=null;paint()}
    const arrive=fly=>{
      const h=Number($('siteAltitude').value)
      app.close()
      app.landHere(o,{a,b,h,heading:shoreView?-.287:0,look:shoreView?-.105:0},fly)
    }
    $('seeSite').onclick=()=>arrive(false)
    $('flySite').onclick=()=>arrive(true)
    shadow(sunlight,mask,maskCtx)
    paint();prepare();tick()
  }
}


