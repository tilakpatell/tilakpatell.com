import * as T from 'three'
import {surfaceLight} from './photometry.js'
import {terrainHeight} from './terrain.js'
import {volcanoCenterline,volcanoPoint,vcRift,vcShore,vcDrain} from './volcano.js'
import {planesOf} from './depthplanes.js'

// A reduced Lagrangian model inspired by Lastic et al., 2022 and
// Pretorius et al., 2024. Sky and terrain share a body-fixed reference
// frame. The eruption clock compresses several minutes into 54 s.
const {sin,cos,exp,min,max,sqrt,PI}=Math, TAU=PI*2
const V=T.Vector3, U=value=>({value})
const sat=x=>min(1,max(0,x))
const fract=x=>x-Math.floor(x)
const smooth=(a,b,x)=>{x=sat((x-a)/(b-a));return x*x*(3-2*x)}
const graph=(x,w)=>exp(-x*x/(w*w))
function random(seed){
 let v=(seed|0)^0x4ae2cb11
 return ()=>{v=(Math.imul(v,1664525)+1013904223)>>>0;return v/4294967296}
}
const pulses=[0,3.12,6.46,10.84,14.53,19.63,23.91]
// End members, in volcano.js family order. Speed is in km/s at 1 g.
// Reference scales and morphology, not predictions for individual vents:
// https://pubs.usgs.gov/gip/volc/text.html
// https://volcanoes.usgs.gov/volcanic_ash/lightning.html
// https://volcanoes.usgs.gov/vsc/glossary/pyroclastic_flow.html
const styles=[
 {outlets:4,speed:.087,spread:.20,column:.26,steam:.63,ash:.24,burst:.24,curtain:1120}, // shield
 {outlets:1,speed:.066,spread:.56,column:.15,steam:.16,ash:.66,burst:.39,curtain:470},  // scoria
 {outlets:24,speed:.082,spread:.23,column:.17,steam:.68,ash:.16,burst:.21,curtain:1920},// fissure
 {outlets:9,speed:.112,spread:.37,column:1.39,steam:.22,ash:1.18,burst:.85,curtain:1184},// caldera
 {outlets:3,speed:.136,spread:.36,column:1,steam:.055,ash:.96,burst:1,curtain:990}     // stratocone
]
export function eruptionState(event){
 if(!event||event.kind!=='eruption'||!(event.age>=0))return null
 const age=event.age*54/(event.duration||54)
 if(!(age<54))return null
 const intensity=sat(event.strength??1)*smooth(0,.18,age)*smooth(54,39,age)
 let blast=0
 for(const onset of pulses)if(age>=onset)blast+=exp(-(age-onset)*1.15)
 return {age,intensity,blast:blast*intensity,jet:intensity*smooth(29,22,age)}
}
export function ejectedHeight(kmPerSec,gravity,time){
 return time*(kmPerSec-.0005*gravity*time)
}

