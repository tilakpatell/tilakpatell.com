import * as T from 'three'
import {terrainPatch} from './terrain.js'
import {surfaceLight} from './photometry.js'
import {planesOf} from './depthplanes.js'

const {sin,cos,max,min,abs,sqrt,floor,exp}=Math,V=T.Vector3
const clamp=(x,a,b)=>max(a,min(b,x))
const fade=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)}
const mix=(a,b,t)=>a+(b-a)*t
const start=-137,end=65,rows=end-start+1,cols=73,mid=(cols-1)/2
const lateral=i=>(i-mid)/24
const idx=(j,i)=>j*cols+i
function sample(a,x){
 x=clamp(x,0,a.length-1.001)
 const i=floor(x)
 return mix(a[i],a[i+1],x-i)
}

// A fixed channel in planet coordinates. Flow is routed over the sampled
// slope with lateral inertia, then integrated in metres along the track.
// This is a reduced friction + velocity-squared drag model, not a hazard solver.
export function traceSlide(ground,g){
 const center=[],width=[],bed=[],arrival=[]
 let x=0,dx=0,v2=.16,t=0
 for(let j=0;j<rows;j++){
  const z=j+start,grade=(ground(x+5,z)-ground(x-5,z))*.1
  dx=clamp(.82*dx-.29*grade-.005*x,-.32,.32)
  x+=dx
  center.push(x)
  bed.push((2*ground(x,z)+ground(x-3,z)+ground(x+3,z))*.25)
  width.push((9.1+1.3*sin(.14*z)+.73*cos(.33*z)+.022*j)*(.36+.64*fade(0,28,j)))
 }
 // Integrate kinetic energy over each metre. Averaging the slope over 8 m
 // prevents individual clasts from giving the entire front a speed boost.
 for(let j=0;j<rows;j++){
  arrival.push(t)
  const lo=max(0,j-4),hi=min(rows-1,j+4),s=(bed[lo]-bed[hi])/(hi-lo)
  const next=max(.25,v2+2*(g*(s-.145)-.056*v2)/(1+s*s))
  t+=2/(sqrt(v2)+sqrt(next))
  v2=next
 }
 function front(age){
  if(age<0)return age
  if(age>=t)return rows+(age-t)*sqrt(v2)
  let l=0,h=rows-1
  while(h-l>1){const m=(l+h)>>1;if(arrival[m]>age)h=m;else l=m}
  return l+(age-arrival[l])/(arrival[h]-arrival[l])
 }
 return {center,width,bed,arrival,front}
}

function slurry(){
 const material=new T.MeshStandardMaterial({roughness:.38,side:T.DoubleSide})
 material.onBeforeCompile=s=>{
  s.vertexShader='attribute vec4 sediment; varying vec4 mud; varying vec2 track;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   mud=sediment;track=position.xz;`)
  s.fragmentShader=`
   varying vec4 mud;
   varying vec2 track;
   float clayHash(vec2 p){
    vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));
    a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);
   }
   float clay(vec2 p){
    vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(clayHash(i),clayHash(i+vec2(1,0)),f.x),mix(clayHash(i+vec2(0,1)),clayHash(i+1.),f.x),f.y);
   }
  `+s.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec2 p=track-vec2(0.,mud.z);
   p.x+=1.8*clay(p*.23)+.29*clay(p*vec2(1.27,.69));
   vec2 uv=p*vec2(2.7,.86);
   float silt=clay(uv*.53),rill=clay(uv*2.8+silt);
   float bank=clay(track*.52),fine=clay(p*15.3);
   float footprint=max(length(dFdx(p)),length(dFdy(p)));
   float sand=mix(.5,clay(62.*p),1.-smoothstep(.008,.04,footprint));
   float wet=clamp(mud.x+.27*(bank-.5),0.,1.);
   float swirl=clay(p*.72+vec2(silt*.42,rill*.23));
   float foam=smoothstep(.56,.88,rill*.43+swirl*.31+fine*.26)*mud.y;
   float bump=.035*silt+.022*rill+.007*fine+.0026*sand;
   vec3 soil=mix(vec3(.094,.064,.043),vec3(.23,.154,.099),bank);
   vec3 paste=mix(vec3(.058,.036,.022),vec3(.183,.104,.056),.42*swirl+.35*silt+.23*rill);
   vec3 color=mix(soil,paste,wet)*(.55+.6*fine+.29*sand);
   diffuseColor.rgb=mix(color,vec3(.5,.32,.185),foam)*mud.w;
  `).replace('#include <roughnessmap_fragment>',`
   #include <roughnessmap_fragment>
   roughnessFactor=mix(.84,.25+.29*rill-.075*swirl,wet)+foam*.14;
  `).replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   vec3 px=-dFdx(vViewPosition),py=-dFdy(vViewPosition);
   vec3 sx=cross(py,normal),sy=cross(normal,px);
   float det=dot(px,sx);
   vec3 perturb=sign(det)*(sx*dFdx(bump)+sy*dFdy(bump))/max(abs(det),1.e-12);
   normal=normalize(normal-perturb);
  `)
 }
 return material
}

