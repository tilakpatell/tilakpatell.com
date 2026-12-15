import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

// TIE/ln cockpit, in metres. Film stills and cockpit study at
// https://www.theforce.net/swtc/tie.html#cockpits . The wingman panels,
// overhead rods, yoke and octagonal inner frame are visible on screen.
// The side consoles, unoccupied seat, displays and labels are interpretive.
const pi=Math.PI, tau=pi*2, half=pi*.5
const V=(...v)=>new T.Vector3(...v)
const sides=[-1,1]
const axis=V(0,1,0)

function painted(w,h,fn){
  const canvas=document.createElement('canvas')
  canvas.width=w; canvas.height=h
  fn(canvas.getContext('2d'))
  const map=new T.CanvasTexture(canvas)
  map.anisotropy=8
  map.colorSpace=T.SRGBColorSpace
  return map
}

function telemetry(index) {
  const map=painted(1024,1024,c=>{
    const theme=['#a0ffd7','#ff534b','#6fcefc'][index]
    const fade=c.createRadialGradient(506,237,4,520,508,598)
    fade.addColorStop(0,['#215149','#542221','#1b3448'][index])
    fade.addColorStop(.86,'#040b0d');fade.addColorStop(1,'#030407')
    c.fillStyle=fade;c.fillRect(0,0,1024,1024)
    c.translate(512,512)
    c.fillStyle=c.strokeStyle=c.shadowColor=theme
    c.lineWidth=3
    function ring(r,a=0,b=tau){c.beginPath();c.arc(0,0,r,a,b);c.stroke()}
    c.globalAlpha=.15
    for(let n=-10;n<11;n++){
      c.fillRect(-500,n*48,1000,2)
      c.fillRect(n*48,-500,2,1000)
    }
    c.globalAlpha=.9;c.shadowBlur=13
    if(index===0){
      for(let n=0;n<240;n++){
        c.rotate(pi/120)
        c.fillRect(-1,415,2,n%5?25:46)
      }
      ring(404); ring(322,-.76,.76);ring(322,pi-.76,pi+.76)
      for(const k of sides) {
        c.fillRect(-3,k*154,6,k*220)
        c.fillRect(k*184,-3,k*188,6)
        c.fillRect(-92,k*165,184,4)
        for(let i=0;i<5;i++){
          c.fillRect(-8,k*(187+i*38),16,3)
          c.fillRect(k*(187+i*38),-8,3,16)
        }
        c.fillRect(k*142,-55,5,110)
      }
      ring(66);ring(8)
      c.font='bold 35px monospace'; c.textAlign='center'
      c.fillText('STBY',0,-245);c.fillText('000   017',0,245)
    } else {
      c.strokeRect(-460,-460,920,920)
      c.font='bold 39px monospace'
      c.fillText(index===1?'PWR   07':'RUN   17',-390,-347)
      if(index===2){
        c.save()
        c.translate(-5,-103)
        c.scale(1, .74)
        c.lineWidth=5
        ring(80);ring(42)
        for(let i=0;i<8;i++){
          c.rotate(pi/4)
          c.fillRect(-2,42,4,38)
        }
        for(let sign of sides){
          c.beginPath()
          c.moveTo(77*sign,27)
          c.lineTo(233*sign,48)
          c.lineTo(233*sign,-48)
          c.lineTo(77*sign,-27)
          c.closePath()
          c.stroke()
          c.strokeRect(235*sign,-266,34*sign,532)
          for(let k=0;k<9;k++)c.fillRect((83+k*17)*sign,-30-k*1.5,6*sign,60+k*3)
        }
        c.restore()
      } else for(let k=0;k<3;k++){
        c.beginPath()
        for(let j=-38;j<38;j++){
          c.lineTo(j*10,-56+112*Math.sin(j*.078+k*1.17)*Math.cos(j*.34+k))
        }
        c.stroke()
      }
      for(let n=0;n<22;n++){
        const y=53+Math.sin(n*3.54+index*4)*42
        c.fillRect(-372+n*34,338-y,20,y)
      }
      c.fillRect(-380,366,760,5)
      for(let i=0;i<5;i++) c.fillRect(135+i*48,-381,27,34)
    }
    c.shadowBlur=0;c.globalAlpha=.38;c.fillStyle='black'
    for(let n=-512;n<512;n+=6)c.fillRect(-512,n,1024,2)
  })
  return new T.MeshBasicMaterial({map,color:new T.Color(2.04,2.04,2.04)})
}

