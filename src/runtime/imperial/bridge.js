// A scale interpretation of the Imperial-II bridge. Plan and visual references:
// https://www.theforce.net/swtc/towers.html#avenger and #pits
// https://www.theforce.net/swtc/Pix/books/swtj/bridgeblue.jpg
// Blue Metal Plate 4k roughness by Rob Tuytel / Poly Haven (CC0).
import * as T from 'three'
import { DECK_EXPOSURE } from './rules'
import { deckLight } from './deckLight'
import { dress } from './deckSurface'
import { beamsOf, createLamps } from './deckLamps'
import { createBow, outside } from './bow'
import { lampOf, readout, shipNow } from './shipState'
import { outsideNow, STANDING } from './outsideState'
import { createCrew } from './deckCrew'
import { createKit } from './deckKit'
import { createDisplays } from './deckDisplays'
import { BRIDGE_CREW, ENTRANCE, PIT_WALL, PLAN, REPEATER, VIEWPORTS, bridgeFloor } from './bridgePlan'
import { ARCH_FIXTURES, JAMB, PIT_CORNERS, PIT_RUNS, buildBridgeArch } from './bridgeArch'
import { HERO_MODELS, mountBridgeHero } from './bridgeHero'
import { loadGLTF } from '../../lib/three/gltfCache'
import {Reflector} from 'three/addons/objects/Reflector.js'
import { REFLECT_SIZE, guardReflector } from './reflectorGuard'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