// Low-amplitude fracture planes break up the silhouettes of the large clasts.
function clast(){
 const geo=new T.IcosahedronGeometry(1,1)
 const p=geo.attributes.position,n=geo.attributes.normal
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
  const r=.98+.11*sin(7*x+3*z)+.095*cos(8*z+4*y)+.06*cos(9*x-7*y)
  p.setXYZ(i,min(.86,x*r),clamp(y*r+.14*x,-.76,.84),z*r)
 }
 geo.computeVertexNormals()
 const smooth=new V(),pos=new V()
 for(let i=0;i<p.count;i++){
  smooth.fromBufferAttribute(n,i).lerp(pos.fromBufferAttribute(p,i).normalize(),.52).normalize()
  n.setXYZ(i,smooth.x,smooth.y,smooth.z)
 }
 return geo
}

// Splintered wood entrained in the surge. Tapered irregular limbs and
// pale exposed break planes are batched into one instanced geometry.
function branch(){
 const geo=new T.BufferGeometry(),pos=[],rgb=[],tri=[]
 function limb(a,b,ra,rb,seed){
  const dir=b.clone().sub(a).normalize()
  const side=dir.clone().cross(new V(0,1,0)).normalize(),top=side.clone().cross(dir)
  const offset=pos.length/3
  for(let k=0;k<4;k++)for(let i=0;i<7;i++){
   const t=k/3,theta=6.283185307*i/7,r=mix(ra,rb,t)*(.99+.13*sin(3.76*i+seed))
   const p=a.clone().lerp(b,t).addScaledVector(side,cos(theta)*r+.025*sin(t*5+seed)).addScaledVector(top,sin(theta)*r)
   if(!k||k===3)p.addScaledVector(dir,.55*r*sin(i*2.62+seed))
   pos.push(...p)
   const tone=.72+.28*sin(1.47*i+seed)
   rgb.push(.092*tone,.049*tone,.023*tone)
   if(k){
    const s=offset+7*k+i,q=offset+7*k+(i+1)%7
    tri.push(s-7,q-7,q,s-7,q,s)
   }
  }
  for(const k of [0,3]){
   const base=pos.length/3
   for(let i=0;i<7;i++){
    const s=3*(offset+k*7+i)
    pos.push(pos[s],pos[s+1],pos[s+2]);rgb.push(.38,.245,.118)
    if(i>1)tri.push(base,base+i-1,base+i)
   }
  }
 }
 limb(new V(-.93,0,0),new V(1,.035,.14),.085,.039,0)
 limb(new V(-.42,0,.038),new V(.21,.29,-.39),.046,.017,1)
 limb(new V(.21,0,.09),new V(.51,.15,.39),.03,.012,2)
 limb(new V(-.11,.15,-.18),new V(.04,.33,-.2),.022,.009,4)
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
 geo.setIndex(tri);geo.computeVertexNormals()
 return geo
}

// Vary the advance along the front. Distinct tongues overtake each other
// as the slurry splits around higher ground and coalesces downstream.
function fingers(u,lead){
 const sway=u+.086*sin(.055*lead+3*u)+.047*cos(.113*lead+6*u)
 return 2.72*sin(9*sway+.05*lead)+1.38*sin(19*sway-.056*lead)
      +.72*cos(35*u+.08*lead)-9.15*u*u
}

