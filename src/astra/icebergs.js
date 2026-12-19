import * as T from 'three'
import {terrainHeight} from './terrain.js'
import {surfaceLight} from './photometry.js'
import {elevated} from './elevate.js'
import {planesOf} from './depthplanes.js'

// Extents in metres. Form classes follow Canadian Ice Service MANICE
// https://ice-glaces.ec.gc.ca/content_contenu/ice_codes/manicebackup/CHAPTER2.pdf
// White surface firn, blue exposed fractures and melted marginal notches
// https://nsidc.org/learn/parts-cryosphere/glaciers/glacier-quick-facts
const {PI,abs,sin,cos,exp,min,max,hypot,floor}=Math,rad=PI/180,tau=PI*2
const V=T.Vector3
function stream(s){
 return ()=>{s=(s+0x9e3779b9)|0;let x=Math.imul(s^(s>>>16),0x21f0aaad)
 x=Math.imul(x^(x>>>15),0x735a2d97);return ((x^(x>>>15))>>>0)/4294967296}
}
const sat=t=>min(1,max(0,t))
const ease=t=>{t=sat(t);return t*t*(3-2*t)}
const direction=(a,b)=>new V(cos(b)*cos(a),sin(b),cos(b)*sin(a))
const site=direction(-48*rad,-58*rad),east=direction(42*rad,0),north=east.clone().cross(site)
const forms=16
// Each grid shares its rim exactly with the steep sides. Individual
// fracture paths continue through the cap and down the scalloped walls.
export function iceShape(index){
 const rng=stream(17731*index+119),kind=index%5
 const a=rng()*tau,b=rng()*tau,c=rng()*tau
 const N=index<10?40:18,layers=index<10?11:6
 const pos=[],idx=[],shade=[],path=[]
 const quad=(a,b,c,d)=>idx.push(a,b,c,c,d,a)
 const put=(x,y,z,v)=>{shade.push(v);pos.push(x,y,z);return shade.length-1}
 const peaks=[]
 for(let i=0;i<6;i++)peaks.push([(rng()-.5)*1.49,(rng()-.5)*1.22,.3+.69*rng(),.85+1.34*rng()])
 peaks.push([.22*sin(a),.13*cos(b),1,1.23])
 for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){
  const u=2*i/N-1,v=2*j/N-1
  const shape=kind===1||kind===3?.27:.105
  const x=u*(1-shape*v*v)+.08*sin(4*v+a)+.032*sin(13*v+b)+.016*cos(41*v+c)
  const z=v*(1-shape*u*u)+.09*sin(4*u+c)+.043*cos(11*u+b)+.018*sin(33*u+a)
  const ridge=sin(3.1*x+a+z*.84)+.59*sin(6*z-3.1*x+b)+.27*sin(15*x+9*z+c)
  const shear=x+.147*z+.026*sin(3*z+c)
  const slot=max(0,1-13*abs(shear-.28))+.74*max(0,1-17*abs(shear+.53))
  let peak=.24
  for(const [px,pz,h,s] of peaks)peak=max(peak,h-s*hypot(px-x,pz-z))
  const edge=ease((max(abs(u),abs(v))-.78)*4.5)
  const block=kind===0?.82+.068*ridge-.08*edge:
   kind===1?.19+.81*peak+.106*ridge:
   kind===2?.58+.39*u+.095*ridge+.16*peak:
   kind===3?.84-.43*(u*u+.75*v*v)+.077*ridge+.27*peak:
   .1+.67*ease(2.47*abs(shear))+.4*peak+.089*ridge
  const y=max(.05,block-.18*slot-.051*edge+.034*(rng()-.5))
  const k=put(x,y,z,.92-.47*slot+.043*ridge)
  if(i&&j)quad(k-N-2,k-1,k,k-N-1)
 }
 for(let i=0;i<N;i++)path.push(i)
 for(let i=0;i<N;i++)path.push(i*(N+1)+N)
 for(let i=0;i<N;i++)path.push((N+1)**2-1-i)
 for(let i=0;i<N;i++)path.push((N-i)*(N+1))
 const start=shade.length
 for(let j=0;j<=layers;j++)for(let i=0;i<path.length;i++){
  const p=path[i],x=pos[3*p],z=pos[3*p+2],h=pos[3*p+1]
  const t=j/layers,y=j===layers?-.86:h*(1-t)**1.64-.18*t
  const pocket=exp(-((y-.046)**2)/.0032)
  const chisel=.5+.5*sin(13*x+16*z+b+.58*sin(12*y+a))
  const width=1+t*(.055+.054*sin(x*14+b)+.028*cos(z*25+c))-.13*pocket*(.46+.54*chisel)*min(1,8*t)
  const k=put(x*width,y,z*width,shade[p]*(1-.21*chisel-.42*pocket))
  const next=(i+1)%path.length+start+j*path.length
  if(j)quad(k-path.length,next-path.length,next,k)
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.setAttribute('shade',new T.Float32BufferAttribute(shade,1))
 g.setIndex(idx);g.computeVertexNormals()
 return g
}
// A short train of calved fragments by the marked passage. Other cold
// seas use a latitude ring lattice, seeded per body and stable at ±180°.
function passage(list){
 const f=north.clone().multiplyScalar(cos(1.12)).addScaledVector(east,sin(1.12))
 const right=east.clone().multiplyScalar(cos(1.12)).addScaledVector(north,-sin(1.12))
 const R=6625840,add=(i,x,z,w,h,d,r,phase)=>{
  const n=site.clone().addScaledVector(right,x/R).addScaledVector(f,z/R).normalize()
  list.push({n,i,w,h,d,r,phase})
 }
 add(1,-31,141,41,48,31,-.85,2)
 add(2,70,218,54,36,34,-1.28,4)
 add(0,39,614,165,47,104,-1.03,1)
 add(4,-231,432,86,60,67,-1.96,5)
 add(3,34,69,10,6,7,1.73,6)
 add(8,-42,81,7,4.5,5,2.91,1)
 const rng=stream(7657)
 for(let j=0;j<70;j++){
  const x=(rng()-.5)*430,z=22+rng()*346
  const w=.8+5.1*rng()**3
  add(10+j%6,x,z,w,w*(.29+.54*rng()),w*.67,tau*rng(),tau*rng())
 }
}
export function iceField(o,up){
 const R=o.r*1000,list=[]
 if(o.k!==1||R<35000)return list
 const special=o.id==='u1:mw:0:2'
 if(special&&up.distanceTo(site)*R<2900)passage(list)
 const rows=Math.ceil(PI*R/239),step=PI/rows,y0=floor((Math.asin(up.y)+PI/2)/step),a=Math.atan2(up.z,up.x)
 for(let j=max(0,y0-9);j<=min(rows-1,y0+9);j++){
  const lat=step*(j+.5)-PI/2,count=max(1,Math.round(tau*R*cos(lat)/239)),da=tau/count
  const center=floor(a/da)
  for(let k=0;k<min(count,19);k++){
   const i=((center+k-9)%count+count)%count
   const rng=stream(Math.imul(j,1274126177)^Math.imul(i,131901)^Math.imul(o.seed*1024,733))
   const b=lat+(rng()-.5)*step*.68,x=(i+.22+.56*rng())*da
   const cold=ease((44.4*sin(b)**2-((o.temp||288)-273.15)-6)/9)
   if(rng()>.51*cold)continue
   const n=direction(x,b)
   if(special&&n.distanceTo(site)*R<780)continue
   const w=7+53*rng()**1.54
   const depth=-R*terrainHeight(n,1,o.seed,o.r,!!o.map,o.eq||o.temp,-100000,true)
   if(depth<w*2.1)continue
   const model=floor(10*rng()),phase=tau*rng()
   list.push({i:model,n,w,h:w*(model%5===0?.27:.48+.49*rng()),d:w*(.47+.36*rng()),phase,r:tau*rng()})
   for(let k=0;k<3;k++){
    const q=n.clone().addScaledVector(direction(x+PI*.5,0),(w+9+k*11)/R).normalize()
    const s=1.1+5*rng()**3
    list.push({i:10+floor(6*rng()),n:q,w:s,h:s*(.25+rng()*.37),d:s*.67,phase:tau*rng(),r:tau*rng()})
   }
  }
 }
 return list
}
export function iceMotion(phase,width,t){
 const swell=.078+.21*exp(-width*.061),k=t*(.7+.17*cos(phase))
 return [2.1*sin(t*.027+phase),swell*(sin(k+phase)+.33*cos(1.68*k-phase)),1.44*cos(t*.036+phase),swell*sin(k)*.3/max(width,3)]
}

