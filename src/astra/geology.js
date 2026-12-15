import {nearestVolcano,volcanoPoint,vcRift} from './volcano.js'
import {elevated} from './elevate.js'
import {plateSet,plateAt} from './plates.js'

// Illustrative plate and wave model, including on Earth. Synthetic boundaries,
// speeds and activity indices are for exploration, never hazard estimates.
// Directions are local to the body: +Y north, +X zero longitude, +Z 90° E.
const {PI,sin,cos,atan2,asin,acos,sqrt,exp,hypot,abs,min,max}=Math
const deg=180/PI,cache=new WeakMap()
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z
const cross=(a,b)=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x})
const add=(a,b,t=1)=>({x:a.x+t*b.x,y:a.y+t*b.y,z:a.z+t*b.z})
const scale=(a,k)=>({x:a.x*k,y:a.y*k,z:a.z*k})
const unit=a=>scale(a,1/hypot(a.x,a.y,a.z))
const clamp=x=>min(1,max(0,x))
const coords=n=>({lon:atan2(n.z,n.x)*deg,lat:atan2(n.y,hypot(n.x,n.z))*deg})
function stream(key){
 let s=2166136261
 for(const c of key)s=Math.imul(s^c.charCodeAt(0),16777619)
 return ()=>{
  s=(s+0x9e3779b9)|0
  let x=Math.imul(s^(s>>>16),0x21f0aaad)
  x=Math.imul(x^(x>>>15),0x735a2d97)
  return ((x^(x>>>15))>>>0)/4294967296
 }
}
function randomAxis(r){
 const y=2*r()-1,a=2*PI*r(),h=sqrt(1-y*y)
 return {x:h*cos(a),y,z:h*sin(a)}
}
export function supportsPlates(o){
 return !!o&&!o.qso&&!o.gal&&[0,1,2,5,6].includes(o.k)&&Number.isFinite(o.r)&&o.r>0
}
// With the plates elevation a generated world's ground is built on the
// plate set in plates.js, and this panel reads that same set.
const grounded=o=>elevated('plates')&&!o.map&&[0,1,2,6].includes(o.k)
function model(o){
 if(cache.has(o))return cache.get(o)
 const key=(o.id||o.name||'')+'/'+(o.seed??0),r=stream(key)
 const count=min(25,6+Math.round(10*sqrt(o.r/6371)+4*r()))
 const heat=clamp((o.tidalHeating||0)*.9+((o.eq||o.temp||0)>1100?.8:0))
 const mobility=min(1.4,(o.k===1?1:o.k===6?.28:o.k===0?.13:.52)+heat)*min(1,sqrt(o.r/3200))
 const plates=[]
 if(grounded(o)){
  const set=plateSet(o.seed??0,o.r,o.k),at=(a,i,n=3)=>({x:a[i*n],y:a[i*n+1],z:a[i*n+2]})
  for(let i=0;i<set.count;i++)plates.push({id:i+1,site:at(set.site,i,4),weight:set.site[i*4+3],omegaR:scale(at(set.spin,i),mobility)})
  const m={key,plates,mobility,lines:new Map(),set}
  cache.set(o,m)
  return m
 }
 for(let i=0;i<count;i++){
  // Best of a few uniform samples retains small plates without clustering.
  let site,best=2
  for(let k=0;k<5;k++){
   const n=randomAxis(r)
   let score=-1
   for(const p of plates)score=max(score,dot(p.site,n))
   if(score<best){site=n;best=score}
  }
  // Store radius times Euler angular velocity, i.e. mm/year at the equator of rotation.
  plates.push({id:i+1,site,omegaR:scale(randomAxis(r),mobility*(14+68*r()))})
 }
 const m={key,plates,mobility,lines:new Map()}
 cache.set(o,m)
 return m
}
function motion(a,b,n){
 const across=unit(add(b.site,a.site,-1))
 const relative=cross(add(a.omegaR,b.omegaR,-1),n)
 const convergence=dot(relative,across),shear=abs(dot(relative,cross(n,across)))
 const type=shear>abs(convergence)*1.32?'Transform':convergence>=0?'Convergent':'Divergent'
 return {type,rate:hypot(convergence,shear),convergence,shear}
}
export function geologyAt(o,direction){
 if(!supportsPlates(o)||!direction||!hypot(direction.x,direction.y,direction.z))return null
 const {plates,mobility,set}=model(o),n=unit(direction)
 if(set){
  const p=plateAt(n.x,n.y,n.z,set),edge={x:p.ex,y:p.ey,z:p.ez},distance=o.r*p.d
  const velocity=motion(plates[p.a],plates[p.b],edge)
  const activity=clamp(.046*mobility+(.16*mobility+.84*velocity.rate/95)*exp(-distance/min(240,o.r*.041)))
  return {plate:p.a+1,neighbor:p.b+1,...velocity,distance,activity,...coords(edge)}
 }
 let a,score=-2
 for(const p of plates){
  const d=dot(n,p.site)
  if(d>score){a=p;score=d}
 }
 // The closest cell face minimizes angular distance to its bisecting plane.
 // Comparing the two nearest sites alone can give the wrong face.
 let b,gap=2,normal
 for(const p of plates)if(p!==a){
  const axis=unit(add(a.site,p.site,-1)),d=max(0,dot(n,axis))
  if(d<gap){b=p;gap=d;normal=axis}
 }
 const edge=unit(add(n,normal,-gap)),distance=o.r*asin(clamp(gap))
 const velocity=motion(a,b,edge)
 const activity=clamp(.046*mobility+(.16*mobility+.84*velocity.rate/95)*exp(-distance/min(240,o.r*.041)))
 return {plate:a.id,neighbor:b.id,...velocity,distance,activity,...coords(edge)}
}
// Each valid spherical Voronoi vertex is equidistant to three sites and
// closer to these than any other site. Share vertices for watertight joins.
function arcs(plates){
 const edges=new Map(),N=plates.length
 function record(i,j,n){
  const id=i*N+j
  if(!edges.has(id))edges.set(id,{a:plates[i],b:plates[j],points:[]})
  edges.get(id).points.push(n)
 }
 for(let i=0;i<N;i++)for(let j=i+1;j<N;j++)for(let k=j+1;k<N;k++){
  const a=plates[i].site,normal=unit(cross(add(plates[j].site,a,-1),add(plates[k].site,a,-1)))
  for(const n of [normal,scale(normal,-1)]){
   const bound=dot(n,a)+1e-10
   if(plates.some(p=>dot(p.site,n)>bound))continue
   record(i,j,n);record(i,k,n);record(j,k,n)
  }
 }
 return [...edges.values()].filter(e=>e.points.length===2)
}
export function plateLines(o,columns=512){
 if(!supportsPlates(o))return []
 const m=model(o),resolution=columns<=256?256:columns<=512?512:1024
 if(m.lines.has(resolution))return m.lines.get(resolution)
 const out=[]
 if(m.set){
  // A weighted boundary is a small circle. Walk each pair's circle and
  // keep the stretches where the pair really are the two leading cells.
  const P=m.plates,steps=resolution
  const lead=(n,i,j)=>{
   const s=dot(n,P[i].site)+P[i].weight-1e-6
   for(let k=0;k<P.length;k++)if(k!==i&&k!==j&&dot(n,P[k].site)+P[k].weight>s)return false
   return true
  }
  for(let i=0;i<P.length;i++)for(let j=i+1;j<P.length;j++){
   const d=add(P[i].site,P[j].site,-1),L=hypot(d.x,d.y,d.z),u=scale(d,1/L),k=(P[j].weight-P[i].weight)/L
   if(abs(k)>=1)continue
   const e1=unit(cross(u,abs(u.y)<.9?{x:0,y:1,z:0}:{x:1,y:0,z:0})),e2=cross(u,e1),h=sqrt(1-k*k)
   const point=t=>add(add(scale(u,k),e1,h*cos(t)),e2,h*sin(t))
   let prev=point(0),inside=lead(prev,i,j)
   for(let s=1;s<=steps;s++){
    const n=point(2*PI*s/steps),now=lead(n,i,j)
    if(inside&&now){
     const {lon:x,lat:y}=coords(prev),{lon,lat}=coords(n),{type}=motion(P[i],P[j],unit(add(n,prev)))
     if(abs(lon-x)>180){
      const cut=x<0?-180:180,at=coords(add(prev,add(n,prev,-1),prev.z/(prev.z-n.z))).lat
      out.push([x,y,cut,at,type],[-cut,at,lon,lat,type])
     }else out.push([x,y,lon,lat,type])
    }
    prev=n;inside=now
   }
  }
  m.lines.set(resolution,out)
  return out
 }
 m.edges??=arcs(m.plates)
 for(const {a,b,points:[p,q]} of m.edges){
  const theta=acos(min(1,max(-1,dot(p,q)))),steps=max(1,Math.ceil(theta*resolution/(2*PI)))
  let prev=p,{lon:x,lat:y}=coords(p)
  for(let i=1;i<=steps;i++){
   const f=i/steps,n=i===steps?q:unit(add(scale(p,sin(theta*(1-f))),q,sin(theta*f)))
   const {lon,lat}=coords(n),{type}=motion(a,b,unit(add(n,prev)))
   if(abs(lon-x)>180){
    // Intersect the great circle with Z=0 on the back of the globe.
    const cut=x<0?-180:180,at=coords(add(prev,add(n,prev,-1),prev.z/(prev.z-n.z))).lat
    out.push([x,y,cut,at,type],[-cut,at,lon,lat,type])
   }else out.push([x,y,lon,lat,type])
   x=lon;y=lat;prev=n
  }
 }
 m.lines.set(resolution,out)
 return out
}
// Small, shallow ruptures around a feed zone. Sample along the mapped
// fissure instead of scattering epicenters across the surrounding plain.
// https://www.usgs.gov/news/volcano-watch-getting-rift-zone-why-and-how-they-erupt
function volcanicSource(o,n,r){
 const v=nearestVolcano(o,n)
 if(!v||v.distanceKm>.65*v.scale*min(10,.024*o.r))return
 const angle=2*PI*r(),radius=v.lake*.72*sqrt(r())
 const x=v.family===2?.8*(r()-.5):radius*cos(angle)
 const y=v.family===2?vcRift(x):radius*sin(angle)
 const {a,b}=volcanoPoint(o,v,x,y)
 const range=2*o.r*asin(clamp(hypot(n.x-cos(a)*cos(b),n.y-sin(b),n.z-sin(a)*cos(b))*.5))
 const depth=(2+2*r())*min(1,o.r/120)
 const magnitude=Math.round(28+10*r())/10
 return {lon:a*deg,lat:b*deg,range,depth,magnitude,type:'Volcano-tectonic'}
}
// Local demonstration earthquake. Anchor to an actual model boundary if
// close, otherwise place a smaller intraplate rupture near the observer.
// Distances in km, elapsed time in seconds. Constant speeds per material.
export function createQuake(o,direction,seed=0){
 const local=geologyAt(o,direction)
 if(!local)return null
 const r=stream(model(o).key+'/quake/'+seed),n=unit(direction),ice=o.k===6
 const near=local.distance<min(16,.06*o.r)
 let source=!near&&volcanicSource(o,n,r)
 if(!source){
  const range=near?local.distance:(2+12*r())*min(1,o.r/160)
  const axis=unit(cross(n,randomAxis(r)))
  const epicenter=near?{lon:local.lon,lat:local.lat}:coords(add(scale(n,cos(range/o.r)),axis,sin(range/o.r)))
  const depth=(3+8*r())*min(1,o.r/120)*(ice?.64:1)
  const magnitude=Math.round(10*(4.65+1.35*r()+1.25*local.activity+(near&&local.type==='Convergent'?.32:0)))/10
  source={...epicenter,magnitude,range,depth,type:near?local.type:'Intraplate'}
 }
 const distance=hypot(source.range,source.depth)
 const p=distance/(ice?3.85:6.1),s=distance/(ice?1.94:3.55)
 const duration=s+4.8+max(0,source.magnitude-4)*2.75
 return {...source,distance,p,s,duration,offset:r()*2*PI}
}
const quiet={pitch:0,yaw:0,roll:0,strength:0,phase:'Quiet',done:true}
function arrival(t,decay){
 if(t<=0)return 0
 return (1-exp(-t*8))**2*exp(-t/decay)
}
export function sampleQuake(e,t){
 if(!e||t>=e.duration)return quiet
 if(t<e.p)return {...quiet,phase:'Waiting',done:false}
 const fade=clamp((e.duration-t)/1.8)
 const attenuation=10**(.32*(e.magnitude-5.4))*(12/(e.distance+5))**1.18*exp(-e.distance/85)
 const gain=Math.tanh(1.14*attenuation)*fade*fade*(3-2*fade)
 const p=gain*.31*arrival(t-e.p,.83),s=gain*arrival(t-e.s,(e.duration-e.s)*.32)
 const strength=min(1,p+s),w=2*PI*t,a=e.offset
 // Continuous, frame-rate independent motion. Earlier P onset favors
 // vertical movement; later transverse motion drives yaw and roll.
 const pitch=.009*(p*sin(8.3*w+a)+s*(.64*sin(3.8*w)+.36*sin(6.1*w+a)))
 const yaw=.008*(s*(.67*cos(3.05*w+a)+.33*sin(5.7*w))+p*.18*sin(7*w))
 const roll=.006*s*(.72*sin(2.5*w+a)+.28*cos(4.7*w))
 return {pitch,yaw,roll,strength,phase:t<e.s?'P wave':t<e.s+2.35?'S wave':'Coda',done:false}
}