function build(){
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(43,1,.045,5500)
 const sun=new T.DirectionalLight(),sky=new T.HemisphereLight()
 const geo=new T.BufferGeometry(),indices=[]
 const xyz=new T.BufferAttribute(new Float32Array(rows*cols*3),3).setUsage(T.DynamicDrawUsage)
 const mud=new T.BufferAttribute(new Float32Array(rows*cols*4),4).setUsage(T.DynamicDrawUsage)
 geo.setAttribute('position',xyz);geo.setAttribute('sediment',mud)
 for(let j=1;j<rows;j++)for(let i=1;i<cols;i++){
  const k=idx(j,i)
  indices.push(k-cols-1,k-1,k,k-cols-1,k,k-cols)
 }
 geo.setIndex(indices)
 const ribbon=new T.Mesh(geo,slurry())
 const boulders=new T.InstancedMesh(clast(),new T.MeshStandardMaterial({roughness:.43}),425)
 const sprays=680,splatCount=1080
 // faceted: spray and splash droplets, a few pixels each
 const spray=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshStandardMaterial({roughness:.31}),sprays+splatCount)
 const timber=new T.InstancedMesh(branch(),new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.53}),29)
 const parts=[boulders,spray,timber]
 for(const mesh of [...parts,ribbon])mesh.frustumCulled=false
 scene.add(sun,sky,...parts,ribbon)
 const piece=new T.Object3D(),color=new T.Color()
 let seed=934747
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const grains=Array.from({length:boulders.count},()=>({
  u:rand()*2-1,j:rand()*(rows-6)+3,lag:rand()**1.35*16,r:.07+.51*rand()**3,tone:.068+.18*rand(),spin:rand()*6.28
 }))
 const wood=Array.from({length:timber.count},()=>({
  u:rand()*1.5-.75,j:rand()*(rows-8)+4,lag:rand()*25,r:.42+1.18*rand(),spin:rand()*6.28
 }))
 const drops=Array.from({length:spray.count},(_,i)=>({
  u:rand()*2.05-1.025,offset:rand(),life:.2+.58*rand(),r:.014+.058*rand(),tone:.12+.28*rand(),dz:rand()*7-3.5,
  vx:rand()*3-1.5,ground:i<splatCount,impact:i<splatCount+320,j:rand()*(rows-4)+2
 }))
 // The splatter stays where it landed, even after the head passes.
 // Solve the impact timestamp once using the local tongue advance.
 function splatTimes(path){
  for(let i=0;i<splatCount;i++){
   const p=drops[i]
   let r=p.j
   for(let n=0;n<5;n++)r=p.j-fingers(p.u,r)-(3.9+p.dz)
   p.impactTime=sample(path.arrival,r)
  }
 }
 const floorY=new Float32Array(rows*cols),last=new V(Infinity,0,0),toe=new Float32Array(cols)
 const up=new V(),right=new V(),down=new V(),axes=new T.Matrix3()
 let path,key
 function draw(gl,v){
  const e=v.event,o=v.obj,t=e.age
  const a=e.a,b=e.b,heading=e.heading??e.origin?.heading??-1.07
  const id=[o.id,a,b,heading].join('/')
  if(key!==id){
   up.set(cos(a)*cos(b),sin(b),sin(a)*cos(b))
   const east=new V(-sin(a),0,cos(a)),north=east.clone().cross(up)
   down.copy(east).multiplyScalar(-sin(heading)).addScaledVector(north,-cos(heading))
   right.copy(east).multiplyScalar(cos(heading)).addScaledVector(north,-sin(heading))
   axes.set(right.x,right.y,right.z,up.x,up.y,up.z,down.x,down.y,down.z)
   path=null;key=id
  }
  const patch=terrainPatch(v),radius=o.r*1000
  const d=patch.up.clone().sub(up).multiplyScalar(radius)
  cam.position.set(d.dot(right),v.clearance*radius,d.dot(down))
  if(cam.position.length()>520)return
  const world=axes.clone().multiply(v.local),orientation=world.clone().multiply(v.view)
  for(let k=6;k<9;k++)orientation.elements[k]*=-1
  cam.quaternion.setFromRotationMatrix(new T.Matrix4().setFromMatrix3(orientation))
  cam.fov=Math.atan(v.scale.y)*360/Math.PI
  ;[cam.near,cam.far]=planesOf(v,.045,5500)
  cam.setViewOffset(v.w,v.h,-v.w*(v.shift||0)*.5,0,v.w,v.h)
  const light=sun.position.copy(v.light).applyMatrix3(world).normalize()
  const rgb=surfaceLight(o),gain=v.exposure??1,g=o.g||9.81
  sun.color.setRGB(...rgb)
  sky.color.setRGB(rgb[0]*.63,rgb[1]*.76,rgb[2]*.98)
  sky.groundColor.setRGB(rgb[0]*.43,rgb[1]*.31,rgb[2]*.21)
  sun.intensity=3.1*fade(-.035,.05,light.y)*gain*(1-.7*(v.climate?.precipitation||0))
  sky.intensity=(.005+fade(-.13,.126,light.y)+1.6*(v.flash||0))*gain
  if(!path||cam.position.distanceToSquared(last)>.0016){
   const ground=(x,z)=>{
    x-=cam.position.x;z-=cam.position.z
    return patch.height(right.x*x+down.x*z,right.y*x+down.y*z,right.z*x+down.z*z)
   }
   if(!path){path=traceSlide(ground,g);splatTimes(path)}
   for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const k=idx(j,i),x=path.center[j]+lateral(i)*path.width[j],z=j+start
    floorY[k]=ground(x,z)
    xyz.setXYZ(k,x,floorY[k],z)
   }
   last.copy(cam.position)
  }
  const {front,arrival,center,width}=path,lead=front(t)
  const effect=fade(0,.95,t)*fade(e.duration||48,(e.duration||48)-3,t)*fade(520,310,cam.position.length())
  for(let i=0;i<cols;i++)toe[i]=lead+fingers(lateral(i),lead)
  // A coarse nose segregates to either side to build levees, leaving a
  // finer, wet tail. See Johnson et al. (2012), doi:10.1029/2011JF002185.
  for(let j=0;j<rows;j++){
   const age=t-arrival[j],ramp=effect*fade(0,5,j)*fade(rows-1,rows-10,j)
   // Arrest advection behind the second surge. The deposited layer retains
   // its spatial texture as the specular film dries.
   const wet=fade(24,5,age),shift=.77*(min(lead,j+50)+16*(1-exp(-max(0,lead-j-50)/16)))
   const left=.86+.26*sin(j*.124)+.13*cos(j*.26),right=.89+.28*cos(j*.086)+.11*sin(j*.27)
   const crest=floorY[idx(j,mid)]
   for(let i=0;i<cols;i++){
    const k=idx(j,i),x=xyz.getX(k),u=lateral(i),edge=abs(u)
    const noise=.48*sin(x*1.46+j*.59)+.31*cos(2.75*x-.73*j)+.21*sin(.19*j+4*x)
    const high=clamp(floorY[k]-crest,-1,1)
    const margin=edge+.072*noise+.073*sin(j*.35+u)+.071*high
    const back=toe[i]-j+.64*noise-.86*high
    const fringe=abs(edge-(u<0?left:right)+.039*noise)
    const side=fade(.23,.03,fringe)*fade(-1,4,back)
    const stream=fade(1.06,.56,margin)*fade(-2.6,3.1,back)
    const envelope=ramp*max(side,stream)*fade(1.5,1.32,edge)
    const levee=exp(-((margin-.71)**2)*80)
    const nose=exp(-((back-7)**2)*.022)
    const wave=exp(-((back-38+4*noise)**2)*.006)
    const surge=.71*nose+.51*wave+.62*fade(14,0,age)
    const churn=.106*sin(j-shift+noise)+.064*sin(j*2.3-lead*1.9+2*x)
    const h=.145+.082*noise+.23*levee+.12*side+(.28+.59*stream+churn)*surge*fade(-.8,7.4,back)
    // Thin advancing fans and shallow bypass channels fill the hollows.
    // Bury the unused grid enough to remain beneath the local relief.
    xyz.setY(k,floorY[k]+h*envelope-.21*(1-envelope)**2)
    mud.setXYZW(k,wet,min(1,nose+.64*surge+.48*side),shift,.52+.48*envelope)
   }
  }
  xyz.needsUpdate=mud.needsUpdate=true
  geo.computeVertexNormals()
  function place(j,u){
   const i=clamp(mid+u*24,0,cols-1.001),r=floor(j),c=floor(i),k=idx(r,c)
   const y=mix(mix(xyz.getY(k),xyz.getY(k+1),i-c),mix(xyz.getY(k+cols),xyz.getY(k+cols+1),i-c),j-r)
   const ground=mix(mix(floorY[k],floorY[k+1],i-c),mix(floorY[k+cols],floorY[k+cols+1],i-c),j-r)
   piece.position.set(sample(center,j)+sample(width,j)*u,max(ground,y),j+start)
   return y-ground
  }
  for(const m of parts)m.count=0
  for(const p of grains){
   const rest=fade(-2,6,lead-p.j-p.lag-4)
   const u=p.u*(.78-.15*rest)+Math.sign(p.u)*rest*.25
   const j=min(p.j,sample(toe,mid+u*24)-1.4-p.lag)
   if(j<=2||j>=rows-1)continue
   place(j,u)
   const r=p.r*effect*fade(0,6,j)
   piece.position.y-=r*(.13+.36*rest)
   piece.rotation.set(p.spin+j*.74,p.spin*2,sin(j*.4))
   piece.scale.set(r*(1.2+.4*cos(p.spin)),r*(.84+.36*p.u),r)
   piece.updateMatrix()
   color.setRGB(p.tone,p.tone*.79,p.tone*.61)
   boulders.setColorAt(boulders.count,color)
   boulders.setMatrixAt(boulders.count++,piece.matrix)
  }
  for(const p of wood){
   const j=min(p.j,sample(toe,mid+p.u*24)-.8-p.lag)
   if(j<=2||j>=rows-1)continue
   const r=p.r*effect*fade(0,6,j)
   place(j,p.u)
   piece.position.y+=.035*r
   piece.rotation.set(.4+.22*sin(j*.27),p.spin+.62*cos(j*.32),.085*sin(j*.58+p.spin))
   piece.scale.set(r,r*.89,r)
   piece.updateMatrix()
   timber.setMatrixAt(timber.count++,piece.matrix)
  }
  for(const p of drops){
   if(p.ground&&t<=p.impactTime)continue
   const dt=(t+p.offset)%p.life
   const q=sample(toe,mid+p.u*24),j=p.ground?p.j:q+(p.impact?.2:-6)+p.dz+dt*2
   if(j<=2||j>=rows-1)continue
   const height=place(j,p.u+(p.ground?0:p.vx*dt/sample(width,j)))
   const r=p.r*effect*fade(1,5,j)*fade(rows-1,rows-5,j)
   if(p.ground){
    if(height>.08)continue
    // Thin pancakes of saturated soil flung onto the exposed slope.
    const spread=r*fade(0,.14,t-p.impactTime)
    piece.rotation.set(.42,p.vx,.09*p.u)
    piece.scale.set(spread*2.1,spread*.69,spread*(4.4+p.vx))
   }else{
    const radius=r*fade(0,.045,dt)*fade(p.life,p.life-.06,dt)
    piece.position.y+=.5*g*dt*(p.life-dt)
    piece.scale.set(radius,radius*(1.4+abs(p.vx)),radius)
    piece.rotation.set(.45+dt*3,0,p.vx*.4)
   }
   piece.updateMatrix()
   const tone=p.tone*(p.ground?.59:1)
   color.setRGB(tone,tone*.61,tone*.34)
   spray.setColorAt(spray.count,color)
   spray.setMatrixAt(spray.count++,piece.matrix)
  }
  for(const m of parts){
   m.visible=m.count>0
   m.instanceMatrix.needsUpdate=true
   if(m.instanceColor)m.instanceColor.needsUpdate=true
  }
  gl.render(scene,cam)
 }
 return draw
}
let render
export function drawMudslide(gl,v){
 if(v.event?.kind!=='mudslide'||v.clearance*v.obj.r>.52)return
 render??=build()
 render(gl,v)
}