const vertexShader=`
precision highp float;
in vec3 position,normal;
in mat4 instanceMatrix;
in float shade;
uniform mat3 toCamera;
uniform vec2 scale;
uniform float shift;${elevated('host-depth')?`
uniform vec2 planes;`:``}
out vec3 rel,ice,axis;
out float cavity;
void main(){
 mat3 basis=mat3(instanceMatrix);
 vec3 extent=vec3(length(basis[0]),length(basis[1]),length(basis[2]));
 ice=position*extent;
 cavity=shade;
 axis=normalize(basis*(normal/(extent*extent)));
 rel=(instanceMatrix*vec4(position,1.)).xyz;
 vec3 q=toCamera*rel;
 gl_Position=vec4(q.xy/scale+vec2(shift*q.z,0.),${elevated('host-depth')?`((planes.y+planes.x)*q.z-2.*planes.x*planes.y)/(planes.y-planes.x)`:`((5500.+.045)*q.z-495.)/(5500.-.045)`},q.z);
}`
const fragmentShader=`
precision highp float;
in vec3 rel,ice,axis;
in float cavity;
uniform vec3 sun,light;
uniform float exposure,sky,altitude;
out vec4 frag;
vec2 hash(vec2 u){
 vec3 p=fract(vec3(u.xyx)*vec3(.1031,.103,.0973));
 p+=dot(p,p.yzx+33.33);
 return fract((p.xx+p.yz)*p.zy);
}
float noiseIce(vec2 p){
 vec2 cell=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(cell).x,hash(cell+vec2(1.,0.)).x,f.x),mix(hash(cell+vec2(0.,1.)).x,hash(cell+1.).x,f.x),f.y)-.5;
}
void main(){
 vec3 p=ice;
 vec2 plane=vec2(p.x+.63*p.z,p.y+.25*p.z-.24*p.x);
 float swash=noiseIce(.17*plane);
 float cuts=noiseIce(plane*.79+swash)+.36*noiseIce(plane*2.1);
 float snowgrain=noiseIce(plane*6.3+.52*cuts);
 float fold=p.y+.15*p.x-.13*p.z+.86*swash+.16*cuts;
 float layers=sin(fold*3.4)+.44*sin(fold*8.7+.4*cuts);
 float line=.5+.5*sin(2.17*fold+.6*cuts);
 float crack=abs(noiseIce(vec2(.44*p.x+.3*p.z,.077*p.y)+.13*swash+.026*cuts));
 float split=1.-smoothstep(.001,.017+min(.013,fwidth(crack)),crack);
 split*=smoothstep(-.32,.3,swash-.39*cuts);
 vec3 v=-normalize(rel),n=normalize(axis);if(dot(n,v)<0.)n=-n;
 vec3 facet=normalize(cross(dFdx(rel),dFdy(rel)));
 if(dot(facet,v)<0.)facet=-facet;
 n=normalize(mix(n,facet,.31)+vec3(.108*cuts,.052*layers,.097*snowgrain));
 float mask=smoothstep(.25,.87,n.y+.41*swash+.36*cuts);
 float water=1.-smoothstep(.12,1.91,rel.y+altitude+.34*cuts);
 float firn=clamp(.32+.46*mask+.36*swash+.24*cuts+.09*layers+.18*line-.63*water-.72*split,0.,1.);
 vec3 albedo=mix(vec3(.034,.30,.46),vec3(.9,.96,1.),firn);
 float dim=max(.21,cavity+.12*snowgrain-.5*split);
 float nl=dot(n,sun);
 vec3 diffuse=vec3(.11,.179,.258)*sky*(.67+.33*n.y)+light*max(0.,nl)*.86;
 vec3 transmit=light*max(0.,-nl)*vec3(.039,.237,.31)*(.86-.53*firn);
 vec3 color=(albedo*diffuse+transmit)*dim;
 float spec=pow(max(0.,dot(n,normalize(sun+v))),mix(96.,26.,firn));
 color+=light*spec*(.24+.5*water)*max(0.,nl);
 color+=vec3(.067,.121,.138)*sky*pow(1.-clamp(dot(n,v),0.,1.),3.);
 color=mix(color,vec3(.34,.52,.70)*sky,1.-exp(-.00049*length(rel)));
 color=max(vec3(0.),color*exposure);
 color=color*(2.51*color+.03)/(color*(2.43*color+.59)+.14);
 frag=vec4(pow(clamp(color,0.,1.),vec3(.46)),1.);
}`
export function createIcebergs(){
 let scene,material,banks,cache=[],world,origin
 const cam=new T.Camera(),item=new T.Object3D(),axes=new T.Matrix3(),q=new V(),ex=new V(),ez=new V(),projected=new V()
 const uniform=value=>({value})
 const u={toCamera:uniform(new T.Matrix3()),scale:uniform(new T.Vector2()),shift:uniform(0),
  sun:uniform(new V()),light:uniform(new V()),sky:uniform(1),altitude:uniform(0),exposure:uniform(1),planes:uniform(new T.Vector2())}
 function init(){
  scene=new T.Scene()
  material=new T.RawShaderMaterial({vertexShader,fragmentShader,glslVersion:T.GLSL3,uniforms:u,side:T.DoubleSide})
  banks=Array.from({length:forms},(_,index)=>{
   const mesh=new T.InstancedMesh(iceShape(index),material,144)
   mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
   mesh.frustumCulled=false;scene.add(mesh);return mesh
  })
 }
 return (gl,v)=>{
  const o=v.obj,R=o.r*1000,alt=(v.eye.length()-1)*R-(v.tide||0)
  if(o.k!==1||alt>1420||alt< -3||!v.climate?.water||v.climate.biomeId==='freshwater')return
  const up=v.eye.clone().normalize()
  if(44.4*up.y*up.y-((o.temp||288)-273.15)<5.9)return
  if(o!==world||origin.distanceTo(up)*R>96){
   world=o;origin=up;cache=iceField(o,up)
  }
  if(!cache.length)return
  if(!scene)init()
  ex.set(-up.z,0,up.x)
  if(ex.lengthSq()<1e-20)ex.set(1,0,0)
  ex.normalize();ez.crossVectors(ex,up)
  axes.set(ex.x,ex.y,ex.z,up.x,up.y,up.z,ez.x,ez.y,ez.z)
  const toLocal=axes.multiply(v.local)
  u.toCamera.value.multiplyMatrices(toLocal,v.view).transpose()
  u.scale.value.copy(v.scale);u.shift.value=v.shift||0;u.altitude.value=alt
  u.planes.value.fromArray(planesOf(v,.045,5500))
  u.exposure.value=v.exposure??1
  const sun=u.sun.value.copy(v.light).applyMatrix3(toLocal).normalize()
  const day=ease((sun.y+.11)*4),flux=ease((sun.y+.03)*6)
  u.sky.value=.005+.995*day
  u.light.value.fromArray(surfaceLight(o)).multiplyScalar(flux*(1-.69*(v.climate.precipitation||0)))
  for(const m of banks)m.count=0
  const t=v.reduced?0:v.time||0
  for(const berg of cache){
   const {i,n,w,h,d,r,phase}=berg,m=banks[i]
   q.copy(n).sub(up).multiplyScalar(R)
   const range=hypot(q.length(),alt)
   const far=i>=10?min(1280,470+w*100):1740
   const scale=ease((far-range)/(far*.21))
   if(scale<.003||m.count>=m.instanceMatrix.count)continue
   const [dx,dy,dz,tilt]=iceMotion(phase,w,t)
   item.position.set(q.dot(ex)+dx,q.dot(up)-alt+dy,q.dot(ez)+dz)
   // Reject only whole blocks outside the viewport. A conservative sphere
   // includes the rolled tips, deep walls and overhanging edges.
   const p=projected.copy(item.position).applyMatrix3(u.toCamera.value)
   const pad=1.58*hypot(w,h,d)*scale
   if(p.z< -pad||abs(p.y)>p.z*v.scale.y+pad*(1+v.scale.y)||
     abs(p.x+u.shift.value*v.scale.x*p.z)>p.z*v.scale.x+pad*(1+1.3*v.scale.x))continue
   item.rotation.set(tilt,r,tilt*.67);item.scale.set(w*scale,h*scale,d*scale)
   item.updateMatrix();m.setMatrixAt(m.count++,item.matrix)
  }
  for(const m of banks){
   m.visible=m.count>0
   if(!m.visible)continue
   m.instanceMatrix.clearUpdateRanges()
   m.instanceMatrix.addUpdateRange(0,m.count*16)
   m.instanceMatrix.needsUpdate=true
  }
  gl.render(scene,cam)
 }
}