// Local axes in kilometres, measured from the lava lake. Surface samples
// include planetary curvature, the terrain height field and vent rotation.
function geometry(o,e){
 const a=e.a??5*PI/6,b=e.b??0,angle=e.angle||0
 const up=new V(cos(a)*cos(b),sin(b),sin(a)*cos(b))
 const east=new V(-sin(a),0,cos(a))
 const north=new V(-sin(b)*cos(a),cos(b),-sin(b)*sin(a))
 const x=east.clone().multiplyScalar(cos(angle)).addScaledVector(north,-sin(angle))
 const z=east.clone().multiplyScalar(sin(angle)).addScaledVector(north,cos(angle))
 const axes=new T.Matrix3().set(x.x,up.x,z.x,x.y,up.y,z.y,x.z,up.z,z.z)
 const scale=(e.scale??1)*min(1,o.r*.0024)
 const origin=up.clone().multiplyScalar(o.r+(e.elevationKm??5.57*scale))
 const point=new V()
 function elevation(dx,dz){
  point.copy(origin).addScaledVector(x,dx).addScaledVector(z,dz).normalize()
  const h=terrainHeight(point,o.k,o.seed,o.r,!!o.map,o.eq||o.temp||0)
  return (1+h)*o.r*up.dot(point)-origin.dot(up)
 }
 function location(u,v){
  if(e.style==null)return [u*10*scale,v*10*scale]
  const h=volcanoPoint(o,e,u,v)
  point.set(cos(h.a)*cos(h.b),sin(h.b),sin(h.a)*cos(h.b)).multiplyScalar(origin.length())
  return [point.dot(x),point.dot(z)]
 }
 function contact(u,v){
   const h=volcanoPoint(o,e,u,v)
   point.set(cos(h.a)*cos(h.b),sin(h.b),sin(h.a)*cos(h.b))
   const radius=o.r*(1+terrainHeight(point,o.k,o.seed,o.r,!!o.map,o.eq||o.temp||0))
   point.multiplyScalar(radius).sub(origin)
   return {x:point.dot(x),y:point.dot(up),z:point.dot(z)}
 }
 return {axes,origin,scale,elevation,location,contact,source:e.id,variation:e.style??.941176}
}
// Sites of crustal overturn and spatter at the channel margins. Cache the
// sparse set of actual terrain samples in fixed vent coordinates. Crossing
// a cell only replaces sites outside the distance fade.
// https://www.usgs.gov/media/images/march-2-2022-kilauea-active-lava-lake-distal-margin
export function shorelineSites(model,contact){
 if(!contact||contact.site.id!==model.source)return []
 const {chart,site}=contact,metres=chart.z*1000
 const step=8,ix=Math.floor(chart.x*metres/step),iz=Math.floor(chart.y*metres/step)
 const prior=model.margin
 if(prior&&prior.ix===ix&&prior.iz===iz)return prior.cells
 const cells=[]
 for(let i=ix-16;i<=ix+16;i++)for(let j=iz-16;j<=iz+16;j++){
  const seed=Math.imul(i,75391)^Math.imul(j,1274126177)^Math.floor(chart.w*65535)
  const rand=random(seed)
  const u=(i+.12+.76*rand())*step/metres,w=(j+.12+.76*rand())*step/metres
  const depth=-metres*min(vcShore(u,w,chart.w),
    max(Math.abs(vcDrain(u,w,chart.w))-site.width,w,-w-site.run))
  if(depth<1.15||depth>min(6.6,site.width*metres*.74))continue
  cells.push({...model.contact(u,w),u,w,depth,seed:rand(),period:2.7+4.6*rand(),
   angle:TAU*rand(),force:.41+.59*rand()})
 }
 model.margin={ix,iz,cells}
 return cells
}
function streambed(site,seed){
 const rng=random(seed),s=site.scale,paths=[]
 for(let j=0;j<8;j++){
  // Collapse fans cross the cone rim. Each branch searches neighbouring
  // directions for a downhill channel while retaining inertia.
  let a=j*TAU/8+.22*(rng()-.5),x=0,z=0,y=0,heading=a
  const row=[]
  for(let i=0;i<78;i++){
   let dx=sin(heading),dz=-cos(heading)
   if(j===0&&i<31){
    const p=-(i+1)*.022
    const [cx,cz]=site.location(volcanoCenterline(p,site.variation),p)
    dx=(cx-x)/(.22*s);dz=(cz-z)/(.22*s)
   }
   if(i>15&&(j!==0||i>=31)){
    let best=Infinity,next=heading
    for(let k=-2;k<=2;k++){
     const turn=heading+.18*k
     const fall=site.elevation(x+.46*s*sin(turn),z-.46*s*cos(turn))
     const penalty=fall+s*(.022*k*k+.16*(turn-a)**2)
     if(penalty<best){best=penalty;next=turn}
    }
    heading=next;dx=sin(heading);dz=-cos(heading)
   }
   x+=.22*s*dx;z+=.22*s*dz
   const yn=site.elevation(x,z)
   if(i>24&&yn-y>.16*s)break
   y=yn
   row.push([x,y,z])
  }
  paths.push(row)
 }
 return paths
}
export function eruptionModel(o,e,passive=false){
 const site=geometry(o,e),s=site.scale,family=e.family??4,style=styles[family]
 const seed=(Math.floor(o.seed*512)^Math.imul(e.row||0,44717)^Math.imul(e.col||0,17609))>>>0
 const rng=random(seed),g=max(.01,o.g||9.81)
 const cloud=[],jets=[],drifts=[],outlets=[],spray=[],fumes=[]
 const wind=(rng()<.5?-1:1)*(.82+.5*rng())
 const entrainment=o.air?smooth(.0001,.063,o.pressure??.1):0
 const pressure=entrainment?max(0,o.pressure??.1):0
 const confinement=1/sqrt(1+.065*pressure)
 const unit=sqrt(g*s/9.81)*confinement
 // Place outlets in the local crater, not along a camera-facing billboard.
 // The caldera feeds a broken ring. A fissure feeds an elongated curtain.
 const lake=(e.lake??.15)*10*s
 for(let i=0;i<style.outlets;i++){
   const a=TAU*(i+.17*rng())/style.outlets
   const d=lake*(family===3?.47+.25*rng():i===0?0:.18+.35*rng())
   const u=family===2?.814*((i+.5)/style.outlets-.5):d*cos(a)/(10*s)
   const v=family===2?vcRift(u)+(rng()-.5)*.002:d*sin(a)/(10*s)
   const [x,z]=site.location(u,v)
   const y=site.elevation(x,z)
   const width=s*(passive?.014:min(.075,style.speed*.54))*(.58+.54*rng())
   outlets.push({x,y,z,width,phase:rng()*TAU,force:.56+.44*rng()})
 }
 // Small persistent fountaining and degassing use only a few dozen parcels.
 // Each particle cycles independently and can be evaluated at any seek time.
 const gasCount=entrainment>0?(passive?32:family===2?288:96):0
 for(let i=0;i<gasCount;i++){
   const vent=outlets[i%outlets.length]
   // Stagger the release sites along the rift so a continuous veil of
   // volcanic gas joins the separate fountains in a crosswind.
   const sheet=family===2&&!passive
   fumes.push({vent,phase:sheet?(vent.phase/TAU+Math.floor(i/outlets.length)/12):rng(),
    speed:sheet?.92+.12*vent.force:.79+.42*rng(),size:.61+.67*rng(),id:rng()*63})
 }
 const sprayCount=passive?112:style.curtain
 for(let i=0;i<sprayCount;i++){
   const vent=outlets[i%outlets.length],a=rng()*TAU
   const speed=(passive?.024:style.speed)*unit*vent.force
   const vy=speed*(.31+.81*rng()),radial=speed*style.spread*(.08+rng()**1.5)
   const life=2*vy*1000/g
   const radius=vent.width*(family===2?2.4:.44)
   spray.push({vent,phase:rng(),originX:vent.x+radius*(rng()-.5),
    originZ:vent.z+min(.017*s,radius)*(rng()-.5),y:vy,x:radial*cos(a),z:radial*sin(a),
    size:(.0021+.0067*rng()**2)*s*(passive?.21:1),life,id:rng()})
 }
 const explosive=!passive&&family>=3&&entrainment>0
 // Entrained eddies. Several bands release together and then roll
 // around the advancing head and spread out under the inversion.
 const interval=family<3?2:1
 for(let i=0;!passive&&i<300;i+=interval){
  const leading=i<43
  cloud.push({vent:outlets[Math.floor(rng()*outlets.length)],
   born:leading?i*.033:1.1+(i-43)*.094,angle:rng()*TAU,
   radius:.43+.68*rng(),speed:.71+.54*rng(),loft:(rng()-.5)*1.5,
   outward:.12+.88*sqrt(rng()),spin:.55+.8*rng(),id:rng()*63,leading})
 }
 // Branched filament paths in vent coordinates. Each fork subdivides
 // with a fixed seed so a paused discharge retains precisely its shape.
 const discharges=[]
 for(const [idx,flash] of (explosive?[9.64,16.15,23.08]:[]).entries()){
  const segments=[]
  function refine(a,b,order,r){
   if(order===0){segments.push({a,b,r});return}
   const d=a.distanceTo(b)
   const c=a.clone().lerp(b,.43+.17*rng()).addScaledVector(
     new V(rng()-.5,rng()-.5,rng()-.5),d*.44)
   refine(a,c,order-1,r);refine(c,b,order-1,r)
   if(order===3&&rng()<.7){
    const end=c.clone().addScaledVector(new V(rng()-.5,rng()-.78,rng()-.5),d*1.13)
    refine(c,end,2,r*.45)
   }
  }
  const a=new V(.66*wind*s,(5.9+1.1*rng())*s*style.column*confinement,-1.71*s)
  const sign=idx%2?1:-1
  const b=new V(sign*(3.3+1.6*rng())*s,.96*s,-3.16*s)
  b.y=site.elevation(b.x,b.z)-.07*s
  refine(a,b,6,1)
  const c=a.clone().addScaledVector(new V(-sign*.86,.38,-.36),4.5*s)
  refine(a,c,5,.64)
  discharges.push({flash,segments})
 }
 const paths=explosive?streambed(site,seed):[]
 for(const [index,path] of paths.entries()){
  const speed=.39+.66*rng()
  for(let j=0;j<54;j++){
   drifts.push({path,born:3.5+index*.21+j*.26+3*rng(),speed:3.1*speed*(.86+.28*rng()),
     w:.56+.89*rng(),x:rng()-.5,z:rng()-.5,y:rng(),id:rng()*53})
  }
 }
 // Velocity scales with sqrt(g L). Maximum height therefore tracks
 // the cone scale on worlds with different surface gravity.
 for(const [n,onset] of (passive?[]:pulses).entries()){
  const power=(1-.27*rng())*style.burst,number=family<3?7:n===0?20:15
  for(let j=0;j<number;j++){
   const vent=outlets[Math.floor(rng()*outlets.length)]
   const az=rng()*TAU
   const vertical=power*(.165+.216*rng())*unit
   const radial=(.018+.146*rng())*unit
   const start=onset+rng()*.75
   for(let k=0;k<23;k++){
    const a=az+(rng()-.5)*.22
    const v=radial*(.66+.62*rng()),vy=vertical*(.69+.42*rng())
    jets.push({vent,start:start+.65*rng(),x:v*cos(a),z:v*sin(a),y:vy,
      originX:vent.x+(rng()-.5)*vent.width,originZ:vent.z+(rng()-.5)*vent.width,
      size:(.004+.018*rng()**3)*s*sqrt(style.burst),
      life:(.73+.27*rng())*2*vy*1000/g,
      length:(.13+.53*rng())*sqrt(style.burst),id:rng()})
   }
  }
 }
 return {...site,style,family,passive,outlets,spray,fumes,paths,cloud,jets,drifts,discharges,
  wind,entrainment,confinement,gravity:g,clock:8.5*sqrt(s*9.81/g)}
}

