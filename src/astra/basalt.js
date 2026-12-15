// A fractured cooling column. Most joints have six faces. The cross
// fractures, cap tilt and chipped shoulders vary between neighbouring joints.
export function coolingJoint(T,sides,seed){
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223)>>>0)/4294967296
 const vertices=[],rim=[],angle=rand()*6.2832
 const pitch=.1+.16*rand()
 for(let j=0;j<sides;j++){
  const a=(j+.13*(rand()-.5))*Math.PI*2/sides
  const r=.91+.16*rand()
  rim.push([Math.cos(a)*r,Math.sin(a)*r,.98+pitch*Math.cos(a-angle)-.12*rand()])
 }
 const cut=.26+.4*rand(),bands=[[-1,1.16],[.04,1.035],[cut-.034,.99],
  [cut,.915],[cut+.027,.984],[.912,.964],[1,.81]]
 const rings=bands.map(([y,r])=>rim.map(([x,z,h])=>{
  const s=r+.055*(rand()-.5)
  return [s*x+.065*y,y*h+.02*(rand()-.5),s*z]
 }))
 const top=rings.at(-1)
 for(let j=0;j<sides;j++){
  const k=(j+1)%sides
  for(let q=1;q<rings.length;q++){
   const low=rings[q-1],high=rings[q]
   vertices.push(...low[j],...high[j],...low[k],...low[k],...high[j],...high[k])
  }
  vertices.push(...top[j],0,.958,0,...top[k])
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 g.computeVertexNormals()
 g.computeBoundingSphere()
 g.name='Columnar basalt'
 return g
}

// Use the same finite spherical air column as airLight in the terrain pass.
// This avoids bright white boulders in the long red light of a sunset.
export function basaltLight(o,ground,mu,rgb,sun,sky,haze){
 const ray=o.ray||[0,0,0],H=Math.max(.000001,(o.air||0)*.1)
 const h=Math.max(0,ground/H),r=1+H*h
 const smooth=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)}
 const horizon=Math.sqrt(H*h*(r+1))/r
 const low=Math.max(0,h-r*mu*mu/(H*(1+Math.sqrt(Math.max(0,1-mu*mu)))))
 function column(q){
  const c=.63662*H/(r*q)
  const t=Math.exp(-h*q)/(.53*Math.abs(mu)+Math.sqrt(.2209*mu*mu+c))
  return mu<0?2*Math.exp(-low*q)/Math.sqrt(c)-t:t
 }
 const aerosol=(.01+.04*(o.world?.haze??.15))*Math.sqrt(Math.max(0,ray[1])/.122)
 const molecular=column(1),dust=column(6.25)*aerosol
 const skyGain=(.18+.82*Math.sqrt(Math.max(0,mu)))*smooth((mu+.085)/.175)
 const disk=Math.max(.004,Math.min(.3,(o.star?.r||0)/(o.localPos?.length?.()||Infinity)))
 const weight=smooth(.5+(mu+horizon)/.012)*smooth(.5+.5*mu/(disk+Math.sqrt(Math.max(0,2*ground))))
 sun.intensity=sky.intensity=Math.PI
 for(let i=0;i<3;i++){
  const k='rgb'[i]
  const daylight=weight*rgb[i]*(o.air?Math.exp(-ray[i]*molecular-dust):1)
  const scatter=rgb[i]*skyGain*(o.air?.023+.39*(1-Math.exp(-ray[i]*2.76)):.006)
  sun.color[k]=daylight
  sky.color[k]=scatter
  sky.groundColor[k]=.059*(scatter+daylight*Math.max(0,mu))
 }
 haze.set(sky.color.r,sky.color.g,sky.color.b,
  o.air?(Math.max(0,ray[1])*Math.exp(-h)+aerosol*6.25*Math.exp(-h*6.25))/(H*o.r*1000):0)
}

// Local diffuse radiance field. Anchor taps to the same split integer chart
// as the procedural terrain so camera motion does not drag a grid over it.
// A cosine-weighted first moment supplies the hot-facing direction. Sampling
// and filtering once per grid cell keeps the cost independent of rock count.
export function createLavaGrid(T){
 const n=29,half=(n-1)/2,step=4
 const heat=new Float32Array(n*n),lobe=new Float32Array(n*n*3)
 const q=new T.Vector3(),dir=new T.Vector3()
 let du=0,dv=0,mul=1,anchor='',key='',U=0,W=0
 const samples=new Map()
 function update(field,patch,ex,ez,id){
  const {up,u,v,i,j,scale}=patch,plane=['x','y','z'].find(k=>k!==i&&k!==j)
  const X=Math.floor(u/step),Z=Math.floor(v/step)
  du=u/step-X+half;dv=v/step-Z+half;mul=scale/step
  const body=[id,plane,Math.sign(up[plane]),+!!field].join('/')
  if(key!==body||Math.abs(u-U)+Math.abs(v-W)>64){
   samples.clear();U=u;W=v;key=body
  }
  const origin=body+'/'+X+'/'+Z
  if(origin===anchor)return
  anchor=origin
  heat.fill(0);lobe.fill(0)
  if(!field)return
  function lift(p,x,z){
   p[i]=x;p[j]=z;p[plane]=-(x*up[i]+z*up[j])/up[plane]
  }
  for(let z=0;z<n;z++)for(let x=0;x<n;x++){
   lift(q,(x-du)/mul,(z-dv)/mul)
   heat[x+z*n]=Math.min(1,Math.max(0,field(q.x,q.y,q.z)))
  }
  // Sample the surrounding banks out to about 18 m. Integrate in
  // physical tangent metres, even on a strongly foreshortened chart.
  for(let b=-3;b<=3;b++)for(let a=-3;a<=3;a++){
   lift(dir,a/mul,b/mul)
   const scale=1/(1+dir.lengthSq()*.08),dx=dir.dot(ex),dz=dir.dot(ez)
   const norm=1/Math.max(2,dir.length())
   for(let z=3;z<n-3;z++)for(let x=3;x<n-3;x++){
    const gain=heat[x+a+(z+b)*n]*scale
    if(!gain)continue
    const p=(x+z*n)*3
    lobe[p]+=dx*norm*gain;lobe[p+1]+=dz*norm*gain;lobe[p+2]+=gain
   }
  }
 }
 function sample(x,z,out){
  x=x*mul+du;z=z*mul+dv
  const a=Math.floor(x),b=Math.floor(z)
  if(a<2||a>n-4||b<2||b>n-4)return out.set(0,0,0,0)
  const p=a+b*n
  x-=a;z-=b
  function blend(data,i,step){
   const j=i+n*step
   return ((1-x)*data[i]+x*data[i+step])*(1-z)+((1-x)*data[j]+x*data[j+step])*z
  }
  const flux=blend(lobe,p*3+2,3)
  const norm=1/Math.max(.0001,flux)
  return out.set(blend(lobe,p*3,3)*norm,blend(lobe,p*3+1,3)*norm,flux/(1.9+flux),blend(heat,p,1))
 }
 // Exact tests on the support points of larger stones are invariant
 // within a patch. Cache only a bounded neighbourhood of recent cells.
 function support(id,field,offset){
  if(!field)return 0
  let value=samples.get(id)
  if(value===undefined){
   value=field(offset.x,offset.y,offset.z)
   samples.set(id,value)
  }
  return value
 }
 return {update,sample,support}
}
