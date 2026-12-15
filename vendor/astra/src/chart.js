import {quasars,solar, sun, stars, galaxies, milky, orbit, exoOrbit, frame, LY, AU, DAY, J2000, clamp, kelvin} from './catalog.js'
import {generatedOrbit,generatedStar,systemFor} from './generate.js'

const tau=Math.PI*2
const gold='#e9c28d', white='#f1f4f8'
const palette=['#ffda92','#c8bab2','#e5b980','#79bcff','#ec8862','#dfb796','#eccf91','#9cdfde','#779fe8','#d6dbe3']
const fade=(a,b,x)=>{const q=clamp((x-a)/(b-a),0,1);return q*q*(3-2*q)}
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const touches=(a,b,p=0)=>a.l<b.r+p&&b.l<a.r+p&&a.t<b.b+p&&b.t<a.b+p
const inBox=(a,x,y,p)=>x>=a.l-p&&x<=a.r+p&&y>=a.t-p&&y<=a.b+p
const color=o=>{
  if(o.i!==undefined) return palette[o.i]||'#c6cdd7'
  if(o.gal) return '#d1d9ed'
  if(o.star&&o.tint!=null) return '#'+o.tint.toString(16).padStart(6,'0')
  const [r,g,b]=kelvin(o.temp||5800).map(c=>Math.round(68+187*c))
  return 'rgb('+r+','+g+','+b+')'
}