function volume(){
 // The gradient and the optical-density realization are generated
 // together. Repeating the small 3D lattice with incommensurate octave
 // rotations is independent of viewport resolution, including 4K.
 const n=64,data=new Uint8Array(n*n*n*4),rng=random(99517)
 for(let i=0;i<data.length;i+=4)data[i]=rng()*256
 function val(x,y,z){return data[4*((x&63)+n*((y&63)+n*(z&63)))]}
 for(let i=0;i<data.length;i+=4){
   const x=(i>>2)&63,y=(i>>8)&63,z=i>>14
   data[i+1]=127.5+.5*(val(x+1,y,z)-val(x-1,y,z))
   data[i+2]=127.5+.5*(val(x,y+1,z)-val(x,y-1,z))
   data[i+3]=127.5+.5*(val(x,y,z+1)-val(x,y,z-1))
 }
 const t=new T.Data3DTexture(data,n,n,n)
 t.format=T.RGBAFormat;t.wrapS=t.wrapT=t.wrapR=T.RepeatWrapping
 t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true
 t.needsUpdate=true;return t
}
const projection=`
precision highp float;
uniform vec2 scale,clip;
uniform vec3 center;
uniform mat3 frame;
uniform float shift;
float depth(float z){return clamp(clip.y/(clip.y-clip.x)*(1.-clip.x/max(z,clip.x)),0.,1.);}
vec4 project(vec3 p){
 return vec4(p.xy/scale+vec2(p.z*shift,0.),(2.*depth(p.z)-1.)*p.z,p.z);
}`
const cloudVertex=projection+`
in vec3 position;
in vec4 axis;
in vec4 parcel;
in vec2 gas;
out vec2 st;
flat out vec4 billow;
flat out vec4 air;
flat out vec3 eye;
void main(){
 st=position.xy;
 eye=center+frame*axis.xyz;
 billow=parcel;
 air=vec4(gas,axis.w,axis.y);
 vec2 radius=axis.w*vec2(1.+.22*gas.x,1.-.34*gas.x);
 vec3 p=eye+vec3(st*radius,0.);
 gl_Position=project(p);
}`
const cloudFragment=projection+`
precision highp sampler3D;
uniform sampler3D noise;
uniform vec3 sun,star;
uniform float day,age,inverse,exposure,lightning,airDensity;
in vec2 st;
flat in vec4 billow;
flat in vec4 air;
flat in vec3 eye;
out vec4 result;
vec4 field(vec3 x){
 // The density and surface gradient travel with the turbulent parcel.
 vec4 a=texture(noise,x/64.);
 vec4 b=texture(noise,x.zxy*(2.39/64.)+.375);
 vec4 c=texture(noise,x.yzx*(5.17/64.)+.133);
 vec4 d=texture(noise,x*(11.31/64.)+.217);
 vec4 e=texture(noise,x.zxy*(28.71/64.)+.61);
 float den=dot(vec4(a.r,b.r,c.r,d.r),vec4(.46,.275,.135,.085))+.045*e.r;
 vec3 grad=.54*a.gba+.46*b.bag+.43*c.agb+.34*d.gba+.17*e.bag;
 return vec4(den,grad-.97);
}
void main(){
 float r2=dot(st,st);
 if(r2>1.)discard;
 float seed=billow.y;
 vec3 shell=vec3(st,-sqrt(max(.0,1.-r2)));
 vec3 p=(shell*frame)*2.53+vec3(seed,.83*seed-.21*age,.5*seed);
 vec4 f=field(p);
 float noiseEdge=f.r-.5;
 float edge=.74-r2+(1.81+.46*air.x)*noiseEdge;
 edge+=.16*air.x*sin(st.x*7.+seed+f.g*3.);
 float mask=smoothstep(.0,.29,edge)*(1.-smoothstep(.79,1.,r2));
 if(mask<.003)discard;
 float distance=max(clip.x,eye.z-air.z*sqrt(max(.0,edge))*.82);
 gl_FragDepth=depth(distance);
 float heat=billow.z;
 float thick=billow.x*(1.31+1.29*noiseEdge);
 vec3 normal=normalize(shell-frame*f.gba*1.59);
 float le=dot(normal,sun);
 // Observer-to-parcel and parcel-to-source align in forward scattering.
 float back=pow(max(0.,dot(normalize(eye),sun)),6.);
 float lobe=.29+.71*smoothstep(-.52,.98,le);
 float vapor=air.y;
 float glow=clamp((.56+.89*f.r)*heat,0.,1.);
 float cavities=smoothstep(-.11,.26,f.r-.28);
 vec3 toSun=sun*frame;
 float inner=texture(noise,(p+toSun*.93)/64.).r;
 float path=max(0.,-dot(sun,shell));
 float trans=exp(-thick*(.29+1.55*path)*(.47+inner));
 float relief=clamp(.55+1.91*noiseEdge+.83*(f.r-inner),.05,1.2);
 float light=day*lobe*billow.w*(.32+1.06*relief)*(.56+.64*cavities)*(.36+.75*trans);
 vec3 smoke=mix(vec3(.034,.031,.029),vec3(.187,.193,.199),vapor);
 float sky=.5+.5*dot(normal,frame[1]);
 vec3 lin=smoke*(.008+(.10+.23*sky)*day+light*3.2*star);
 lin+=day*star*back*billow.w*(.12+.34*vapor)*trans*smoothstep(.3,.89,r2);
 // Lift the underside of the cloud in the colour of the incandescent lake.
 glow*=1.23-.64*sky;
 lin+=vec3(1.17,.146,.013)*glow*glow*(.39+1.21*cavities);
 lin+=vec3(.37,.049,.007)*glow;
 lin+=vec3(.7,.33,.067)*pow(glow,5.);
 lin+=vec3(.38,.44,.71)*lightning*(.29+cavities)*smoothstep(2.,8.,air.w*inverse);
 float depthFog=1.-exp(-distance*.004*airDensity);
 lin=mix(lin,(.7*day+.009)*vec3(.162,.125,.116),depthFog*.56);
 vec3 col=lin*exposure;
 col=col*(2.51*col+.03)/(col*(2.43*col+.59)+.14);
 float alpha=(1.-exp(-thick*1.62*sqrt(max(.0,edge))))*mask*smoothstep(clip.x,clip.x*3.,distance);
 result=vec4(pow(clamp(col,0.,1.),vec3(.46)),alpha);
}`
const fireVertex=projection+`
in vec3 position;
in vec4 first;
in vec4 last;
in vec2 melt;
out vec2 st;
flat out vec4 ember;
uniform float px;
void main(){
 vec3 a=center+frame*first.xyz,b=center+frame*last.xyz;
 vec2 delta=a.xy*b.z-b.xy*a.z;
 vec2 tangent=normalize(delta+vec2(.00000001));
 vec2 side=vec2(tangent.y,-tangent.x);
 float size=max(first.w,px*abs(a.z)*.88);
 vec3 p=mix(b,a,.5+.5*position.y);
 p.xy+=(tangent*position.y+side*position.x)*size;
 gl_Position=project(p);
 st=position.xy;
 ember=vec4(last.w,min(1.,first.w/size),melt);
}`
const fireFragment=`
precision highp float;
in vec2 st;
flat in vec4 ember;
uniform float exposure,day,airDensity;
uniform vec3 sun,star;
out vec4 result;
void main(){
 float t=st.y*.5+.5;
 float dist=dot(st,st);
 if(dist>1.)discard;
 bool bolt=ember.x< -1.5;
 bool flare=ember.x<0.&&!bolt;
 vec3 hot;
 float b;
 if(flare){
   float strength=max(0.,(exp(-dist*5.43)-.0044)*abs(ember.x));
   result=vec4(vec3(1.,.252,.047)*strength*min(1.5,exposure)*(.59+.41*airDensity),0.);
   return;
 }
 if(bolt){
   float radius=abs(st.x);
   float intensity=-2.-ember.x;
   hot=vec3(.65,.74,1.)+vec3(.35,.24,.0)*exp(-65.*radius*radius);
   b=(.21*exp(-5.2*radius*radius)+exp(-71.*radius*radius))*intensity;
   result=vec4(hot*clamp(b*ember.y,0.,1.),0.);
   return;
 }
 // Broken molten clots cool in flight. The crust is opaque while the
 // incandescent skin and its small halo contribute additive radiance.
 vec2 q=vec2(st.x*2.8,(st.y-.33)*1.94);
 float size2=dot(q,q);
 float phase=ember.w*97.+ember.z*3.;
 float rind=.16*sin(q.y*6.+phase)*sin(q.x*7.-phase)
           +.15*cos(11.*q.x+phase+5.*q.y)+.068*sin(q.y*17.-q.x*6.+phase);
 float head=1.-smoothstep(.55,1.,size2+rind);
 float tail=smoothstep(0.,.38,1.-dist)*exp(-st.x*st.x*36.)*pow(t,1.21);
 float temp=clamp(ember.z+.59*rind-.145*(1.-t),0.,1.);
 float melt=smoothstep(.21,.87,temp);
 hot=mix(vec3(.61,.044,.006),vec3(1.,.29,.016),melt);
 hot=mix(hot,vec3(1.,.82,.35),smoothstep(.67,1.,temp));
 float edge=exp(-dist*4.34)*.31;
 vec3 normal=normalize(vec3(q,-sqrt(max(.0,1.-size2))));
 vec3 rock=.019+day*star*(.049+.16*max(0.,dot(sun,normal)));
 float gain=clamp(ember.x*ember.y*min(1.48,sqrt(exposure)),0.,1.);
 float opacity=head*gain;
 vec3 glow=hot*gain*(.62*tail+.63*edge)*temp;
 result=vec4(mix(rock,hot,.13+.87*melt)*opacity+glow,opacity);
}`
function instances(scene,n,layout,material){
 const base=new T.PlaneGeometry(2,2),geo=new T.InstancedBufferGeometry()
 geo.index=base.index;geo.setAttribute('position',base.attributes.position)
 for(const [name,size] of Object.entries(layout)){
   const attr=new T.InstancedBufferAttribute(new Float32Array(n*size),size)
   attr.setUsage(T.DynamicDrawUsage);geo.setAttribute(name,attr)
 }
 const mesh=new T.Mesh(geo,material);mesh.frustumCulled=false
 scene.add(mesh)
 return geo
}
function upload(geometry,count){
 geometry.instanceCount=count
 if(!count)return
 for(const attr of Object.values(geometry.attributes)){
  if(!attr.isInstancedBufferAttribute)continue
  attr.clearUpdateRanges()
  attr.addUpdateRange(0,count*attr.itemSize)
  attr.needsUpdate=true
 }
}
// Bound overdraw when looking into a dense ash column. Estimate foreground
// optical depth on a small tile grid. Only darken a parcel if even its
// clearest visible tile is obscured. Thin plumes skip this entirely.
const columns=24,rows=14
function cullSmoke(sorted,coverage){
 coverage.fill(0)
 const limit=5.7
 for(let i=sorted.length-1;i>=0;i--){
   const p=sorted[i]
   const x0=max(0,Math.floor(p.cx-p.rx)),x1=min(columns-1,Math.floor(p.cx+p.rx))
   const y0=max(0,Math.floor(p.cy-p.ry)),y1=min(rows-1,Math.floor(p.cy+p.ry))
   let clearest=limit
   for(let y=y0;y<=y1;y++){
     const sy=(y+.5-p.cy)/p.ry,v=.73-sy*sy
     for(let x=x0;x<=x1;x++){
       const j=y*columns+x
       clearest=min(clearest,coverage[j])
       const sx=(x+.5-p.cx)/p.rx,h=v-sx*sx
       if(h>0&&p.ry>1)coverage[j]+=p.density*min(1,h*2.2)*1.6
     }
   }
   p.density*=smooth(limit,3.7,clearest)
 }
}
function create(){
 const scene=new T.Scene(),camera=new T.Camera()
 const uniforms={frame:U(new T.Matrix3()),center:U(new V()),scale:U(new T.Vector2()),shift:U(0),
  clip:U(new T.Vector2()),day:U(1),sun:U(new V()),star:U(new V()),age:U(0),inverse:U(1),
  px:U(0),exposure:U(1),lightning:U(0),airDensity:U(0),noise:U(volume())}
 const options={glslVersion:T.GLSL3,uniforms,depthTest:true,depthWrite:false,transparent:true}
 const ash=instances(scene,2000,{axis:4,parcel:4,gas:2},new T.RawShaderMaterial({
  ...options,vertexShader:cloudVertex,fragmentShader:cloudFragment}))
 const fire=instances(scene,4300,{first:4,last:4,melt:2},new T.RawShaderMaterial({
  ...options,vertexShader:fireVertex,fragmentShader:fireFragment,premultipliedAlpha:true}))
 scene.children[1].renderOrder=1
 const list=Array.from({length:2000},()=>({}))
 const coverage=new Float32Array(columns*rows)
 function draw(gl,v,site,state){
  const {age:t,blast,jet,intensity}=state,{scale:s,wind,passive,style,family}=site
  const u=uniforms,o=v.obj
  const inv=u.frame.value.multiplyMatrices(v.local,v.view).transpose()
  const center=u.center.value.copy(site.origin).addScaledVector(v.eye,-o.r).applyMatrix3(inv)
  const sun=u.sun.value.copy(v.light).applyMatrix3(v.view.clone().transpose()).normalize()
  const frame=inv.multiply(site.axes)
  const day=smooth(-.09,.26,sun.dot(new V().setFromMatrix3Column(frame,1)))
  const at=frame.elements
  const dist=center.length(),quality=v.quality??1
  if(dist>780*s||(!v.lavaContact&&center.z<-(passive?5:32)*s))return
  const reduced=v.reduced,air=site.entrainment
  u.airDensity.value=air
  const detail=quality>.4&&dist<160*s
  const pixel=2*v.scale.y/max(1,gl.domElement.height)
  u.px.value=pixel
  u.star.value.fromArray(surfaceLight(o))
  u.scale.value.copy(v.scale);u.shift.value=v.shift||0;u.age.value=t;u.inverse.value=1/s
  u.day.value=day;u.exposure.value=v.exposure||1
  const clip=u.clip.value
  // (a host's planes, m, in km as the rest; none, its own)
  const host=planesOf(v,0,0)
  if(host[0])clip.set(host[0]/1000,host[1]/1000);else clip.set(v.clearance*o.r>.45?.002:.000065,125)
  u.lightning.value=reduced||!site.discharges.length?0:air*.16*(graph(t-9.64,.092)+graph(t-16.15,.103)+graph(t-23.08,.089))
  const column=s*style.column*site.confinement
  const fountain=passive?intensity:intensity*smooth(family===0||family===2?47:34,25,t)
  const strength=family===1?.14+.86*sat(blast*2):1
  const contact=v.lavaContact
  const margins=contact&&!reduced?shorelineSites(site,contact):[]
  let count=0,area=0
  function puff(x,y,z,r,density,seed,heat,occlusion,steam,ground=0){
   const depth=center.z+x*at[2]+y*at[5]+z*at[8]
   if(count>=list.length||density<.012||depth<clip.x||r<depth*pixel*.79)return
   const sx=center.x+x*at[0]+y*at[3]+z*at[6]
   const sy=center.y+x*at[1]+y*at[4]+z*at[7]
   if(Math.abs(sx+depth*v.scale.x*u.shift.value)>depth*v.scale.x+1.23*r||
      Math.abs(sy)>depth*v.scale.y+r)return
   // Ease out oversized parcels as the camera enters a cloud.
   density*=smooth(.39,1.47,depth/r)
   if(density<.012)return
   const k=list[count++]
   k.x=x;k.y=y;k.z=z;k.r=r;k.density=density;k.seed=seed
   k.heat=heat;k.light=occlusion;k.steam=steam;k.depth=depth;k.ground=ground
   k.cx=(1+sx/(v.scale.x*depth)+u.shift.value)*.5*columns
   k.cy=(1+sy/(v.scale.y*depth))*.5*rows
   k.rx=.5*columns*r*(1+.22*ground)/(depth*v.scale.x)
   k.ry=.5*rows*r*(1-.34*ground)/(depth*v.scale.y)
   area+=min(1,2*k.rx/columns)*min(1,2*k.ry/rows)
  }
  for(const c of site.fumes){
   const vent=c.vent
   const sheet=family===2&&!passive
   const f=fract(c.phase+t*c.speed*(passive?.098:.249))
   const h=f*(passive?.48:sheet?1.31:.71+style.column*.31)*s
   const bend=wind*h*f*(passive?.91:.58)
   const r=(vent.width*(sheet?3.2:2.2)+h*(sheet?.46:.31))*c.size
   const x=vent.x+bend+sin(c.id+f*6.)*r*.45,z=vent.z-.28*bend+cos(c.id+f*4.)*r*.39
   const gas=air*fountain*smooth(0,.08,f)*smooth(1,.44,f)
   const heat=exp(-f*3.92)*(passive?.27:.87+.23*strength)
   puff(x,vent.y+h,z,r,gas*(passive?.16:sheet?.18:.29),c.id,heat,.87,passive?.89:style.steam)
  }
  for(const a of margins){
   const dx=(a.u-contact.chart.x)*contact.chart.z,dz=(a.w-contact.chart.y)*contact.chart.z
   const range=Math.hypot(dx,dz,v.clearance*o.r)
   const age=fract(t/a.period+a.seed)*a.period
   const weight=smooth(.123,.064,range)*smooth(.003,.009,range)*intensity
   a.weight=weight;a.age=age
   if(air<=0||weight<.02||age>2.25)continue
   const lift=.00031+age*(.00078+.00042*a.force)
   const steam=weight*air*smooth(.0,.22,age)*smooth(2.25,.51,age)
   puff(a.x+wind*lift*age*.33,a.y+lift,a.z-.25*wind*lift,.00063+age*.00081,
    steam*.27,72+a.seed,.34*exp(-2.1*age),.86,.72)
  }
  for(let j=0;j<site.cloud.length;j+=detail?1:2){
   const c=site.cloud[j],age=t-c.born
   if(age<=0||age>35)continue
   if(air<1){
    // Across a near vacuum, ejecta follow ballistic paths. Without
    // entrainment there is no rising convective ash umbrella.
    const time=age*site.clock
    const speed=sqrt(s*site.gravity/9.81)*style.burst
    const y=ejectedHeight(speed*(.41+.09*c.loft),site.gravity,time)
    const rad=.134*speed*c.outward*time
    const r=(.29+.056*age)*s*c.radius*style.burst
    if(y>0)puff(c.vent.x+rad*cos(c.angle),c.vent.y+y,c.vent.z+rad*sin(c.angle),r,
      (1-air)*intensity*smooth(0,.43,age)*smooth(13,6,age)*.37,c.id,.23*exp(-age),.92,.41)
    if(air===0)continue
   }
   const rise=1-exp(-age*c.speed*.238)
   const head=smooth(.58,1,rise),spread=1-exp(-age*.063)
   const high=rise*(7.75+c.loft*1.89)+(c.leading?1.68*graph(age-7,6):0)
   const cap=(1.12+6.72*spread)*head
   const rad=(.28+1.15*rise+cap*.8)*c.outward
   const angle=c.angle+.49*sin(age*.61*c.spin)+.34*rise
   const bend=wind*rise*(.032*age+.0098*age*age)*(.81+.22*c.speed)
   const x=cos(angle)*rad+bend+.34*sin(1.03*age),z=sin(angle)*rad-.19*bend
   const y=high+.16*sin(angle*1.8+age*.78)-.091*max(0,age-19)
   const r=c.radius*(.61+1.36*rise+.45*head+.44*spread)*(family===2?1.61:1)
   const dissolve=family===2?smooth(11,3,age):smooth(35,14,age)
   const density=air*intensity*style.ash*smooth(0,.53,age)*dissolve*(detail?1.02:1.25)
   const thermal=(.078+.16*jet+blast*.47)*exp(-age*.79)+.18*exp(-age*.35)
   const open=.39+.58*c.outward+.24*head
   puff(x*column+c.vent.x,y*column+c.vent.y,z*column+c.vent.z,r*column,density,c.id,
     thermal,open,sat(style.steam+(y-6.2>0?(y-6.2)*.11:0)))
  }
  for(let j=0;air>0&&j<site.drifts.length;j+=detail?1:3){
   const c=site.drifts[j],age=t-c.born
   if(age<=0)continue
   const index=age*c.speed
   const path=c.path
   if(index>=path.length-1)continue
   const low=Math.floor(index),p=path[low],q=path[low+1],f=index-low
   const r=(.4+.044*min(17,age))*c.w*s
   const x=p[0]+(q[0]-p[0])*f+c.x*r*1.78
   const y=p[1]+(q[1]-p[1])*f+(.08+.41*c.y)*r
   const z=p[2]+(q[2]-p[2])*f+c.z*r*1.78
   const opacity=smooth(0,4,index)*smooth(path.length-1,path.length*.74,index)
   const density=opacity*intensity*air
   const hot=.33*exp(-age*.21)
   puff(x,y,z,r,density*1.52,c.id,hot,.53+.47*c.y,.095,1)
   if(detail){
    // Filaments peel off and loft as the denser current rolls over the ground.
    for(let n=0;n<2;n++){
     const angle=.46*age+c.id*4.6+n*3.09
     const width=.33+.13*sin(c.id*431.+n)
     puff(x+.74*r*cos(angle),y+r*(.22+.38*sin(angle*1.77)),z+r*.71*sin(angle),
      r*width,density*.98,c.id+n*17.3,hot*.5,.73,.13,.23)
    }
   }
  }
  // Integrate attenuation along each parcel's direction to the star.
  // Thin the occluder set to bound CPU work at high particle densities.
  const toLight=sun.clone().applyMatrix3(frame.clone().transpose())
  // Select occluders by persistent parcel IDs so a fading plume does
  // not change the shadow sample set of a neighbouring plume.
  const stride=detail?11:19,shadows=[]
  for(let i=0;i<count;i++)if(Math.floor(list[i].seed*1237)%stride===0)shadows.push(list[i])
  for(let i=0;i<count;i++){
   const p=list[i]
   let optical=0
   for(let j=0;j<shadows.length;j++){
    const q=shadows[j]
    if(q===p)continue
    const dx=q.x-p.x,dy=q.y-p.y,dz=q.z-p.z
    const along=dx*toLight.x+dy*toLight.y+dz*toLight.z
    if(along<=0||along>12*s)continue
    const radial=dx*dx+dy*dy+dz*dz-along*along
    const radius=q.r+p.r*.42
    const opacity=1-radial/(radius*radius)
    if(opacity>0)optical+=opacity*opacity*q.density*.54
    if(optical>2)break
   }
   p.light*=.23+.77*exp(-optical)
  }
  // Far-to-near alpha composition. Seed breaks ties along a camera axis.
  const sorted=list.slice(0,count).sort((a,b)=>b.depth-a.depth||a.seed-b.seed)
  if(!passive&&area>10)cullSmoke(sorted,coverage)
  const attr=ash.attributes
  count=0
  for(const e of sorted){
   if(e.density<.01)continue
   const i=count++
   attr.axis.setXYZW(i,e.x,e.y,e.z,e.r)
   attr.parcel.setXYZW(i,e.density,e.seed,e.heat,e.light)
   attr.gas.setXY(i,e.ground,e.steam)
  }
  upload(ash,count)
  const {first,last,melt}=fire.attributes
  let n=0
  function ember(x,y,z,w,u,v,q,brightness,temp=1,id=0){
   const depth=center.z+x*at[2]+y*at[5]+z*at[8]
   if(n>=first.count||depth<clip.x||Math.abs(brightness)<.012||w<depth*pixel*.045)return
   const fade=smooth(.16,1.15,depth/w)
   if(!fade)return
   first.setXYZW(n,x,y,z,w);last.setXYZW(n,u,v,q,brightness*fade)
   melt.setXY(n,temp,id);n++
  }
  // A cluster starts with a low bubble burst. Fragments cool along
  // ballistic arcs. Do not multiply these metre-scale flights by the
  // accelerated clock for the kilometre-scale eruption plume.
  for(const a of margins){
   if(a.weight<.012||a.age>2.25)continue
   const g=site.gravity,burst=a.force*(passive?1:1.19+.38*jet+.37*blast)
   const glow=graph(a.age-.2,.24)*a.weight*burst
   if(glow>.01)ember(a.x,a.y+.00024,a.z,.00165,a.x,a.y+.00026,a.z,-.32*glow)
   for(let i=0;i<9;i++){
    const age=a.age-i*.028
    if(age<0)break
    const speed=.001*sqrt(g/9.81)*burst
    const up=speed*(4.1+2.1*cos(4.32*i+a.angle))
    const f=age*g/(2000*up)
    if(f>=1)continue
    const phi=a.angle+2.39996323*i,lateral=speed*(1.36+.79*sin(phi*3.))
    const vx=lateral*cos(phi),vz=lateral*sin(phi)
    const prev=max(0,age-.028)
    const r=.000055+.000117*fract(i*.317+a.seed)
    const y=a.y+.00005
    ember(a.x+vx*age,y+ejectedHeight(up,g,age),a.z+vz*age,r,
     a.x+vx*prev,y+ejectedHeight(up,g,prev),a.z+vz*prev,
     a.weight*smooth(1,.75,f)*.97,1.-.58*f,a.seed+i*.103)
   }
  }
  if(!passive&&family>=3){
   const flare=(.16*jet+blast*.39)*(reduced?.45:1)
   ember(0,.62*s,0,2.94*s,0,.62*s,.00001,-flare)
  }
  const clock=passive?t:t*site.clock
  for(const a of site.outlets){
   const pulse=.81+.19*sin(a.phase+t*3.41)
   const glow=(passive?.094:family===2?.13:.29)*pulse*strength*fountain
   const y=a.y+a.width*1.91
   ember(a.x,y,a.z,11*a.width,a.x,y,a.z,-glow)
  }
  const strideFire=passive||detail?1:2
  for(let j=0;fountain>.001&&j<site.spray.length;j+=strideFire){
   const a=site.spray[j],vent=a.vent
   const f=fract(clock/a.life+a.phase)
   const life=f*a.life
   if(!passive&&clock<life)continue
   const prev=max(0,life-min(a.life*.076,passive?.096:.21*site.clock))
   const y=vent.y+ejectedHeight(a.y,site.gravity,life)
   const h=vent.y+ejectedHeight(a.y,site.gravity,prev)
   const pulse=.81+.19*sin(vent.phase+t*3.41)
   const luminance=fountain*strength*pulse*smooth(1,.86,f)*(.69+.48*a.id)
   ember(a.originX+a.x*life,y,a.originZ+a.z*life,a.size*1.8,
    a.originX+a.x*prev,h,a.originZ+a.z*prev,luminance,1.06-f*(.72+.32*a.id),a.id)
  }
  for(let j=0;j<site.jets.length;j+=detail?1:3){
   const a=site.jets[j],life=(t-a.start)*site.clock
   if(life<=0||life>a.life)continue
   const start=max(0,life-a.length)
   const y=a.vent.y+ejectedHeight(a.y,site.gravity,life)
   const h=a.vent.y+ejectedHeight(a.y,site.gravity,start)
   const x=a.originX+a.x*life,z=a.originZ+a.z*life
   const trail=sat(1-life/a.life)
   const az=Math.abs(x-a.vent.x)+Math.abs(z-a.vent.z)
   const cloudOpacity=1-.73*air*style.ash*exp(-az/max(.1,column+.28*y))
   const bright=intensity*(.81+.44*a.id)*smooth(0,.16,trail)*(1.4-.84*(1-trail))*cloudOpacity
   ember(x,y,z,a.size*1.82,a.originX+a.x*start,h,a.originZ+a.z*start,bright,trail,a.id)
  }
  if(!reduced)for(const discharge of site.discharges){
   const dt=t-discharge.flash
   const power=graph(dt,.095)*intensity*air
   if(power<.025)continue
   for(const {a,b,r} of discharge.segments){
    ember(a.x,a.y,a.z,s*.076*r,b.x,b.y,b.z,-2-power*r)
   }
  }
  upload(fire,n)
  if(count||n)gl.render(scene,camera)
 }
 return {draw}
}
const passes=new WeakMap()
export function drawEruption(gl,v){
 const active=eruptionState(v.event),o=v.obj,e=active?v.event:v.ambientVent
 if(!e||o.k!==2||(o.eq||o.temp||0)<=1100)return
 const state=active??{age:(v.time||0)*(v.reduced?.34:1),intensity:smooth(60,30,e.distanceKm||0),jet:0,blast:0}
 if(!state.intensity)return
 const a=e.a??5*PI/6,b=e.b??0
 const dot=v.eye.x*cos(a)*cos(b)+v.eye.y*sin(b)+v.eye.z*sin(a)*cos(b)
 if(dot<.983||v.clearance*o.r>(active?820:40))return
 let pass=passes.get(gl)
 if(!pass){pass=create();passes.set(gl,pass)}
 const key=[o.id,o.seed,o.r,o.g,o.pressure,o.air,a,b,e.scale,e.angle,e.family,!active].join(':')
 if(pass.key!==key){pass.site=eruptionModel(o,e,!active);pass.key=key}
 pass.draw(gl,v,pass.site,state)
}