export function cockpit(texture){
  const scene=new T.Scene()
  scene.background=new T.Color(0x010204)
  const camera=new T.PerspectiveCamera(78,1,.008,100)
  // The hangar is a frame rendered from the fighter at (-9.78,4.13,3.4).
  // Keeping this distant view as a plate avoids duplicating the hangar scene.
  const bay=texture('cockpit-bay')
  bay.colorSpace=T.SRGBColorSpace
  bay.anisotropy=8
  const outside=new T.Mesh(new T.PlaneGeometry(49.31,49.31),new T.MeshBasicMaterial({map:bay,toneMapped:false,color:0xc8dcf4}))
  outside.position.set(0,.12,-23)
  scene.add(outside)
  const wear=texture('bridge-metal')
  wear.wrapS=wear.wrapT=T.RepeatWrapping
  wear.anisotropy=4
  // Directional highlights from the viewport, console strips and hatch.
  const pixels=new Uint16Array(256*128*4)
  for(let j=0;j<128;j++)for(let i=0;i<256;i++){
    const h=Math.abs(61-j), dx=Math.abs(64-i), p=(j*256+i)*4
    const window=dx<23&&h<23
    const light=j>71 && j<87 && i%38<4
    const strip=j>43 && j<62 && (i>105&&i<113||i<20&&i>11)
    const f=window?(j>75?.55:1.5):light?3.4:j>68?.095:.022
    const rgb=strip?[2.6,.008,.025]:[f*.68,f*.82,f]
    rgb.forEach((v,k)=>pixels[p+k]=T.DataUtils.toHalfFloat(v))
    pixels[p+3]=T.DataUtils.toHalfFloat(1)
  }
  const env=new T.DataTexture(pixels,256,128,T.RGBAFormat,T.HalfFloatType)
  env.mapping=T.EquirectangularReflectionMapping;env.colorSpace=T.LinearSRGBColorSpace;env.needsUpdate=true
  scene.environment=env;scene.environmentIntensity=.68
  function finish(shader){
    shader.uniforms.wear={value:wear}
    shader.vertexShader='varying vec3 wp;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      wp=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
    `)
    shader.fragmentShader='varying vec3 wp; uniform sampler2D wear;\n'+shader.fragmentShader
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        float scuff=texture2D(wear,(wp.xy+wp.z*vec2(.83,.53))*1.23).r-.29;
        roughnessFactor=clamp(roughnessFactor+scuff*.78,.15,.93);
      `)
      .replace('#include <opaque_fragment>',`
        float vignette=1.-.62*smoothstep(.90,1.065,length(wp));
        float floorAO=.45+.55*smoothstep(-.79,-.47,wp.y);
        outgoingLight*=vignette*floorAO*clamp(.988+scuff*1.28,.73,1.41);
        #include <opaque_fragment>
      `)
  }
  const metal=(color,roughness=.46,metalness=.64)=>{
    const m=new T.MeshStandardMaterial({color,roughness,metalness,side:T.DoubleSide})
    m.onBeforeCompile=finish
    return m
  }
  const lit=(r,g,b)=>new T.MeshBasicMaterial({color:new T.Color(r,g,b)})
  const black=metal(0x121419,.59,.24), rubber=metal(0x131416,.76,.13),
    carbon=metal(0x1c1d22,.34,.42), gray=metal(0x393e46,.51,.55),
    steel=metal(0x576371,.38,.69), silver=metal(0x868c97,.28,.81),
    bright=metal(0xb5c1ce,.24,.83), redCap=metal(0x792120,.37,.33),
    red=lit(1.68,.002,.035), orange=lit(3,.47,.03), green=lit(.015,1.85,.72),
    white=lit(1.75,2.24,2.5), muted=lit(.46,.49,.56), dim=lit(.35,.001,.003)
  const scopes=[0,1,2].map(telemetry)
  const halo=painted(128,128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,64)
    for(let [v,a] of [[0,1],[.105,.58],[.25,.32],[.58,.072],[1,0]]) g.addColorStop(v,'rgba(255,255,255,'+a+')')
    c.fillStyle=g;c.fillRect(0,0,128,128)
  })
  const spill=[0xff1934,0x39ffc8,0xbad9ff].map((color)=>new T.MeshBasicMaterial({
    color,map:halo,transparent:true,blending:T.AdditiveBlending,opacity:.55,depthWrite:false,side:T.DoubleSide
  }))
  const labels=[0,1,2,3].map(k=>new T.MeshBasicMaterial({
    map:painted(1024,256,c=>{
      c.fillStyle='#0b0e12';c.fillRect(0,0,1024,256)
      c.fillStyle='#b9c4ca'
      for(let i=0;i<10;i++) {
        let x=24+i*68
        c.fillRect(x,40,50,11); c.fillRect(x,44,9,82)
        c.fillRect(x+41,41+((i*89+k*45)%43),10,22)
        c.fillRect(x+5,42+((i*61+k*82)%45),39,9)
        if(i%3===0)c.fillRect(x+23,103,26,14)
      }
      c.fillRect(23,159,673,8)
      for(let i=0;i<28;i++) c.fillRect(23+i*24,184,9+(i*17)%13,29)
      c.fillStyle=k%2?'#e45444':'#e3e6e9'
      c.font='bold 187px monospace';c.fillText('0'+(k+1),761,193)
    }),color:0x9ca1a6
  }))
  const cube=new T.BoxGeometry(), bevel=new RoundedBoxGeometry(1,1,1,1,.092),
    cylinder=new T.CylinderGeometry(.5,.5,1,32), pin=new T.CylinderGeometry(.5,.5,1,10),
    plane=new T.PlaneGeometry(), disk=new T.CircleGeometry(.5,64), ball=new T.SphereGeometry(.5,16,10)
  const batches=new Map()
  let base=new T.Matrix4()
  function local(x,y,z,rx,ry,rz,fn,order='YXZ'){
    const old=base
    const t=new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz,order)).setPosition(x,y,z)
    base=base.clone().multiply(t)
    fn();base=old
  }
  function add(m,x,y,z,w,h,d,geo=cube,rot=null){
    let key=m.id+':'+geo.id
    if(!batches.has(key)) batches.set(key,{m,geo,transforms:[]})
    const t=new T.Matrix4()
    if(rot) rot.isQuaternion?t.makeRotationFromQuaternion(rot):t.makeRotationFromEuler(new T.Euler(...rot))
    t.scale(V(w,h,d)).setPosition(x,y,z)
    batches.get(key).transforms.push(t.premultiply(base))
  }
  function pipe(m,start,end,r,geo=cylinder,d=r){
    let a=V(...start),b=V(...end), center=a.clone().lerp(b,.5),h=a.distanceTo(b)
    add(m,...center,r,h,d,geo,new T.Quaternion().setFromUnitVectors(axis,b.sub(a).normalize()))
  }
  function ring(m,x,y,z,r,t,n=64,angle=0) {
    const geo=new T.TorusGeometry(r,t,10,n)
    add(m,x,y,z,1,1,1,geo,[0,0,angle])
  }
  const face=(m,x,y,z,r,depth,geo=pin)=>add(m,x,y,z,r,depth,r,geo,[half,0,0])
  const flare=(x,y,z,w,h,i=0)=>add(spill[i],x,y,z,w,h,1,plane)
  const tag=(x,y,z,w,i=0)=>add(labels[i],x,y,z,w,w*.25,1,plane)
  function bolt(x,y,z,d=.009){
    face(black,x,y,z,d*1.37,.002)
    face(silver,x,y,z+.001,d,.003)
    add(black,x,y,z+.0026,d*.67,.0012,.0008)
  }
  function lamp(m,x,y,z,r=.012){
    face(black,x,y,z,r*1.62,.004)
    face(m,x,y,z+.003,r,.004)
    if(m!==dim) flare(x,y,z+.007,r*7,r*7,m===green?1:m===white?2:0)
  }
  function dial(x,y,z,r=.038){
    face(black,x,y,z,r*1.24,.007,cylinder)
    face(silver,x,y,z+.006,r,.009,cylinder)
    face(carbon,x,y,z+.015,r*.89,.018,cylinder)
    for(let i=0;i<12;i++){
      const t=i*pi/6
      face(gray,x+r*.443*Math.cos(t),y+r*.443*Math.sin(t),z+.015,r*.074,.015)
    }
    add(muted,x,y+r*.24,z+.024,.002,r*.36,.001)
  }
  function point(x,y,z,color,power,range){
    let l=new T.PointLight(color,power,range);l.position.set(x,y,z);scene.add(l)
  }
  scene.add(new T.HemisphereLight(0xa7c9ff,0x554855,.23))
  const key=new T.DirectionalLight(0xbad7ff,.81)
  key.position.set(-1.8,2,-3.7);scene.add(key)
  point(0,.16,-.657,0xa0c7ff,1.47,1.96)
  point(0,.65,.171,0xc5dcff,.65,1.52)
  for(let s of sides)point(s*.55,.002,-.157,0xff1422,.246,.98)
  point(0,-.115,-.078,0x39ffd0,.038,.36)

  // A bowed viewport, eight straight inset facets and rounded outside seals.
  // Subtle canopy glare. Highlights remain on the curved glass as the eye moves.
  const glass=new T.ShaderMaterial({
    transparent:true, depthWrite:false, blending:T.AdditiveBlending, side:T.BackSide,
    uniforms:{wear:{value:wear}},
    vertexShader:`
      varying vec3 loc;
      void main(){loc=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      uniform sampler2D wear;
      varying vec3 loc;
      void main(){
        vec2 p=loc.xy;
        float d=length(p);
        float grit=texture2D(wear,loc.xy*.82).r-.28;
        vec3 n=normalize(loc-vec3(0.,0.,.17));
        vec3 r=reflect(normalize(loc-cameraPosition),n);
        float glass=.008+.08*pow(d/.7,6.)+max(0.,grit)*.09;
        vec3 c=vec3(.42,.68,1.)*glass;
        c+=vec3(.3,.5,.7)*pow(max(0.,dot(r,normalize(vec3(.19,-.57,1.)))),38.)*.058;
        c+=vec3(.7,.06,.04)*pow(max(0.,dot(r,normalize(vec3(.94,.22,1.)))),42.)*.054;
        // Keep the thin reflected glints faint after the linear to sRGB conversion.
        gl_FragColor=vec4(c,.32);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const pane=new T.Mesh(new T.SphereGeometry(1.225,80,32,0,tau,0,.595),glass)
  pane.rotation.x=-half;pane.position.z=.168;scene.add(pane)
  const bezel=new T.CylinderGeometry(.675,.675,.132,96,1,true)
  add(black,0,0,-.786,1,1,1,bezel,[half,0,0])
  ring(carbon,0,0,-.79,.704,.057,96)
  ring(steel,0,0,-.758,.663,.023,96)
  ring(silver,0,0,-.769,.64,.006,96)
  ring(black,0,0,-.814,.648,.015,96)
  ring(gray,0,0,-.718,.697,.011,96)
  function radial(i,r,z){
    const a=i*pi/4+pi/8
    return [Math.sin(a)*r,Math.cos(a)*r,z]
  }
  for(let i=0;i<8;i++){
    const a=i*pi/4+pi/8
    local(0,0,0,0,0,-a,()=>{
      pipe(carbon,[0,.251,-1.021],[0,.655,-.813],.043,bevel,.044)
      pipe(steel,[0,.256,-1.001],[0,.64,-.791],.033,cube,.014)
      pipe(black,[0,.27,-.989],[0,.642,-.796],.014,cube,.006)
      pipe(silver,[.017,.265,-1.001],[.017,.646,-.806],.004,pin)
      add(gray,0,.619,-.79,.057,.039,.034,bevel,[.428,0,0])
      bolt(0,.617,-.769,.012)
      bolt(0,.27,-.981,.011)
    })
    pipe(black,radial(i,.265,-1.023),radial(i+1,.265,-1.023),.044,cube,.043)
    pipe(steel,radial(i,.266,-1),radial(i+1,.266,-1),.031,cube,.009)
    pipe(silver,radial(i,.247,-1),radial(i+1,.247,-1),.005,pin)
    pipe(black,radial(i,.264,-.994),radial(i+1,.264,-.994),.009,cube,.003)
    for(let j=0;j<4;j++){
      const angle=a+(j+.5)*pi/16
      local(0,0,0,0,0,-angle,()=>{
        add(gray,0,.711,-.727,.126,.062,.034,bevel,[-.61,0,0])
        for(let s of sides)bolt(s*.042,.708,-.704)
        add(black,0,.699,-.7,.036,.006,.008)
      })
    }
  }

  // The cabin is lined with four rings of faceted panels. The lighted
  // inserts form groups of four triangular tiles with a shared corner.
  const bands=[[-.775,.724],[-.31,.99],[.215,1.012],[.628,.844],[.861,.593]]
  const tri=new T.ExtrudeGeometry(new T.Shape([
    new T.Vector2(.008,.008),new T.Vector2(.964,.008),new T.Vector2(.008,.964)
  ]),{depth:.044,bevelSegments:2,bevelThickness:.01,bevelSize:.009})
  function annunciator(size,n){
    for(let k=0;k<4;k++){
      local(0,0,.004,0,0,half*k,()=>{
        add(black,0,0,0,size,size,size,tri)
        const light=(k!==n%4 && (k+n)%3!==0)
        for(let j=0;j<3;j++){
          const L=size*(.515-.128*j)
          const u=(j*.128+.123)*size
          const material=light?(j===0||k%2?red:dim):carbon
          add(material,size*.123+L*.5,u,size*.055,L,.054*size,.004,bevel)
          face(material,size*.125+L+.092*size,u,size*.052,.056*size,.004)
          if(light&&j===0)flare(size*.374,u,size*.091,L*2,size*.529)
        }
        bolt(size*.118,size*.674,.011,.006)
      })
    }
  }
  for(let b=0;b<bands.length-1;b++){
    const [z0,r0]=bands[b],[z1,r1]=bands[b+1]
    const casing=new T.CylinderGeometry(r1+.01,r0+.01,z1-z0+.025,64,1,true)
    add(black,0,0,.5*(z0+z1),1,1,1,casing,[half,0,0])
    const len=Math.hypot(z1-z0,r1-r0), r=.5*(r0+r1)
    const w=r*.374
    for(let i=0;i<16;i++){
      const angle=i*pi/8
      local(Math.sin(angle)*r*.979, Math.cos(angle)*r*.979,.5*(z0+z1),Math.atan2(z1-z0,r1-r0),0,-angle,()=>{
        add(b%2?carbon:gray,0,0,0,w,len-.014,.016,bevel)
        add(i%3?carbon:gray,0,0,.01,w-.024,len-.037,.012,bevel)
        for(let u of sides) for(let v of sides)bolt((w*.5-.036)*u,(len*.5-.041)*v,.017,.009)
        if((i%2===0&&b<2)||(b===2&&i%3!==0)){
          local(0,0,.015,0,0,pi/4,()=>annunciator(w*.464,i+b))
          tag(0,.411*len,.018,.079,i%4)
        }else{
          for(let u of sides){
            const y=u*(len*.25-.013)
            add(black,0,y,.019,w-.077,len*.5-.061,.008,bevel)
            add(gray,0,y,.022,w-.088,len*.5-.072,.01,bevel)
            if((i+b)%3===0){
              for(let j=-4;j<=4;j++)add(black,0,y+j*.014,.029,w*.43,.007,.004)
            }else{
              add(black,0,y,.028,w*.41,.033,.004)
              for(let j=-2;j<=2;j++) face(j===1?red:steel,j*.019,y,.031,.011,.005)
            }
          }
        }
      },'ZXY')
    }
    ring(black,0,0,z1,r1*.951,.02,64)
    ring(steel,0,0,z1-.021,r1*.961,.008,64)
  }

  // The aft hexagon and pressure hatch, seen behind the headrest.
  face(gray,0,0,.868,1.247,.034,cylinder)
  ring(carbon,0,0,.846,.53,.045,64)
  ring(silver,0,0,.819,.493,.013,64)
  ring(steel,0,0,.812,.376,.084,6,pi/6)
  ring(black,0,0,.805,.301,.038,6,pi/6)
  face(black,0,0,.835,.593,.029,new T.CylinderGeometry(.5,.5,1,6))
  for(let i=0;i<6;i++){
    local(0,0,.814,0,0,i*pi/3,()=>{
      add(steel,0,.348,0,.371,.159,.061,bevel)
      add(gray,0,.374,-.033,.239,.062,.011)
      for(let s of sides)face(bright,s*.15,.376,-.043,.02,.033)
    })
  }
  function cable(points,diameter,m,braid=false){
    const path=new T.CatmullRomCurve3(points.map(p=>V(...p)))
    add(m,0,0,0,1,1,1,new T.TubeGeometry(path,40,diameter*.5,10,false))
    if(braid){
      const count=Math.ceil(path.getLength()/(diameter*.32))
      for(let k=0;k<count;k++){
        let t=k/count
        add(carbon,...path.getPointAt(t),diameter*1.18,diameter*.187,diameter*1.18,pin,new T.Quaternion().setFromUnitVectors(axis,path.getTangentAt(t)))
      }
    }
  }
  for(let s of sides){
    local(s*.458,.125,.759,0,pi,0,()=>lamp(s<0?white:red,0,0,0,.032))
    pipe(steel,[s*.456,-.024,.762],[s*.38,-.303,.687],.069)
    pipe(bright,[s*.378,-.302,.686],[s*.263,-.493,.641],.035)
    // Paired clusters of four short overhead rods.
    local(s*.467,.587,-.392,.871,-s*.61,-s*.114,()=>{
      add(carbon,0,0,0,.217,.217,.364,bevel)
      add(steel,0,0,.182,.213,.213,.03,bevel)
      for(let u of sides) for(let v of sides){
        let x=u*.043,y=v*.043
        face(black,x,y,.21,.064,.034,cylinder)
        face(silver,x,y,.242,.043,.03,cylinder)
        face(bright,x,y,.328,.022,.164,cylinder)
        add(silver,x,y,.404,.023,.023,.027,ball)
      }
    })
    cable([[s*.543,.626,-.463],[s*.48,.512,-.452],[s*.662,.527,-.234],[s*.71,.447,.07],[s*.71,.432,.421],[s*.55,.311,.608]],.042,black,true)
    cable([[s*.071,.881,-.52],[s*.071,.749,-.521],[s*.132,.855,-.111],[s*.156,.882,.197],[s*.187,.733,.511],[s*.25,.464,.636]],.053,rubber,true)
    local(s*.842,.015,-.398,0,-s*1.04,0,()=>{
      face(black,0,0,0,.086,.047,cylinder)
      face(steel,0,0,.026,.066,.017,cylinder)
      face(gray,0,0,.052,.048,.044,cylinder)
      face(silver,0,0,.071,.052,.009,cylinder)
    })
    cable([[s*.79,.015,-.37],[s*.745,-.043,-.318],[s*.724,-.342,.066],[s*.485,-.374,.504]],.034,black,true)
    for(let i=0;i<3;i++){
      cable([[s*(.76+i*.023),.46,-.47],[s*(.69+i*.023),.36,-.42],[s*(.81+i*.023),.291,-.17],[s*(.781+i*.026),.365,.254],[s*(.61+i*.018),.293,.48]],.017,i===1?redCap:rubber)
    }
  }
  add(carbon,0,.716,-.354,.345,.288,.519,bevel,[.24,0,0])
  add(gray,0,.587,-.425,.303,.057,.297,bevel,[.24,0,0])
  for(let i=-3;i<=3;i++)add(black,i*.033,.547,-.393,.012,.034,.123,bevel,[.24,0,0])
  for(let s of sides){
    add(steel,s*.127,.528,-.383,.042,.021,.094,bevel,[.24,0,0])
    add(white,s*.127,.513,-.376,.022,.012,.075,bevel,[.24,0,0])
    flare(s*.127,.49,-.35,.164,.13,2)
  }

  // Articulated flight chair, bolsters and suspension rails.
  add(black,0,-.714,-.026,1.273,.087,1.18,bevel)
  add(steel,0,-.637,.245,.543,.184,.567,bevel)
  add(carbon,0,-.558,.177,.574,.095,.583,bevel)
  add(rubber,0,-.489,.153,.486,.107,.588,bevel)
  add(gray,0,-.169,.5,.521,.819,.094,bevel,[.117,0,0])
  for(let i=0;i<7;i++){
    add(black,0,-.419+i*.082,.381+i*.011,.416,.08,.115,bevel,[.128,0,0])
    add(black,0,-.434,-.097+i*.076,.375,.039,.074,bevel)
  }
  add(steel,0,.214,.539,.349,.147,.071,bevel)
  add(rubber,0,.206,.474,.29,.179,.101,bevel)
  add(black,0,.205,.421,.227,.125,.025,bevel)
  for(let s of sides){
    add(carbon,s*.237,-.207,.411,.089,.606,.161,bevel,[.126,0,s*.052])
    add(gray,s*.249,-.421,.149,.107,.171,.542,bevel)
    add(black,s*.233,-.382,.142,.085,.117,.477,bevel)
    add(steel,s*.264,-.267,.216,.079,.256,.172,bevel)
    add(rubber,s*.26,-.164,.161,.077,.059,.28,bevel)
    add(black,s*.26,-.137,.16,.071,.012,.253,bevel)
    for(let t of sides)for(let a=0;a<31;a++) add(gray,s*.26+t*.028,-.131,.047+a*.007,.001,.001,.004)
    // Two broad suspension straps, with stitched edges, fixed to the chair.
    local(s*.146,-.129,.279,.124,0,-s*.111,()=>{
      add(rubber,0,0,.017,.064,.48,.019,bevel)
      for(let k of sides){
        for(let j=0;j<52;j++) add(steel,.025*k,-.223+j*.0086,.0067,.0018,.005,.001)
      }
      add(steel,0,-.113,.008,.077,.082,.009,bevel)
      add(black,0,-.113,.001,.061,.067,.009,bevel)
      add(silver,0,-.113,-.006,.054,.012,.009)
      add(silver,0,-.073,-.004,.039,.028,.005)
      add(steel,0,-.204,.004,.054,.074,.017,bevel)
      add(redCap,0,-.191,-.006,.034,.022,.009,bevel)
      local(0,-.173,-.017,0,pi,0,()=>tag(0,0,0,.039,1))
    })
    add(black,s*.15,.067,.303,.081,.073,.07,bevel)
    add(gray,s*.15,.078,.265,.08,.038,.017,bevel)
    add(silver,s*.15,.081,.255,.047,.022,.009,bevel)
    add(steel,s*.242,-.374,.114,.044,.022,.132,bevel)
    add(black,s*.242,-.361,.114,.025,.011,.087,bevel)
    add(gray,s*.175,.112,.398,.082,.101,.064,bevel)
    add(black,s*.178,.114,.364,.061,.061,.021,bevel)
    pipe(steel,[s*.263,-.511,.523],[s*.264,.037,.573],.035)
    local(s*.127,-.592,-.487,-.538,0,0,()=>{
      add(gray,0,0,0,.139,.184,.038,bevel)
      for(let k=-4;k<=4;k++)add(black,0,k*.017,.02,.115,.011,.014,bevel)
    })
  }

  // Flanking navigation and electrical readouts with guarded selectors.
  for(let s of sides){
    local(s*.413,-.242,-.298,-.411,-s*.526,-s*.11,()=>{
      add(black,0,0,-.094,.321,.447,.307,bevel)
      add(gray,0,0,.063,.307,.423,.036,bevel)
      add(carbon,0,0,.081,.296,.409,.018,bevel)
      for(let u of sides)for(let v of sides)bolt(.137*u,.19*v,.091)
      add(steel,0,.071,.093,.199,.195,.023,bevel)
      add(black,0,.071,.109,.18,.18,.025,bevel)
      add(scopes[s>0?2:1],0,.071,.123,.149,.149,1,plane)
      flare(0,.071,.129,.29,.281,s>0?2:0)
      tag(0,.183,.096,.086,s>0?3:2)
      for(let i=-4;i<=4;i++){
        add(black,i*.024,-.048,.101,.022,.032,.02)
        add(i===2?green:i>0?dim:i===-1?orange:red,i*.024,-.048,.113,.014,.023,.011,bevel)
      }
      dial(.083,-.105,.1,.053)
      dial(-.083,-.105,.1,.053)
      for(let i=-1;i<=1;i++){
        face(black,i*.028,-.097,.104,.026,.023)
        pipe(bright,[i*.028,-.096,.113],[i*.028,-.108,.143],.008,pin)
        add(i===1?redCap:steel,i*.028,-.112,.144,.011,.016,.017,bevel)
      }
      add(black,0,-.162,.096,.235,.044,.021)
      for(let i=-6;i<=6;i++)add(i===2||i===-3?red:gray,i*.016,-.162,.107,.012,.026,.008)
      for(let t of sides){
        pipe(steel,[t*.118,.156,.113],[t*.118,-.019,.113],.009)
        for(let u of [-.021,.156])face(gray,t*.118,u,.102,.014,.024)
      }
    })
    // Sidewall switch boxes.
    local(s*.576,-.296,.133,-.68,-s*1.23,0,()=>{
      add(black,0,0,-.074,.423,.282,.255,bevel)
      add(steel,0,0,.059,.397,.261,.027,bevel)
      add(carbon,0,0,.076,.381,.249,.018,bevel)
      for(let i=0;i<7;i++){
        const x=(i-3)*.049
        lamp(i===3?green:i<2?red:dim,x,.097,.089,.008)
        dial(x,.042,.088,.029)
        for(let j=0;j<3;j++){
          add(black,x,-.017-j*.036,.09,.04,.033,.016)
          add((i+j)%4?gray:white,x,-.017-j*.036,.102,.026,.018,.015,bevel)
        }
      }
    })
  }

  // Twin-grip control column with the circular central phosphor display.
  pipe(gray,[0,-.649,-.322],[0,-.306,-.199],.107)
  for(let j=0;j<11;j++){
    add(black,0,-.606+j*.022,-.305+j*.008,.136,.016,.136,cylinder,[.34,0,0])
  }
  local(0,-.207,-.205,-.418,0,0,()=>{
    add(gray,0,-.046,-.057,.208,.15,.182,bevel)
    add(black,0,0,0,.31,.183,.105,bevel)
    add(steel,0,0,.054,.294,.165,.015,bevel)
    add(carbon,0,0,.061,.285,.158,.012,bevel)
    for(let s of sides){
      for(let t of sides)bolt(.133*s,.066*t,.068,.007)
      add(gray,s*.161,0,-.005,.069,.139,.109,bevel,[0,0,s*.072])
      add(black,s*.201,0,.005,.06,.23,.071,bevel,[0,0,s*.072])
      for(let k=-6;k<5;k++)add(carbon,s*(.201-k*.0012),k*.016,.012,.064,.011,.069,bevel,[0,0,s*.072])
      add(gray,s*.199,.095,.011,.079,.081,.106,bevel)
      add(black,s*.199,.096,.063,.068,.063,.023,bevel)
      face(redCap,s*.191,.096,.08,.038,.019,cylinder)
      face(red,s*.191,.096,.09,.017,.003,cylinder)
      lamp(s>0?green:red,s*.159,.046,.052,.01)
      add(silver,s*.196,.133,.022,.031,.023,.042,bevel)
    }
    face(black,0,0,.066,.146,.021,cylinder)
    ring(steel,0,0,.079,.068,.006)
    ring(black,0,0,.081,.061,.005)
    add(scopes[0],0,0,.083,.119,.119,1,disk)
    flare(0,0,.086,.214,.214,1)
    dial(-.103,0,.071,.039)
    for(let s of sides){
      dial(.103,s*.032,.071,.035)
      lamp(red,-.103,s*.046,.072,.014)
    }
    for(let s of sides){
      for(let k=0;k<7;k++){
        add(k===2?dim:gray,s*.074,.044-.014*k,.071,.004,.007,.002)
      }
      tag(s*.106,.067,.071,.022,s>0?3:1)
      add(silver,.199*s,.057,.058,.041,.004,.008)
      for(let j=0;j<4;j++)add(gray,.199*s,.11+j*.004,.077,.023,.0014,.001)
    }
    add(gray,0,.082,-.011,.058,.071,.056,bevel)
    add(black,0,.133,-.024,.017,.051,.024)
    lamp(red,0,.152,-.011,.006)
  })

  for(const {m,geo,transforms} of batches.values()){
    const mesh=new T.InstancedMesh(geo,m,transforms.length)
    transforms.forEach((matrix,index)=>mesh.setMatrixAt(index,matrix))
    scene.add(mesh)
  }
  const spots=[
    {name:'Pilot seat',position:[0,.135,.32],target:[0,-.101,-.927]},
    {name:'Flight controls',position:[.038,.137,.139],target:[0,-.207,-.204]},
    {name:'Port instruments',position:[.043,.128,.105],target:[-.51,-.124,-.219]},
    {name:'Aft hatch',position:[0,.326,-.514],target:[0,-.016,.423]}
  ]
  camera.position.fromArray(spots[0].position)
  camera.lookAt(...spots[0].target)
  return {scene,camera,spots,bounds:[-.15,.15,-.514,.32],walkable:()=>false}
}