function deck(scene,texture,aniso) {
  const outline = new T.Shape()
  outline.moveTo(-12,-12); outline.lineTo(12,-12); outline.lineTo(12,10); outline.lineTo(-12,10); outline.closePath()
  // (the crew pits, ./bridgePlan.js's outline: the shape's y is the room's −z)
  for (const s of [-1,1]) {
    const h = new T.Path()
    ;[...PLAN.outline].reverse().forEach(([x,z],i)=>h[i?'lineTo':'moveTo'](s*x,-z))
    h.closePath()
    outline.holes.push(h)
  }
  const metal = texture('bridge-metal')
  metal.wrapS=metal.wrapT=T.RepeatWrapping; metal.anisotropy=aniso
  const shader = {
    ...Reflector.ReflectorShader,
    uniforms:{...Reflector.ReflectorShader.uniforms,scuffs:{value:null}},
    vertexShader:Reflector.ReflectorShader.vertexShader
      .replace('varying vec4 vUv;', 'varying vec4 vUv; varying vec2 pos;')
      .replace('vUv =','pos = position.xy; vUv ='),
    fragmentShader:`
      uniform sampler2D scuffs, tDiffuse;
      varying vec4 vUv; varying vec2 pos;
      void main(){
        vec2 p=pos*.4;
        float wear=texture2D(scuffs,p).r;
        vec2 grid=abs(fract(pos/1.2)-.5);
        float width=max(.004,fwidth(grid.x)+fwidth(grid.y));
        float groove=.008/width*smoothstep(.497-width*.5,.497+width*.5,max(grid.x,grid.y));
        float shine=clamp(.23+(.3-wear)*.75,.05,.6);
        vec2 st=vUv.xy/vUv.w+vec2(.003,.008)*(wear-.3);
        vec3 reflected=vec3(0.);
        for(int i=0;i<9;i++){
          float k=float(i);
          reflected+=min(textureLod(tDiffuse,st+vec2(.0012*cos(k*2.4),.0021*sin(k*2.4))*sqrt(k),1.12).rgb,vec3(1.9));
        }
        float ao=.23+.77*smoothstep(0.,1.6,min(8.64+pos.y,min(8.3-abs(pos.x),8.41-length(vec2(pos.x,max(0.,pos.y))))));
        ao*=.63+.37*smoothstep(.0,.23,min(abs(1.2-abs(pos.x)),abs(5.4-abs(pos.x)))+max(0.,abs(pos.y+2.)-4.52));
        // Sunlight cut by the sloping frames crosses only the brushed paint.
        vec3 paint=vec3(.019,.029,.043)+vec3(.031,.044,.055)*getShadowMask();
        vec3 c=(reflected*shine/9.+paint*(.45+wear*1.7))*ao;
        gl_FragColor=vec4(c*(1.-groove*.78),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }
  // (its picture held to REFLECT_SIZE, ./reflectorGuard.js: read a mip down, at 1.12 where 1,024 wide read 1.8, the same blur)
  const floor=new Reflector(new T.ShapeGeometry(outline), {shader,textureWidth:REFLECT_SIZE.bridge[0],textureHeight:REFLECT_SIZE.bridge[1],multisample:0})
  floor.material.uniforms.scuffs.value=metal
  floor.rotation.x=-Math.PI/2
  const reflection=floor.getRenderTarget().texture
  reflection.generateMipmaps=true; reflection.minFilter=T.LinearMipmapLinearFilter
  scene.add(floor)
  return metal
}

// Space beyond the glass, in true directions: the stars, and the world the
// ship stands off with its air, where ./outsideState.js says they are.
function sky() {
  const mat=new T.ShaderMaterial({
    side:T.DoubleSide, depthWrite:false,
    uniforms:{uStanding:{value:1},uSun:{value:new T.Vector3()},uWorld:{value:new T.Vector4()},uSea:{value:new T.Vector3()},uCloud:{value:new T.Vector3()},uAir:{value:new T.Vector3()}},
    vertexShader:`
      varying vec3 dir;
      void main(){
        vec4 world=modelMatrix*instanceMatrix*vec4(position,1.);
        dir=world.xyz-cameraPosition;
        gl_Position=projectionMatrix*viewMatrix*world;
      }
    `,
    fragmentShader:`
      varying vec3 dir;
      uniform vec3 uSun,uSea,uCloud,uAir; uniform vec4 uWorld; uniform float uStanding;
      float hash(vec2 p){
        vec3 x=fract(p.xyx*.1031);
        x+=dot(x,x.yzx+33.33);
        return fract((x.x+x.y)*x.z);
      }
      float noise(vec2 p){
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      float fbm(vec2 p) {
        float x=0., a=.5;
        for(int i=0;i<8;i++){
          x+=a*noise(p); p=mat2(1.7,1.2,-1.2,1.7)*p+12.3; a*=.52;
        } return x;
      }
      void main(){
        vec3 d=normalize(dir);
        vec2 q=vec2(atan(d.x,-d.z),asin(d.y));
        float aa=length(fwidth(q));
        vec3 c=vec3(.001,.003,.008);
        for(int i=0;i<3;i++){
          float n=20.+float(i)*22.;
          vec2 grid=q*n+17.51;
          float a=hash(floor(grid)); float b=hash(floor(grid)+71.);
          float r=length(fract(grid)-vec2(.15+.7*b,.15+.7*hash(floor(grid)+2.)));
          float fall=max(.009,n*aa*.31);
          c+=vec3(.73,.88,1.)*pow(a,12.)*(exp(-r*r/fall/fall)*2.2+exp(-r*21.)*.13);
        }
        vec3 ctr=uWorld.xyz; float size=uWorld.w;
        float t=dot(d,ctr);
        float delta=t*t-1.+size*size;
        float lit=uStanding>.5 ? clamp(.79-d.x*1.24,.05,1.) : clamp(.55+dot(d,uSun)*.9,.05,1.);
        if(size>0. && delta>0. && t>0.){
          vec3 n=normalize(d*(t-sqrt(delta))-ctr);
          float light=uStanding>.5 ? max(dot(n,normalize(vec3(-.65,.55,-.25))),0.) : max(dot(n,uSun)*.8+.2,0.);
          vec2 p=n.xz*12.;
          float f=fbm(p*1.6+fbm(p));
          float cloud=fbm(p*5.+f*3.5);
          c=mix(uSea,uCloud,smoothstep(.32,.91,cloud*.58+f*.6))*light*1.35;
          c+=(uStanding>.5 ? vec3(.08,.23,.55) : uAir*.45)*exp(-delta*12.)*lit;
        }
        if(size>0. && t>0.) c+=lit*uAir*(exp(-abs(delta)*38.)+exp(-abs(delta)*280.)*1.7);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  return mat
}

function raster(w,h,paint){
  const canvas=document.createElement('canvas'); canvas.width=w; canvas.height=h
  paint(canvas.getContext('2d'))
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace; tex.anisotropy=4
  return tex
}

function scope(n,rng) {
  const color=['#68ffaf','#a1d3ff','#ffc595','#8fe6ff'][n]
  const map=raster(768,576,c=>{
    c.fillStyle='#081823'; c.fillRect(0,0,768,576)
    c.strokeStyle=c.fillStyle=c.shadowColor=color; c.shadowBlur=6
    c.lineWidth=3
    c.globalAlpha=.28
    for(let i=0;i<768;i+=36){ c.fillRect(i,0,2,576); c.fillRect(0,i,768,2) }
    c.globalAlpha=.83
    c.strokeRect(14,14,740,548)
    c.font='bold 20px monospace'
    c.fillText(['NAV // 03','RELAY // 01','SYNC // 24','AUX // 17'][n],36,48)
    c.save(); c.translate(306,285)
    if(n%2===0){
      for(let i=1;i<6;i++){c.beginPath(); c.arc(0,0,i*45,0,Math.PI*2); c.stroke()}
      for(let i=0;i<90;i++){c.rotate(Math.PI/45); c.fillRect(0,228,2,i%5?7:15)}
      for(let i=0;i<14;i++) c.fillRect(rng()*300-150,rng()*275-138,9,9)
      c.rotate(-1); c.fillRect(0,-3,225,5)
      for(let i=0;i<40;i++){c.globalAlpha=.55-i/75;c.fillRect(0,0,222,5);c.rotate(-.02)}
    } else {
      for(let i=0;i<11;i++){
        c.beginPath()
        for(let j=-6;j<=6;j++) c.lineTo(j*32+i*8-35,i*25-65-130*Math.exp(-Math.pow(j-i*.25,2)*.25)*rng())
        c.stroke()
      }
    }
    c.restore()
    for(let i=0;i<20;i++){c.fillRect(617,53+i*21,28+rng()*90,4)}
    c.font='bold 15px monospace'
    for(let i=0;i<4;i++) c.fillText(String(1397*n+i*17).padStart(6,'0'),624,480+i*20)
    c.shadowBlur=0; c.fillStyle='rgba(0,0,0,.42)'
    for(let i=0;i<576;i+=5) c.fillRect(0,i,768,2)
  })
  return new T.MeshBasicMaterial({map,color:new T.Color(1.7,1.7,1.7)})
}

// The bridge's fittings (./deckLamps.js): six lanes of louvred banks over
// the walk and the pits (each twelve lamps of 1.55 m pitch, one area light a
// lane), the consoles' glow in each pit and at the side stations, the door's
// lamp, and three battle lamps on the trunk that the alarm lights.
// The repeater: a lectern added at the head of the command walk, starboard of its middle, that
// prints the ship's own state (./deckDisplays.js). The room's own scopes are untouched.
// The main entrance, aft: a double door (its numbers ./bridgePlan.js's ENTRANCE), its clear opening
// the room beyond is drawn through (./doorView.js).
export { BRIDGE_CREW, ENTRANCE, REPEATER }
const LANES=[-9.73,-6.21,-2.69,2.69,6.21,9.73]
// (the room's own lamp colour, as it was made: its lights were 0x97cbff, its lamp faces 2.2, 3.3, 5.1)
const BRIDGE_LAMP=Object.freeze([.59,.8,1]), BRIDGE_FACE=Object.freeze([2.2,3.3,5.1])
export const BRIDGE_FIXTURES = Object.freeze([
  ...LANES.map((x,i)=>({id:'bank-'+i, kind:'bank', at:[x,3.8,-.237], size:[.75,18.32], colour:BRIDGE_LAMP, power:Math.abs(x)<3?5.2:4})),
  ...[-1,1].flatMap(s=>[-1.6,1.3,4.2].map((z,i)=>({id:`pit-${s<0?'port':'starboard'}-${i}`, kind:'glow', at:[s*3.2,-.32,z], size:[.44,.33], colour:[.62,.9,1], power:2.6, reach:4.5}))),
  ...[-1,1].map(s=>({id:`side-${s<0?'port':'starboard'}`, kind:'glow', at:[s*8.9,1.8,3.15], size:[.58,.43], colour:[.62,.9,1], power:5, reach:6})),
  // (an addition: the repeater at the head of the walk)
  {id:'repeater', kind:'glow', at:[REPEATER.x,1.25,REPEATER.z+.2], size:[.5,.34], colour:[.62,.9,1], power:1.4, reach:3},
  {id:'door', kind:'glow', at:[0,3.2,8.2], size:[.9,.06], colour:[1,.2,.14], power:2.4, reach:5},
  ...[-5,1,6.2].map((z,i)=>({id:'battle-'+i, kind:'battle', at:[0,3.38,z], size:[.14,2.1], power:46, reach:15})),
])
// The air under the banks, falling past the walk into the crew pits; the
// room's haze as far as the viewports.
export const BRIDGE_AIR = Object.freeze({
  beams: beamsOf(BRIDGE_FIXTURES,{drop:5.5,spread:1.1,strength:.42}),
  haze: [0.0105, 0.011, 0.012], sigma: 0.03, reach: 24, exposure: DECK_EXPOSURE,
})

// The bridge's watch (./deckCrew.js, posts ./bridgePlan.js's BRIDGE_CREW): one walking the command
// walk, one in each pit behind its consoles (the seats wait for a seated clip), a trooper each side
// of the door. Admiral Piett at the glass is not of the watch: he is one of the two people the ship
// is walked as (./people.js's START, stood by ./deckPerson.js wherever he was left).
// The arch's rows (./bridgeArch.js) with the room's own: every fitting of the bridge, one table.
const ALL_FIXTURES = Object.freeze([...BRIDGE_FIXTURES, ...ARCH_FIXTURES])

export async function bridge(texture,{renderer,load=loadGLTF,root=import.meta.env?.BASE_URL??'/'}){
  const scene = new T.Scene()
  const aniso=renderer?.capabilities?.getMaxAnisotropy?.()||8
  // The owner's Blender kit and the Empire's crest (./bridgeHero.js): a file that will not load leaves
  // the arch's own parts and the painted insignia in its place
  const [heroKit,crestKit]=await Promise.all([HERO_MODELS.kit,HERO_MODELS.crest].map(url=>Promise.resolve().then(()=>load(root+url)).catch(()=>null)))
  const hero=mountBridgeHero({scene,kit:heroKit,crest:crestKit,anisotropy:aniso})
  // (far enough for a fleet's line 5 km off; what the depth keeps near the glass is set by the near
  // plane alone, so the room loses nothing: at 5 km two things must stand 15 m apart to be told apart)
  const camera = new T.PerspectiveCamera(62,1,.06,16000)
  let seed=8711
  const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const metal=(color,roughness=.46,metalness=.27)=>new T.MeshStandardMaterial({color,roughness,metalness})
  const basic=(r,g,b)=>new T.MeshBasicMaterial({color:new T.Color(r,g,b)})
  // (the paints, the lit colours and the four scopes are as the room was made)
  const black=metal(0x11151a), dark=metal(0x282e37), gun=metal(0x434951,.35),
    light=metal(0x939aa4,.4), trim=metal(0x747a85,.29,.52), paint=metal(0x69717c),
    rubber=metal(0x101014,.88,.1), red=basic(1.94,.005,.044),
    amber=basic(2.7,1,.25), blue=basic(.16,1.3,3.7), ivory=basic(3.5,3.1,2.65)
  const screens=[0,1,2,3].map(n=>scope(n,rng))
  const lamps=createLamps(scene,ALL_FIXTURES,{face:BRIDGE_FACE})
  const white=lamps.faces.white
  const insignia = new T.MeshBasicMaterial({
    transparent:true, depthWrite:false,
    map:raster(1024,1024,c=>{
      c.translate(512,512)
      c.strokeStyle=c.fillStyle='#a6b6c7'
      function ring(radius,width) {
        c.beginPath(); c.lineWidth=width; c.arc(0,0,radius,0,Math.PI*2); c.stroke()
      }
      ring(479,38); ring(415,22); ring(198,34)
      for(let i=0;i<6;i++){
        c.rotate(Math.PI/3)
        c.fillRect(-55,177,110,238)
        c.fillRect(-94,245,188,81)
        c.fillRect(-84,175,168,43)
        c.rotate(Math.PI/6);c.fillRect(-26,365,52,113);c.rotate(-Math.PI/6)
      }
      c.beginPath(); c.arc(0,0,186,0,Math.PI*2); c.fill()
    }),opacity:.66
  })
  // Screen-printed miniature indexing decals on service plates.
  const decals=[0,1,2,3].map(id=>new T.MeshBasicMaterial({
    transparent:true,depthWrite:false,
    map:raster(1024,192,c=>{
      c.fillStyle='#0c1118'; c.fillRect(0,0,1024,192)
      c.fillStyle='#b9c1c6'
      for(let i=0;i<11;i++) {
        const x=16+i*59
        c.fillRect(x,30,42,11); c.fillRect(x,27,7,68)
        c.fillRect(x+31,39+((i*89+id*45)%37),10,15)
        c.fillRect(x+5,31+((i*61+id*82)%41),34,8)
        if(i%3===0)c.fillRect(x+23,73,26,14)
      }
      c.fillRect(18,113,630,9)
      for(let i=0;i<28;i++) c.fillRect(17+i*23,142,9+(i*17)%13,20)
      c.fillStyle=id%2?'#d14c4a':'#e6e7e8'
      c.fillRect(712,31,52,125);c.fillRect(778,31,52,125)
      c.font='bold 120px monospace'; c.fillText('0'+(id+1),850,141)
    }),opacity:.82
  }))

  const bloom=raster(128,128,c=>{
    let g=c.createRadialGradient(64,64,0,64,64,64)
    g.addColorStop(0,'white'); g.addColorStop(.22,'#ffffff55');g.addColorStop(.56,'#ffffff14');g.addColorStop(1,'#ffffff00')
    c.fillStyle=g;c.fillRect(0,0,128,128)
  })
  const glows=[0xaddaff,0xff3121,0xffbd65].map(color=>new T.MeshBasicMaterial({
    color,map:bloom,transparent:true,blending:T.AdditiveBlending,depthWrite:false,opacity:.47,side:T.DoubleSide
  }))
  const unit=new T.BoxGeometry(), soft=new RoundedBoxGeometry(1,1,1,1,.075),
    cylinder=new T.CylinderGeometry(.5,.5,1,16), knob=new T.CylinderGeometry(.5,.5,1,7), flat=new T.PlaneGeometry()
  const batches=new Map()
  // (the entrance's two leaves are drawn apart from the room's batches, so they slide: ./deckDoor.js)
  const leaves=[]
  let into=null
  let base=new T.Matrix4()
  function frame(x,y,z,angle,fn,tilt=0) {
    const old=base
    base=base.clone().multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(tilt,angle,0,'YXZ')).setPosition(x,y,z))
    fn(); base=old
  }
  function box(m,x,y,z,w,h,d,geo=unit,tilt=0){
    let key=m.id+':'+geo.id
    const list=into??batches
    if(!list.has(key)) list.set(key,{m,geo,transforms:[]})
    const t=new T.Matrix4().makeRotationX(tilt).scale(new T.Vector3(w,h,d)).setPosition(x,y,z)
    list.get(key).transforms.push(t.premultiply(base))
  }
  function leaf(fn){
    const own=new Map()
    into=own; fn(); into=null
    leaves.push(own)
  }
  const glow=(x,y,z,w,h,i=0)=>box(glows[i],x,y,z,w,h,1,flat)
  function indicator(x,y,z,w=.055,h=.022,light=null) {
    const m=light || [red,amber,ivory,white,white,blue,gun,black,black][Math.floor(rng()*9)]
    box(black,x,y,z,w+.015,h+.015,.016)
    box(m,x,y,z+.011,w,h,.012)
  }
  function panel(x,y,z,w,h) {
    box(black,x,y,z,w,h,.055)
    box(dark,x,y,z+.028,w-.024,h-.028,.028)
    let cols=Math.max(1,Math.floor(w/.103)),rows=Math.max(2,Math.floor(h/.1))
    for(let i=0;i<cols;i++){
      let tc=x+w*((i+.5)/cols-.5)
      for(let j=0;j<rows;j++){
        let ty=y+h*((j+.5)/rows-.5)
        if(rng()>.72) box(black,tc,ty,z+.05,.039,.039,.029,knob,Math.PI/2)
        else if(rng()>.17) indicator(tc,ty,z+.05,.059,rng()>.55?.04:.018)
        else for(let k=-1;k<2;k++) box(rng()>.4?white:black,tc,ty+k*.018,z+.05,.05,.007,.008)
      }
    }
  }
  function monitor(x,y,z,w,idx){
    box(gun,x,y,z,w*1.23,w,.1,soft)
    box(black,x,y,z+.038,w*1.12,w*.87,.06,soft)
    box(screens[idx],x,y,z+.07,w,w*.75,1,flat)
    glow(x,y,z+.08,w*1.9,w*1.8)
  }
  // A low sun through the nine windows reaches the command walk
  // between the mullions and the sills.
  const key=new T.DirectionalLight(0xe1efff,2.04)
  // (the sun stands where it is outside, 32 m off along its true direction)
  const out=outsideNow()
  scene.add(key)
  // Broad reflections of the ceiling louvres and the console banks for
  // painted metal. The deck itself reflects the live view.
  const panels=new Uint16Array(256*128*4)
  for(let y=0;y<128;y++) for(let x=0;x<256;x++){
    const ceiling=y>82 && y<115 && x%32<6 && y%7<4
    const strip=y>53 && y<67 && x%16<2 && y%4<3
    const l=ceiling ? 3.6 : strip ? 1.7 : y>63 ? .128 : .043
    const i=(y*256+x)*4
    ;[l*.71,l*.86,l,1].forEach((v,j)=>panels[i+j]=T.DataUtils.toHalfFloat(v))
  }
  const env=new T.DataTexture(panels,256,128,T.RGBAFormat,T.HalfFloatType)
  env.mapping=T.EquirectangularReflectionMapping
  env.needsUpdate=true
  scene.environment=env
  scene.environmentIntensity=.65
  const skyMat=sky()
  // What is outside is read as the ship turns (./outsideState.js: the helm sets it each step):
  // the stars' and the world's place, and the sun's through the glass with its shadow.
  let seen=null
  function lookOut(now){
    if(now===seen) return false
    seen=now
    const u=skyMat.uniforms, w=now.world
    u.uStanding.value=now===STANDING?1:0
    u.uSun.value.set(...now.sun)
    u.uWorld.value.set(...(w?.dir??[0,-1,0]),w?.radius??0)
    if(w){ u.uSea.value.set(...w.sea); u.uCloud.value.set(...w.cloud); u.uAir.value.set(...w.air) }
    key.position.set(...now.sun).multiplyScalar(32)
    key.shadow.needsUpdate=true
    return true
  }
  lookOut(out)
  const wear=deck(scene,texture,aniso)
  // Every metal takes the scan as relief, roughness and wear
  // (./deckSurface.js). The contact darkening is the room's own, by plan:
  // the deck edges, the sill and the ceiling junctions.
  const shade=`{
    vec3 wpos=deckWorld;
    float ao=.36+.64*smoothstep(.0,.416,min(abs(wpos.y+.058),abs(wpos.y+1.71)));
    float radial=length(vec2(wpos.x,min(wpos.z,0.)));
    ao*=.29+.71*smoothstep(0.,.69,abs(wpos.y-3.69)+max(0.,7.8-radial));
    ao*=.34+.66*smoothstep(0.,.373,abs(wpos.y-.824)+max(0.,8.1-radial));
    ao*=.35+.65*smoothstep(0.,.143,abs(wpos.y-4.002));
    ao*=.62+.38*smoothstep(.0,.39,8.84-wpos.z);
    outgoingLight*=ao;
  }`
  const kinds=new Map([[black,'dark'],[dark,'dark'],[gun,'bare'],[light,'painted'],[trim,'bare'],[paint,'painted'],[rubber,'rubber']])
  for(const [m,kind] of kinds) dress(m,kind,{scan:wear,floors:[0,-1.7],shade})

  // Each bay has a machined bevel around a rounded trapezoidal hole.
  const {step,radius}=VIEWPORTS, bay=2*radius*Math.tan(step/2)
  function viewport(taper,outer,inner,depth,bevel,material,z){
    const shape=new T.Shape()
    function contour(path,shrink,r){
      const w=bay/2-shrink, h=1.42-shrink
      const b=w+taper,t=w-taper
      path.moveTo(-b+r,-h)
      path.lineTo(b-r,-h);path.quadraticCurveTo(b,-h,b-r*taper/h,-h+r)
      path.lineTo(t+r*taper/h,h-r);path.quadraticCurveTo(t,h,t-r,h)
      path.lineTo(-t+r,h);path.quadraticCurveTo(-t,h,-t-r*taper/h,h-r)
      path.lineTo(-b+r*taper/h,-h+r);path.quadraticCurveTo(-b,-h,-b+r,-h);path.closePath()
    }
    contour(shape,outer,outer<0?.02:.22)
    const hole=new T.Path();contour(hole,inner,.2);shape.holes.push(hole)
    const geom=new T.ExtrudeGeometry(shape,{depth,curveSegments:6,bevelEnabled:true,bevelSegments:3,bevelSize:bevel,bevelThickness:bevel})
    box(material,0,2.26,z,1,1,1,geom)
  }
  for(let i=-4;i<=4;i++){
    const a=i*step
    frame(Math.sin(a)*radius,0,-Math.cos(a)*radius,-a,()=>{
      let taper=i%2?-.44:.44
      box(skyMat,0,2.26,-.172,3.526,2.73,1,flat)
      viewport(taper,-.048,.29,.29,.036,light,-.19)
      viewport(taper,.255,.336,.13,.014,trim,-.084)
      viewport(taper,.316,.39,.075,.011,black,-.101)
      box(gun,0,.4,0,bay+.1,.89,.63)
      box(black,0,.4,.31,bay-.03,.77,.14)
      for(let j=-2;j<=2;j++){
        const x=j*bay/5
        box(dark,x,.37,.375,bay/5-.009,.61,.21,soft,.105)
        if(j!==0 && j!==1) indicator(x,.49,.513,.043,j===-1?.25:.105,j===-1?red:white)
        if(j===-1) glow(x,.48,.55,.58,.9,1)
      }
      frame(0,.78,.37,0,()=>{
        box(paint,0,0,0,bay-.01,.47,.145)
        for(let j=-3;j<=3;j++){
          if((i+j)%3===0) panel(j*.345,0,.053,.318,.32)
          else {
            box(gun,j*.345,0,.074,.335,.34,.015)
            for(let k=0;k<6;k++) box(black,j*.345,.06-k*.018,.083,.19,.009,.006)
          }
        }
      },-1.035)
      box(dark,0,3.96,0,bay+.15,.68,1)
      box(black,0,3.845,.51,bay,.38,.2)
      box(gun,0,3.77,.61,bay-.06,.14,.12)
      box(white,0,3.685,.61,1.13,.026,.07)
      glow(0,3.68,.68,2.4,.48)
      box(black,0,3.512,.153,.38,.041,.06)
      box(decals[(i+4)%4],0,3.503,.187,.259,.047,1,flat)
      for(let side of [-1,1]) {
        box(gun,side*.681,1.033,.123,.094,.031,.012)
        box(black,side*.681,1.033,.131,.043,.011,.014)
        box(decals[(i+4)%4],side*.861,.38,.513,.204,.038,1,flat)
      }
      for(let k=-2;k<=2;k++){
        for(const j of [-1,1]){
          box(trim,k*.506+j*.173,.2,.507,.016,.016,.016,knob,Math.PI/2)
        }
      }
    })
  }

  // Sunken workstations. The six desks face forward in pairs across each pit.
  function chair(x,z){
    box(black,x,-1.65,z,.47,.065,.47,cylinder)
    box(trim,x,-1.443,z,.115,.42,.115,cylinder)
    box(gun,x,-1.189,z,.563,.106,.546,soft)
    box(rubber,x,-1.11,z,.55,.112,.532,soft)
    box(gun,x,-.858,z+.23,.536,.64,.107,soft,.12)
    box(rubber,x,-.832,z+.182,.48,.53,.091,soft,.12)
    box(dark,x,-.84,z+.284,.422,.421,.041,soft,.12)
    for(const s of [-1,1]) {
      box(gun,x+s*.273,-1.052,z,.047,.32,.061)
      box(black,x+s*.273,-.883,z,.076,.07,.38,soft)
    }
  }
  function consoleStation(x,y,z,id) {
    box(dark,x,y-.52,z,1.09,.89,.64,soft)
    box(black,x,y-.45,z+.309,.945,.54,.056)
    box(paint,x,y,z,1.145,.19,.87,soft)
    box(dark,x,y+.221,z-.153,1.145,.477,.4,soft,-.241)
    box(gun,x,y+.468,z-.21,1.09,.056,.353,soft)
    box(dark,x-.208,y+.496,z-.206,.536,.019,.191,soft)
    for(let k=-4;k<=4;k++) box(black,x-.208,y+.506,z-.207+k*.016,.497,.009,.008)
    box(decals[id],x+.288,y+.497,z-.226,.291,.054,1,flat,-Math.PI/2)
    box(black,x,y+.203,z-.373,.852,.232,.123)
    box(gun,x,y+.204,z-.43,.812,.194,.046)
    for(let k=-2;k<=2;k++)box(black,x,y+.202+k*.028,z-.454,.55,.014,.015)
    box(black,x,y-.411,z-.321,.839,.439,.043)
    box(gun,x,y-.412,z-.344,.816,.418,.022)
    for(let k=0;k<5;k++) box(black,x,y-.508+k*.053,z-.355,.557,.022,.019)
    box(red,x+.39,y+.223,z-.455,.022,.041,.019)
    frame(x,y+.248,z+.043,0,()=>{
      monitor(-.08,0,0,.442,id)
      panel(.36,0,.014,.24,.379)
      for(let i=-1;i<3;i++) indicator(-.441,.086-i*.054,.063,.055,.023,i===0?red:gun)
    },-.241)
    frame(x,y+.108,z+.27,0,()=>{
      box(black,0,0,0,1.006,.274,.027)
      for(let k=-6;k<=6;k++) for(let j=-1;j<=1;j++){
        box(rng()>.09?gun:(k<3?white:red),k*.065,.058*j,.029,.053,.043,.023)
      }
      box(trim,.461,0,.012,.047,.15,.052)
    },-1.45)
  }
  // A pit wall's consoles (./bridgeArch.js's PIT_RUNS, the starboard pit's: local x runs from the run's
  // first corner there, from its second in the port pit): between the corners' insets, less a stair's
  // bay, framed by a jamb each side; the deck's lip over all of it but the bays.
  function railRun(x1,z1,x2,z2,dir,run) {
    const len=Math.hypot(x2-x1,z2-z1), u=v=>dir<0?len/2-v:v-len/2
    const open=run.gaps.map(([a,b])=>[Math.min(u(a),u(b)),Math.max(u(a),u(b))])
    const cut=(spans)=>open.reduce((all,[a,b])=>all.flatMap(([p,q])=>[[p,Math.min(q,a)],[Math.max(p,b),q]]),spans).filter(([p,q])=>q-p>.02)
    frame((x1+x2)/2,0,(z1+z2)/2,-Math.atan2(z2-z1,x2-x1)+(dir<0?Math.PI:0),()=>{
      box(black,0,-.9,-.042,len+.061,1.8,.09)
      for(const [p,q] of cut([[-(len+.025)/2,(len+.025)/2]])){
        const c=(p+q)/2, w=q-p
        box(gun,c,-.074,0,w,.144,.158)
        box(trim,c,.006,0,w,.021,.144)
        box(black,c,.015,0,w,.007,.085)
        box(gun,c,.02,0,w,.006,.049)
      }
      for(const [p,q] of cut([[Math.min(u(run.start),u(len-run.end)),Math.max(u(run.start),u(len-run.end))]])){
        const span=q-p, repeat=Math.max(1,Math.round(span/.61))
        for(let i=0;i<repeat;i++){
          const x=p+(i+.5)*span/repeat, w=span/repeat
          box(dark,x,-.893,.064,w-.01,1.495,.22)
          box(paint,x,-.61,.135,w-.024,.779,.111)
          if(i%3!==0){
            panel(x,-.597,.18,.46,.693)
            glow(x,-.615,.264,Math.min(.59,w),.79)
          } else {
            box(gun,x,-.61,.186,.378,.599,.025)
            for(let l=0;l<7;l++) box(black,x,-.8+l*.023,.206,.28,.011,.019)
            indicator(x-.131,-.395,.206,.037,.069,red)
          }
          box(black,x,-1.309,.191,w-.035,.51,.056)
          if(i%4===0) {
            box(white,x,-1.53,.245,.235,.021,.042)
            glow(x,-1.51,.26,.66,.35)
          }
        }
      }
      // (a stair's bay: a jamb of dark gunmetal each side, the consoles' depth, the lip to the floor)
      for(const [a,b] of open) for(const x of [a+JAMB/2,b-JAMB/2]) box(gun,x,-.85,PIT_WALL.depth/2,JAMB,1.7,PIT_WALL.depth)
    })
  }
  for(const s of [-1,1]){
    box(dark,s*3.15,-1.768,1,5.11,.136,12.1)
    const path=[...PLAN.outline,PLAN.outline[0]]
    path.slice(1).forEach(([x,z],j)=>railRun(path[j][0]*s,path[j][1],x*s,z,s,PIT_RUNS[j]))
    // (where two walls meet square, the corner their consoles stop short of is a post of its own)
    for(const c of PIT_CORNERS) if(Math.abs(c.angle-Math.PI/2)<1e-6){
      const d=PIT_WALL.depth/Math.SQRT2
      box(dark,s*(c.at[0]+c.bisector[0]*d),-.923,c.at[1]+c.bisector[1]*d,PIT_WALL.depth,1.554,PIT_WALL.depth)
    }
    for(let i=0;i<3;i++){
      for(let j=0;j<2;j++){
        const x=s*(2.52+1.4*j), z=-1.737+i*2.87
        consoleStation(x,-.791,z,(i+j+(s>0?1:0))%4)
        chair(x,z+.88)
      }
    }
    for(let i=0;i<4;i++){
      // Tiny segmented lights set just into the lip of the command walk.
      box(white,s*1.197,.027,-4.6+i*3.59,.037,.009,.16)
    }
    box(black,s*1.014,.006,.88,.051,.008,11.487)
    box(paint,s*1.01,.01,.88,.024,.01,11.487)
    for(let i=0;i<10;i++){
      const z=-4.414+i*1.2
      box(gun,s*1.088,.006,z,.063,.011,.255)
      for(let k=-4;k<=4;k++) box(black,s*1.088,.013,z+.022*k,.05,.007,.012)
      box(trim,s*.909,.005,z,.044,.012,.044,cylinder)
    }
    // Darkened side stations behind angled jambs.
    frame(s*9.815,0,3.153,-s*Math.PI/2,()=>{
      box(gun,0,2,0,12.55,4.67,.17)
      box(black,0,1.962,.143,6.4,3.65,.29)
      for(let i=-3;i<=3;i++){
        const x=i*.854
        box(paint,x,1.937,.25,.83,3.76,.39)
        if(i===0||i===1) {
          box(black,x,1.786,.46,.819,1.43,.114)
          monitor(x,1.809,.574,.578,i+2)
        } else {
          panel(x,1.96,.46,.626,1.294)
        }
        box(gun,x,.377,.568,.81,.61,.292)
        frame(x,1,.69,0,()=>{
          box(dark,0,0,0,.817,.716,.27)
          panel(0,0,.133,.51,.44)
        },-.87)
      }
      for(const u of [-1,1]){
        box(black,u*4.784,2,.713,2.48,4.55,1.25)
        box(paint,u*4.744,2,1.343,2.562,4.51,.36)
        for(let i=0;i<5;i++){
          box(gun,u*4.744,.468+i*.8,1.53,2.49,.784,.041)
          box(dark,u*5.394,.565+i*.8,1.56,.189,.032,.029)
        }
        // (the Empire's crest, the owner's model, where it loaded: ./bridgeHero.js; the painted one if not)
        if(!hero.drawn.crest) box(insignia,u*4.789,1.787,1.595,1.239,1.239,1,flat)
        box(decals[u===1?1:2],u*4.789,.974,1.603,.558,.105,1,flat)
        box(black,u*4.789,.274,1.557,1.478,.144,.042)
        box(white,u*4.789,.235,1.581,1.234,.022,.02)
        glow(u*4.789,.236,1.618,2.31,.474)
        // (the jamb: its lamp is the arch's, ./bridgeArch.js's LUMINAIRES, hung on its face)
        box(light,u*3.505,2,1.472,.51,4.3,.372,soft)
      }
      box(light,0,3.848,1.469,7.31,.666,.289,soft)
      box(black,0,3.512,1.504,6.295,.181,.13)
      for(let i=-5;i<=5;i++) box(white,i*.521,3.483,1.576,.413,.034,.058)
    })
  }

  // Main entrance, flanked by recessed equipment cabinets.
  frame(0,0,9.3,Math.PI,()=>{
    box(black,0,1.964,0,21,4.496,.41)
    for(let s of [-1,1]){
      leaf(()=>{
      box(gun,s*.786,1.562,.265,1.55,3.15,.116)
      box(paint,s*.746,1.56,.352,1.292,2.988,.065)
      box(black,s*.8,1.921,.391,1.351,.315,.031)
      box(dark,s*.8,1.921,.409,1.25,.276,.021)
      box(red,s*.186,1.921,.426,.021,.155,.018)
      box(decals[s>0?0:1],s*.8,1.921,.426,.691,.129,1,flat)
      box(black,s*.839,.398,.398,.896,.243,.041)
      for(let k=0;k<5;k++)box(gun,s*.839,.305+k*.046,.427,.833,.025,.036)
      for(let k of [-1,1])box(dark,s*.809+k*.396,1.114,.398,.016,.914,.01)
      })
      // (the door's flanking cabinet: its lamp is the arch's, hung on its face)
      box(paint,s*1.663,1.62,.42,.464,3.51,.596,soft)
      box(gun,s*2.206,1.882,.355,.587,4.112,.478)
      panel(s*2.193,1.338,.617,.31,.571)
      for(let j=0;j<5;j++){
        const x=s*(3+j*1.165)
        box(paint,x,1.847,.36,1.116,4.31,.45)
        box(black,x,1.87,.584,1.01,2.77,.166)
        box(gun,x,1.871,.672,.911,2.62,.108)
        box(decals[j%4],x,.734,.748,.396,.081,1,flat)
        for(let k=0;k<9;k++)box(black,x,2.702+k*.035,.734,.731,.019,.039)
        if(j%2===0){
          monitor(x,2.13,.718,.612,(j+1)%4)
          panel(x,1.255,.721,.677,.866)
        } else {
          panel(x,1.871,.724,.591,1.876)
        }
        box(white,x,.292,.595,.643,.033,.04)
        glow(x,.295,.627,1.06,.392)
      }
    }
    box(light,0,3.378,.502,3.679,.631,.488,soft)
    box(black,0,3.36,.747,2.45,.359,.11)
    for(let k=-1;k<=1;k++) box(red,.311*k,3.332,.824,.243,.058,.037)
    glow(0,3.348,.858,1.739,.546,1)
  })

  // Exposed trunk lines and louvered overhead light banks.
  box(black,0,4.293,0,21,.479,21)
  for(let s of [-1,1]){
    for(let j=0;j<6;j++){
      let x=j%2===1 ? s*Math.abs(LANES[2-(j-1)/2]) : s*(.93+j*1.76)
      for(let i=0;i<12;i++){
        const z=-8.773+i*1.552
        box(dark,x,4.004,z,1.734,.166,1.509)
        box(gun,x,3.922,z,1.658,.074,1.432)
        if(j%2===1){
          box(black,x,3.877,z,1.07,.08,1.328)
          for(let k=0;k<6;k++){
            box(white,x,3.825,z-.518+k*.208,.711,.044,.136,soft)
          }
          box(glows[0],x,3.62,z,2.928,2.956,1,flat,Math.PI/2)
          for(let k of [-1,1]){
            box(trim,x+k*.421,3.798,z,.064,.165,1.277)
            box(black,x+k*.634,3.851,z,.226,.075,1.287)
            box(k===1?red:gun,x+k*.637,3.804,z,.077,.027,.344)
          }
        } else {
          box(dark,x,3.796,z,.599,1.553,.483,cylinder,Math.PI/2)
          box(trim,x,3.796,z+.647,.628,.044,.524,cylinder,Math.PI/2)
          for(const k of [-1,1]){
            box(black,x+k*.435,3.819,z,.09,1.553,.09,cylinder,Math.PI/2)
            box(dark,x+k*.634,3.818,z,.133,1.553,.134,cylinder,Math.PI/2)
          }
          if(i%2===0) {
            box(black,x,3.753,z-.438,1.646,.345,.178)
            box(gun,x,3.587,z-.438,1.681,.05,.205)
          }
        }
      }
    }
  }
  for(let i=0;i<7;i++) {
    box(black,0,3.771,-8+i*2.8,.586,.486,2.799)
    box(gun,0,3.563,-8+i*2.8,.49,.12,2.764)
    box(black,0,3.503,-8+i*2.8,.255,.035,2.712)
    for(let j=0;j<7;j++) box(j===2?red:dark,0,3.472,-9.147+i*2.8+.381*j,.14,.029,.31)
  }
  for(const {m,geo,transforms} of batches.values()){
    const batch=new T.InstancedMesh(geo,m,transforms.length)
    transforms.forEach((t,i)=>batch.setMatrixAt(i,t))
    // (space first, with no depth: the hull beyond the glass draws over it)
    if(m===skyMat) batch.renderOrder=-10
    scene.add(batch)
  }
  // The entrance's leaves, each its own group, slid apart into the cabinets' pockets as the door opens.
  const entrance=leaves.map(own=>{
    const group=new T.Group()
    group.name='bridge-door-leaf'
    let x=0, n=0
    for(const {m,geo,transforms} of own.values()){
      const batch=new T.InstancedMesh(geo,m,transforms.length)
      transforms.forEach((t,i)=>{ batch.setMatrixAt(i,t); x+=t.elements[12]; n++ })
      group.add(batch)
    }
    scene.add(group)
    return {group,dir:Math.sign(x/n)||1,travel:ENTRANCE.travel}
  })
  // The repeater (an addition beside the room's own consoles, in its paints): a column, a hooded
  // pair of boards tilted to whoever stands at the head of the walk, a row of keys under them.
  const displays=createDisplays()
  const kit=createKit({scan:wear,floors:[0]})
  kit.frame(REPEATER.x,0,REPEATER.z,0,()=>{
    const w=REPEATER.width, k=kit.m
    kit.box(k.black,0,.02,0,w*.9,.04,.42,{shape:'soft'})
    kit.box(k.gun,0,.5,-.02,.16,.96,.14,{shape:'soft'})
    kit.box(k.dark,0,.98,0,w*.7,.1,.3,{shape:'soft'})
    kit.frame(0,1.12,.02,0,()=>{
      kit.box(k.gun,0,0,0,w,.44,.1,{shape:'soft'})
      kit.box(k.black,0,.01,.04,w-.06,.38,.05)
      kit.box(displays.materials[1],0,.085,.07,w-.12,.2,1,{shape:'flat'})
      kit.box(displays.materials[0],-w*.22,-.1,.07,w*.4,.15,1,{shape:'flat'})
      kit.box(displays.materials[2],w*.22,-.1,.07,w*.4,.15,1,{shape:'flat'})
      kit.box(k.gun,0,.24,.07,w+.04,.04,.2,{shape:'soft'})
    },-.5)
    kit.frame(0,.99,.17,0,()=>{
      kit.box(k.black,0,0,0,w*.8,.02,.12)
      for(let i=-4;i<=4;i++) kit.indicator(i*w*.085,.014,0,.035,.02)
    },1.1)
  })
  kit.build(scene)
  // The hero architecture (./bridgeArch.js): the wall lamps, the pits' stairs, the viewports'
  // struts, static and in the room's baked light with the rest of it.
  const arch=buildBridgeArch({scene,scan:wear,floors:[0,PLAN.pit.floor],fixtures:BRIDGE_FIXTURES,hero:hero.drawn})
  displays.prime(readout(shipNow()))
  // The ship's own bow, at its true size beyond the glass (./bow.js).
  const bow=await createBow(renderer)
  bow.root.traverse(o=>{ if(o.isMesh) o.renderOrder=-5 })
  scene.add(bow.root, bow.space)
  const spots=[
    {name:'Command walk',position:[0,1.63,5.48],target:[0,.79,-6.2]},
    {name:'Observation deck',position:[-.81,1.62,-5.61],target:[1.97,1.67,-11.62]},
    {name:'Crew pits',position:[.93,1.56,2.97],target:[3.23,-.22,-.04]},
    {name:'Aft stations',position:[-5.92,1.62,6.93],target:[-7.973,1.15,3.87]},
    // (an addition: at the glass, where the bow is in sight)
    {name:'At the glass',position:[0,1.7,-7.82],target:[0,-.35,-16]}
  ]
  camera.position.fromArray(spots[0].position)
  camera.lookAt(...spots[0].target)
  const bounds=[...PLAN.bounds]
  const crew=await createCrew(scene,BRIDGE_CREW,{camera})
  const unshadow=deckLight(scene,key,14)
  // (the room's shadow is drawn once: whoever walks casts none into it, and stands on the corners' shading)
  crew.figures.filter(f=>f.post.beat).forEach(f=>f.holder.traverse(o=>{ if(o.isMesh) o.castShadow=false }))
  outside(bow.root)
  // The hull is drawn once a frame, in the room's own pass: the deck's
  // mirror and the corners' occlusion leave it out (it is a kilometre off).
  // (and taken only in sight and when the eye has moved, or one draw in four standing: ./reflectorGuard.js)
  guardReflector(scene.children.find(o=>o.isReflector),{around(draw){ bow.root.visible=bow.space.visible=false; draw(); bow.root.visible=bow.space.visible=true }})
  let clock=0
  return {
    // (the room's own floor, less the repeater's foot: ./bridgePlan.js)
    scene,camera,bounds,spots,walkable:bridgeFloor,air:{...BRIDGE_AIR,hide:[bow.root,bow.space]},
    fixtures:arch.fixtures, lamps, bow, crew, displays, live:true,
    // the doorways it draws leaves for, by their join (./shipWalk.js): their leaves, slid by the tour
    // (./deckDoor.js), and their clear opening, the room beyond drawn through it (./doorView.js)
    doors:{'bridge-aft':{leaves:entrance,half:ENTRANCE.half,height:ENTRANCE.height}},
    // the ship's state, each frame: the lamps on its alarm, the consoles' boards
    update(dt){
      clock+=dt
      const state=readout(shipNow())
      const lamp=lampOf(state.ship.alarm,clock)
      lamps.set(lamp)
      arch.set(lamp)
      hero.set(lamp)
      displays.step(dt,state)
      crew.update(dt)
      lookOut(outsideNow())
    },
    dispose(){ unshadow(); crew.dispose(); bow.dispose(); lamps.dispose(); displays.dispose(); kit.dispose(); arch.dispose(); hero.dispose() }
  }
}