export function createChart(app,canvas) {
  const s=app.state, ctx=canvas.getContext('2d')
  Object.assign(canvas.style,{position:'fixed',inset:'0',width:'100%',height:'100%',pointerEvents:'none'})
  const paths=new WeakMap(), slots=new WeakMap(), metrics=new Map()
  const maps=new Map(),mini=document.createElement('canvas')
  const pixels=mini.getContext('2d',{willReadFrequently:true})
  const axes=solar.map(o=>o.i===9?384400:o.axis||orbit(o.i,0).length())
  let hits=[], hot=null, active=false, source=null, pool=[], count=0
  let surveyGalaxy=null,survey=[]
  function find(x,y) {
    if(s.hidden||s.jump||s.panel)return null
    let best=null,nearest=Infinity
    for(const item of hits) {
      if(item.label&&inBox(item.label,x,y,4))return item.o
      const d=Math.hypot(item.x-x,item.y-y)
      if(d<Math.max(10,item.radius+4)&&d<nearest) {nearest=d;best=item.o}
    }
    return best
  }
  function hover(x,y){hot=find(x,y);return !!hot}
  function pick(x,y) {
    const o=find(x,y)
    if(!o)return false
    hot=null
    const selected=o.generated&&o.bodies?.length===0?systemFor(o.galaxy,o.index):o
    if(s.map&&app.atlasUI)app.atlasUI.select(selected)
    else app.nav.select(selected)
    return true
  }
  // Resolve a neighbouring world once its apparent disc exceeds a few
  // pixels. Its texture and terminator use the same body-fixed frame as
  // the full-size shader. Cache a small albedo atlas, never the full image.
  function satellite(p,v,day) {
    const {o,x,y,radius:r}=p
    if(r<6||!o.map||o===sun||!app.view?.texture)return false
    if(!maps.has(o)) {
      const image=app.view.texture(o.map)?.image
      if(!image?.width)return false
      mini.width=512;mini.height=256
      pixels.drawImage(image,0,0,512,256)
      maps.set(o,pixels.getImageData(0,0,512,256).data)
    }
    const atlas=maps.get(o)
    const d=Math.ceil(2*r*Math.min(2,window.devicePixelRatio||1))
    if(mini.width!==d||mini.height!==d)mini.width=mini.height=d
    const im=pixels.createImageData(d,d),data=im.data
    const local=frame(o,day).transpose()
    const n=v.pos.clone().sub(o.pos).normalize()
    const right=n.clone().fromArray(v.view.elements)
    right.addScaledVector(n,-n.dot(right)).normalize()
    const up=n.clone().cross(right).normalize()
    const light=o.pos.clone().negate().normalize().applyMatrix3(local)
    right.applyMatrix3(local);up.applyMatrix3(local);n.applyMatrix3(local)
    for(let j=0;j<d;j++)for(let i=0;i<d;i++) {
      const a=(2*i+1)/d-1,b=1-(2*j+1)/d,c2=1-a*a-b*b
      if(c2<=0)continue
      const c=Math.sqrt(c2),k=4*(j*d+i)
      const u=right.x*a+up.x*b+n.x*c,t=right.y*a+up.y*b+n.y*c,w=right.z*a+up.z*b+n.z*c
      const lon=Math.floor(256+Math.atan2(w,u)*512/tau)&511
      const lat=clamp(Math.floor(128-Math.asin(clamp(t,-1,1))*512/tau),0,255)
      const index=4*(lon+lat*512)
      const mu=u*light.x+t*light.y+w*light.z
      const glow=Math.sqrt(.012+Math.max(0,mu))
      const limb=o.air?Math.pow(1-c,2)*fade(-.2,.37,mu)*106:0
      data[k]=atlas[index]*glow+.56*limb
      data[k+1]=atlas[index+1]*glow+.77*limb
      data[k+2]=atlas[index+2]*glow+limb
      data[k+3]=Math.min(255,c2*d*104)
    }
    pixels.putImageData(im,0,0)
    ctx.drawImage(mini,x-r,y-r,2*r,2*r)
    return true
  }
  // Select nearby catalogue entries only when changing stellar neighbourhood.
  // Keep the named stars as reference points as the chart scale changes.
  function stellarPool(target) {
    const center=target.i!==undefined||target.gal?sun:target.star||target
    if(center===source&&stars.length===count)return pool
    source=center;count=stars.length
    const group=[]
    for(const o of stars) {
      const named=o.name!==o.label
      const d=o.pos.distanceTo(center.pos)/LY
      if(named||d<80||o.mag<2.8)group.push({o,d,named})
    }
    group.sort((a,b)=>(a.named===b.named?a.d-b.d:a.named?-1:1))
    pool=group.slice(0,1024)
    return pool
  }

  // Sample the same osculating elements as the navigation model. The
  // parent position remains live, independently of the cached curve.
  function path(o,day) {
    let cached=paths.get(o)
    const tolerance=o.i===9?.018:o.i<9?4:Infinity
    if(!cached||Math.abs(cached.day-day)>tolerance) {
      const points=[], n=o.star||o.i<=9?288:160
      for(let j=0;j<=n;j++) {
        const phase=j*tau/n
        points.push(o.generated?generatedOrbit(o,day,phase):o.star?exoOrbit(o,day,phase):orbit(o.i,day,phase))
      }
      cached={day,points};paths.set(o,cached)
    }
    return cached.points
  }
  function draw(v) {
    const {w,h,view,pos,scale,shift,obj}=v
    const ratio=Math.min(window.devicePixelRatio||1,2.5,5120/w,5120/h)
    const W=Math.round(w*ratio),H=Math.round(h*ratio)
    if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
    ctx.setTransform(W/w,0,0,H/h,0,0)
    if(active)ctx.clearRect(0,0,w,h)
    hits=[];active=false
    const zoom=s.h/obj.r
    const chart=s.map?1:fade(13,22,zoom)
    const labels=s.labels!==false
    if(s.hidden||s.flying&&!s.map||(!chart&&!labels)) {hot=null;return}
    const day=(s.date-J2000)/DAY
    const distance=(obj.gal||obj.qso)?s.h:s.h+obj.r, ly=distance/LY, toSun=pos.length()
    const galaxyView=ly>1.1e6&&!obj.gal
    const transition=s.jump?.route?1:s.jump?Math.abs(2*fade(.14,.70,s.jump.t)-1):1
    if(transition<.025)return
    active=true
    ctx.lineCap='round';ctx.lineJoin='round';ctx.textBaseline='middle'
    ctx.font='600 12px Manrope, system-ui, sans-serif'
    const candidates=[],e=view.elements,f=h*.5/scale.y
    const cx=w*.5*(1+shift),cy=h*.5
    const systemEye=obj.generated?v.cameraSystem:null
    const target=systemEye?obj.localPos.clone().sub(systemEye):obj.pos.clone().sub(pos)
    const targetD=target.length()
    const blocked=!obj.gal&&!obj.qso&&distance<2400*obj.r
    const atlas=s.map&&app.atlasUI,selected=atlas?s.atlasSelection:null
    const left=s.map?18:w<800?14:315,right=w-(w<800?56:110),top=atlas?(w<=800||h<=570?112:Math.max(144,.115*h+51)):92,bottom=h-(atlas&&w<=800?151:108)
    const taken=atlas?app.atlasUI.bounds||[]:[]
    const galaxy=obj.gal?obj:obj.galaxy
    const galaxyZoom=galaxy?distance/galaxy.r:Infinity
    const surveyView=galaxy&&!obj.nebula&&s.worlds===true&&galaxyZoom<12&&(obj.gal||galaxyZoom>.005)
    if(surveyGalaxy&&(!surveyView||surveyGalaxy!==galaxy)){surveyGalaxy=null;survey=[]}
    // This is exactly the inverse of the full-screen shader's ray
    // construction. Use double precision before dividing by camera depth.
    function project(x,y,z,ignoreTarget=false) {
      const d=x*e[6]+y*e[7]+z*e[8]
      if(d<=0)return null
      const u=cx+f*(x*e[0]+y*e[1]+z*e[2])/d
      const v=cy-f*(x*e[3]+y*e[4]+z*e[5])/d
      if(!ignoreTarget&&blocked) {
        const along=target.x*x+target.y*y+target.z*z
        const length2=x*x+y*y+z*z
        if(along>0&&along<length2&&targetD*targetD-along*along/length2<obj.r*obj.r)return null
      }
      return {x:u,y:v,d}
    }
    // Leave high-resolution discs to the fragment shader. Mask the
    // orbit overlay at their limbs rather than painting over the surface.
    const discs=[]
    function mask(o,center) {
      const point=project(center.x,center.y,center.z,true)
      if(!point||point.d<=o.r)return
      const r=f*o.r/Math.sqrt(point.d*point.d-o.r*o.r)
      if(r>=3&&point.x+r>0&&point.y+r>0&&point.x-r<w&&point.y-r<h)
        discs.push({...point,r,o})
    }
    if(chart&&s.orbits!==false&&blocked) {
      mask(obj,target)
      for(const {body:o} of v.siblings||[]) {
        if(o.generated&&!systemEye)continue
        mask(o,o.generated?o.localPos.clone().sub(systemEye):o.pos.clone().sub(pos))
      }
    }
    if(discs.length) {
      ctx.save()
      for(const {x,y,r} of discs) {
        ctx.beginPath();ctx.rect(0,0,w,h);ctx.moveTo(x+r,y);ctx.arc(x,y,r,0,tau)
        ctx.clip('evenodd')
      }
    }
    function body(o,alpha,priority,relative=null) {
      const chosen=o.id===selected
      if(chosen)alpha=1
      if(alpha<.035)return
      const p=relative?project(relative.x,relative.y,relative.z,o===obj):
        project(o.pos.x-pos.x,o.pos.y-pos.y,o.pos.z-pos.z,o===obj)
      if(!p||p.x<0||p.y<0||p.x>w||p.y>h)return
      if(surveyView&&o.generated&&o!==obj&&(p.x<left||p.x>right||p.y<top||p.y>bottom))return
      const size=f*o.r/p.d
      const current=o===obj||(galaxyView&&o===milky)
      if(current&&(!chart||(!s.map&&size>27)))return
      const real=(o.i!==undefined||o.star)&&!current&&o!==sun
      let radius=current?4.4:surveyView&&o.generated?2.85:o===sun||o.planets?5.1:o.gal?2.7:o.primary?2.4:o.star?3.4:o.i===undefined?1.95:o.parent?2.05:3.1
      if(real)radius=Math.max(radius,v.siblings?.some(a=>a.body===o)?size:Math.min(size,56))
      if(current&&o.gal&&size>20)radius=4
      else if(current)radius=Math.max(radius,size)
      if(taken.some(b=>inBox(b,p.x,p.y,4)))return
      candidates.push({...p,o,alpha:Math.min(1,alpha)*transition,priority:priority+(chosen?3000:current?2000:o===hot?1000:0),radius,size,current,chosen})
    }
    function drawOrbit(o,parent,alpha) {
      if(alpha<.012)return
      const center=parent.generated?parent.localPos:parent.pos,eye=parent.generated?systemEye:pos
      const x=center.x-eye.x,y=center.y-eye.y,z=center.z-eye.z
      ctx.beginPath()
      let prev=null
      for(const p of path(o,day)) {
        const q=project(p.x+x,p.y+y,p.z+z)
        if(q&&prev&&!((prev.x<0&&q.x<0)||(prev.y<0&&q.y<0)||(prev.x>w&&q.x>w)||(prev.y>h&&q.y>h))) {
          if(!prev.ink)ctx.moveTo(prev.x,prev.y)
          ctx.lineTo(q.x,q.y)
          q.ink=true
        }
        prev=q
      }
      const accent=o===hot||o.id===selected
      ctx.globalAlpha=Math.min(1,alpha*transition*(accent?1.73:atlas?1.22:1))
      ctx.strokeStyle=accent?gold:'#96b5d4'
      ctx.lineWidth=accent?1.4:.9
      ctx.stroke()
    }
    // Expand the address prefix progressively. Preview stars include a
    // spectrum and position only. The first click builds the actual worlds.
    if(surveyView&&(labels||atlas)) {
      surveyGalaxy=galaxy
      const detail=1-fade(.12,2.6,galaxyZoom)
      const requested=Math.min(2048,Math.ceil(64+96/Math.max(.01,galaxyZoom)))
      const limit=Math.min(requested,survey.length+72)
      while(survey.length<limit)survey.push(generatedStar(galaxy,survey.length))
      const cap=Math.round(21+32*detail)
      const alpha=(1-fade(5.5,12,galaxyZoom))*(obj.gal?1:fade(.005,.014,galaxyZoom))
      for(let i=0;i<limit&&candidates.length<cap;i++) {
        const o=survey[i]
        if(o.id===(obj.star||obj).id)continue
        const fadeIn=i<42?1:fade(i-1,i+20,requested)
        body(o,alpha*fadeIn,220-i*.01)
      }
    }
    const localSystem=obj.i!==undefined&&toSun<LY*.12
    if(systemEye&&ly<.4) {
      // In another galaxy even 64-bit absolute positions can round a
      // moon into its primary. Keep the entire projection host-relative.
      const host=obj.star||obj
      for(const o of host.bodies) {
        const relative=o.localPos.clone().sub(systemEye)
        if(o===host) {
          body(o,obj===host?chart:labels?1:chart,180,relative)
          continue
        }
        const parent=o.primary||host
        const apparent=f*o.axis*AU/Math.max(1,parent.localPos.distanceTo(systemEye))
        const spread=fade(3,18,apparent)
        const related=o.primary&&(obj===parent||obj.primary===parent)
        const near=related||o===obj||obj.primary===o
        if(chart&&s.orbits!==false&&spread>0) {
          const nearScale=f*o.axis*AU/Math.max(1,relative.length())
          const alpha=chart*spread*(1-fade(h*2.7,h*6.5,Math.max(apparent,nearScale)))
          drawOrbit(o,parent,alpha*(o===hot?.75:o===obj?.58:related?.42:o.primary?.22:.36))
        }
        if(o===obj)body(o,chart,200,relative)
        else body(o,(near?1:spread)*(labels?1:chart),near?170:o.primary?76:130-o.index,relative)
      }
    } else if(localSystem) {
      for(const o of solar) {
        const parent=solar[o.parent]
        const apparent=f*axes[o.i]/Math.max(1,parent.pos.distanceTo(pos))
        const spread=fade(4,20,apparent)
        const related=o.parent>0&&(obj.i===o.parent||obj.parent===o.parent)
        const orbitFade=spread*(1-fade(h*2.7,h*6.5,apparent))
        if(o!==sun&&chart&&s.orbits!==false)
          drawOrbit(o,parent,chart*orbitFade*(o===hot?.73:o===obj?.54:o.parent?.24:.365))
        if(o===obj)body(o,chart,200)
        else if(o===sun)body(o,labels?1:chart,165)
        else {
          const visible=o.parent&&!related?spread:1
          const merged=1-fade(60,250,toSun/AU)* (1-spread)
          body(o,visible*merged*(labels?1:chart),related?170:o.parent?79:131-o.i)
        }
      }
    } else if(chart) {
      body(galaxyView?milky:obj,chart,200)
      const host=obj.generated?null:obj.star||(obj.planets?obj:null)
      if(host&&!galaxyView) {
        // Keep positions in the host system until the camera offset is
        // known. Adding small orbital radii to parsec-scale coordinates
        // before projection would throw away short-distance precision.
        const origin=host.pos.clone().sub(pos)
        const depth=Math.max(1,origin.length())
        if(host!==obj)body(host,chart,170,origin)
        for(const planet of host.planets) {
          if(!(planet.axis>0))continue
          const apparent=f*planet.axis*AU/depth
          const spread=fade(3,14,apparent)
          if(spread<=0)continue
          if(s.orbits!==false) {
            const alpha=chart*spread*(1-fade(h*2.7,h*6.5,apparent))
            drawOrbit(planet,host,alpha*(planet===hot?.73:planet===obj?.54:.365))
          }
          if(planet!==obj)body(planet,chart*spread,130+spread,exoOrbit(planet,day).add(origin))
        }
      }
      if(obj!==sun)body(sun,chart*(1-fade(1.7e5,7e5,toSun/LY)),155)
    }
    if(discs.length)ctx.restore()
    if(chart) {
      const starAlpha=chart*fade(.004,1.2,ly)*(1-fade(2800,44000,ly))
      if(starAlpha>.035)for(const {o,d,named} of stellarPool(obj)) {
        if(o===obj||d<.001)continue
        const reach=ly*(named?5.2:1.45)+3.4
        const opacity=starAlpha*(1-fade(.55*reach,reach,d))
        if(opacity>.035)body(o,opacity,(named?90:42)-Math.log2(1+d)*4-o.mag*.64)
      }
      const galaxyAlpha=chart*fade(17000,115000,ly)*(1-fade(1.e9,4.e9,ly))
      if(ly>8e8){
       const qAlpha=chart*fade(8e8,4e9,ly)*transition
       ctx.fillStyle='#9bc6ff';ctx.globalAlpha=qAlpha*.68
       for(const o of quasars){
        const point=project(o.pos.x-pos.x,o.pos.y-pos.y,o.pos.z-pos.z)
        if(!point||point.x<0||point.y<0||point.x>w||point.y>h)continue
        const a=clamp(1.26*7e10*LY/point.d,.7,2.4)
        ctx.fillRect(point.x,point.y,a,a)
        const special=o.name==='TON 618'||o.name==='3C 273'||o.red>7
        if(special||o.seed%154===0||Math.hypot(point.x-w*.5,point.y-h*.5)<10)body(o,qAlpha,special?350:50+o.red)
       }
       body(milky,qAlpha,220)
      }
      if(galaxyAlpha>.035) {
        ctx.fillStyle='#b8c9ec'
        ctx.globalAlpha=transition*galaxyAlpha*.38
        for(const o of galaxies) {
          if(o===obj||(galaxyView&&o===milky))continue
          const d=o.pos.distanceTo(obj.pos)/LY
          const named=o.name!==o.label||o.m
          const reach=ly*(named?3.7:1.85)+(o.local?3.1e6:0)
          const opacity=galaxyAlpha*(1-fade(.58*reach,reach,d))
          if(opacity<.035)continue
          const projected=project(o.pos.x-pos.x,o.pos.y-pos.y,o.pos.z-pos.z)
          if(!projected||projected.x<0||projected.x>w||projected.y<0||projected.y>h)continue
          const size=clamp(.67+f*o.r/projected.d*.68,.7,2)
          ctx.fillRect(projected.x-size*.5,projected.y-size*.5,size,size)
          // Fainter entries complete the spatial distribution. Interactive
          // names favor larger angular diameters and the Messier objects.
          if(!named&&d>0&&o.r/LY/d<.00019)continue
          body(o,opacity,(o===milky?141:o.local?108:named?73:20)+Math.log2(o.r/LY)-Math.log2(1+d/1e6))
        }
      }
    }
    candidates.sort((a,b)=>b.priority-a.priority)
    const markers=[],occupied=[]
    if(atlas)occupied.push(...taken)
    else if(s.map)occupied.push({l:w*.5-231,t:109,r:w*.5+231,b:165})
    let primary=null
    const maxLabels=surveyView?Math.round(clamp(w*h/71000,5,15)*(1+.7*(1-fade(.1,2.2,galaxyZoom)))):Math.round(clamp(w*h/80500,5,20))
    for(const p of candidates) {
      if(markers.length>=maxLabels*5)break
      if(markers.some(m=>gap(p,m)<Math.min(24,Math.max(p.o.gal?24:8,p.radius+m.radius+2))))continue
      const r=p.radius+2
      const box={l:p.x-r,r:p.x+r,t:p.y-r,b:p.y+r}
      if(primary&&touches(primary,box,4))continue
      if(p.current&&!p.o.planets&&!p.o.star&&labels&&p.x+r+112<right&&p.y>top+8&&p.y<bottom-8) {
        const offset=p.x+r+10
        const width=ctx.measureText(p.o===sun&&ly>1000?'Solar System':p.o.name).width
        primary={l:offset,r:offset+width,t:p.y-8,b:p.y+8}
      }
      markers.push(p);occupied.push(box)
    }
    if(!s.map&&blocked&&targetD>obj.r) {
      const p=project(target.x,target.y,target.z,true)
      if(p) {
        const r=f*obj.r/Math.sqrt(targetD*targetD-obj.r*obj.r)
        if(r>24)occupied.push({l:p.x-r,r:p.x+r,t:p.y-r,b:p.y+r})
      }
    }
    let placed=0
    for(const p of markers) {
      if(!labels||placed>=maxLabels||p.alpha<.095)continue
      const {o,x,y,radius}=p
      let text=o.name
      if(o===sun&&ly>1000)text='Solar System'
      if(!metrics.has(text)){
        if(metrics.size>=1536)metrics.delete(metrics.keys().next().value)
        metrics.set(text,ctx.measureText(text).width)
      }
      const width=metrics.get(text),g=radius+(p.current||o===hot?12:7)
      const options=[[g,-8],[-width-g,-8],[-width/2,-g-16],[-width/2,g],
        [g*.78,-g*.75-16],[-width-g*.78,-g*.75-16],[g*.78,g*.75],[-width-g*.78,g*.75]]
      const last=slots.get(o)
      for(const i of [last??0,0,1,2,3,4,5,6,7]) {
        const [dx,dy]=options[i]
        const a={l:x+dx,t:y+dy,r:x+dx+width,b:y+dy+16,text}
        if(a.l<left||a.t<top||a.r>right||a.b>bottom)continue
        if(occupied.some(b=>touches(a,b,3)))continue
        occupied.push(a);p.label=a;slots.set(o,i);placed++;break
      }
    }
    for(const p of markers) {
      const {o,x,y,radius:r,current,label}=p
      const focus=(current&&!selected)||o===hot||p.chosen
      const tint=color(o)
      ctx.globalAlpha=p.alpha
      const sunSprite=(o===sun&&toSun<.02*LY||o.generated&&o===obj.star)&&!current&&!chart
      const modeled=v.siblings?.some(a=>a.body===o&&a.size*h>3)
      if(!modeled&&(!current||p.size<3.8)&&!sunSprite&&(current||!satellite(p,v,day))) {
        ctx.beginPath();ctx.arc(x,y,r,0,tau)
        ctx.fillStyle=tint
        ctx.shadowColor=tint
        ctx.shadowBlur=(o===sun||o.planets?17:r>2.8?8:4)*ratio
        if((o.i!==undefined||o.star)&&o!==sun&&r>3) {
          const grad=ctx.createRadialGradient(x-r*.35,y-r*.38,0,x,y,r)
          grad.addColorStop(0,'#fff4df');grad.addColorStop(.45,tint);grad.addColorStop(1,'#384457')
          ctx.fillStyle=grad
        }
        ctx.fill();ctx.shadowBlur=0
      }
      if(focus) {
        ctx.strokeStyle=gold;ctx.lineWidth=p.chosen?1.6:1.15
        ctx.beginPath();ctx.arc(x,y,r+4.7,0,tau);ctx.stroke()
      }
      if(label) {
        ctx.lineWidth=3;ctx.strokeStyle='rgba(5,9,17,.76)'
        ctx.strokeText(label.text,label.l,label.t+8)
        ctx.fillStyle=focus?gold:white
        ctx.fillText(label.text,label.l,label.t+8)
      }
      if(p.alpha>.16)hits.push(p)
    }
    ctx.globalAlpha=1
    if(hot&&!hits.some(p=>p.o===hot))hot=null
  }
  return {draw,hover,pick}
}
