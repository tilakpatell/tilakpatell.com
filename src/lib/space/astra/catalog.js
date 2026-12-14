// Astra's catalogue, ported whole from astra-universe src/catalog.js:1-243 at
// a9405ee (the revision scripts/astra-explorer.mjs pins): the units, the Solar
// System's table and its JPL orbits, a body's frame, the Galactic basis, a
// star's mass, the registry, and the HYG, exoplanet, galaxy and quasar rows
// as places. Astra's own text below, unchanged but for one import: the Moon's
// place comes from ./moon.js, which says what it is. The renderer's edge
// resolve (catalog.js:244 on) is not a catalogue's and is left with Astra.
import {Vector3 as V, Matrix3, Matrix4} from 'three'
import {GeoMoon,RotationAxis} from './moon.js'
import {elements} from './elements.js'
export const AU=149597870.7,LY=9460730472580.8,PC=LY*3.261563777,rad=Math.PI/180
const {cos,sin,pow,max,min,sqrt}=Math
export const clamp=(n,a,b)=>min(b,max(a,n))
export const DAY=86400000,J2000=Date.UTC(2000,0,1,12)
export const vec=(ra,dec,r=1)=>new V(r*cos(dec*rad)*cos(ra*rad),r*sin(dec*rad),-r*cos(dec*rad)*sin(ra*rad))
export function hash(s){let n=2166136261;for(let c of s)n=Math.imul(n^c.charCodeAt(0),16777619);return (n>>>0)%65521}
export function kelvin(t){
 t=clamp(t/100,10,400)
 return [t<=66?1:clamp(1.29294*pow(t-60,-.1332),0,1),clamp(t<=66?.39008*Math.log(t)-.63184:1.1299*pow(t-60,-.07551),0,1),t>=66?1:t<=19?0:clamp(.5432*Math.log(t-10)-1.1963,0,1)]
}
const base=[
 // name, mean radius km, gravity, orbit days, rotation days, obliquity, kind, asset, atmospheric height, optical depths, cloudiness
 ['Sun',695700,274,0,25.38,7.25,7,'sun',0,null,0],
 ['Mercury',2439.4,3.7,87.969,58.646,.034,0,'mercury'],
 ['Venus',6051.8,8.87,224.701,-243.025,2.64,5,'venus_atmosphere',.025,[.26,.175,.09],.29],
 ['Earth',6371,9.81,365.256,.99726968,23.44,1,'earth',.015,[.052,.122,.296],.56],
 ['Mars',3389.5,3.71,686.98,1.025957,25.19,2,'mars',.024,[.063,.031,.016],0],
 ['Jupiter',69911,24.79,4332.59,.41354,3.13,3,'jupiter',.006,[.032,.053,.074],0],
 ['Saturn',58232,10.44,10759.22,.44401,26.73,3,'saturn',.009,[.03,.041,.058],0],
 ['Uranus',25362,8.69,30688.5,-.71833,82.23,4,'uranus',.014,[.036,.105,.129],0],
 ['Neptune',24622,11.15,60182,.67125,28.32,4,'neptune',.012,[.044,.101,.234],0],
 ['Moon',1737.4,1.62,27.32166,27.32166,6.68,0,'moon'],
]
const moons=[
 // parent, name, radius km, orbit radius km, days, gravity, material, tint
 [4,'Phobos',11.08,9376,.31891,.0057,0,0x998077],[4,'Deimos',6.2,23463,1.2624,.003,0,0x94867e],
 [5,'Io',1821.6,421800,1.769,1.796,2,0xe8bc62],[5,'Europa',1560.8,671100,3.551,1.315,6,0xe3cbbc],
 [5,'Ganymede',2631.2,1070400,7.155,1.428,0,0xafa199],[5,'Callisto',2410,1882700,16.689,1.236,0,0x917d70],
 [6,'Enceladus',252.1,238000,1.37,.113,6,0xceebff],[6,'Titan',2574.7,1221900,15.945,1.352,5,0xe9a554],
 [6,'Rhea',763.8,527100,4.518,.264,6,0xced0d2],[7,'Titania',788.9,435900,8.706,.379,6,0xb4abad],
 [8,'Triton',1353.4,354800,-5.877,.779,6,0xdecabf]
]
export const solar=base.map(([name,r,g,period,spin,tilt,k,map,air=0,ray,cloud=0],i)=>({name,r,g,period,spin,tilt,k,map,air,ray,cloud,id:'s'+i,i,kind:i===0?'Star':i===9?'Natural satellite':['Rocky planet','Terrestrial planet','Rocky planet','Gas giant','Ice giant','Terrestrial planet'][k],category:'Solar System',seed:11+i*43,parent:i===9?3:0,temp:i===0?5772:0}))
for(let [parent,name,r,axis,period,g,k,tint] of moons){
 let i=solar.length
 solar.push({parent,name,r,axis,period,g,k,tint,spin:period,tilt:0,id:'s'+i,i,seed:hash(name),kind:'Natural satellite',category:'Solar System',air:k===5?.06:0,ray:[.27,.138,.04],cloud:k===5?.3:0})
}
export const earth=solar[3],sun=solar[0]
const tilt0=23.43928*rad
function ecliptic(x,y,z){return new V(x,y*sin(tilt0)+z*cos(tilt0),z*sin(tilt0)-y*cos(tilt0))}
function ellipse(a,e,I,L,peri,node,phase){
 let m=phase??(L-peri)*rad%(Math.PI*2),E=m
 for(let i=0;i<6;i++)E-=(E-e*sin(E)-m)/(1-e*cos(E))
 let x=a*(cos(E)-e),y=a*sqrt(1-e*e)*sin(E),w=(peri-node)*rad,o=node*rad
 let u=x*cos(w)-y*sin(w),v=x*sin(w)+y*cos(w)
 return ecliptic(cos(o)*u-sin(o)*v*cos(I*rad),sin(o)*u+cos(o)*v*cos(I*rad),v*sin(I*rad))
}
export function orbit(i,days,phase){
 if(i===0)return new V()
 if(i===9){
   const mv=GeoMoon(days+(phase==null?0:phase*27.32166/(Math.PI*2)))
   return new V(mv.x,mv.z,-mv.y).multiplyScalar(AU)
 }
 if(i>9){let o=solar[i],t=phase??(days/o.period*2*Math.PI+o.seed)
 return new V(o.axis*cos(t),0,o.axis*sin(t)).applyMatrix3(frame(solar[o.parent],0))}
 let el=elements[i-1],x=el.slice(0,6).map((a,j)=>a+el[j+6]*days/36525)
 x[0]*=AU
 return ellipse(...x,phase)
}
// The sky position belongs to the system. This local orbital model
// preserves reported semimajor axes and periods, with illustrative phases.
export function exoOrbit(o,day,phase){
 const angle=phase??((o.period?day/o.period*2*Math.PI:0)+o.seed*.0093)
 return new V(Math.cos(angle),0,-Math.sin(angle)).multiplyScalar((o.axis||1)*AU)
}
export function updateExoplanets(obj,day){
 const host=obj.star||obj
 if(host.planets)for(const p of host.planets)p.pos=host.pos.clone().add(exoOrbit(p,day))
}
// Approximate mass in solar units for modelled orbits. Luminosity is
// inferred from radius and temperature. The main sequence scaling does
// not describe compact remnants or expanded giant envelopes.
// https://astro.unl.edu/naap/hr/hr_background3.html
export function stellarMass(star){
 const rs=star.r/sun.r,lum=rs*rs*(star.temp/5772)**4
 if(rs<.035||/^D[ABCOQXZ]/i.test(star.spec||''))return .63
 if(rs>5&&star.temp<6000)return clamp(.95*lum**.13,.8,24)
 return clamp(lum<.04?(lum/.23)**(1/2.3):lum**(1/3.5),.075,61)
}
// Retain every reported value. Missing data are flagged on individual
// planets. When both are absent there is no way to infer the orbit, so
// give that object a clearly marked stable illustration.
// https://science.nasa.gov/solar-system/orbits-and-keplers-laws/
function completeOrbits(host){
 const measured=host.planets.filter(p=>p.axis>0&&p.period>0)
  .map(p=>p.axis**3*(365.2568983/p.period)**2-(p.m||0)/332946.05)
  .filter(m=>m>.03&&m<100).sort((a,b)=>a-b)
 const mass=measured.length?measured[measured.length>>1]:stellarMass(host)
 host.stellarMass=mass
 for(const p of host.planets){
  const mu=mass+(p.m||0)/332946.05
  if(!(p.axis>0)){
   p.estimatedAxis=true
   if(p.period>0)p.axis=Math.max(1.05*(host.r+p.r)/AU,Math.cbrt(mu*(p.period/365.2568983)**2))
   else {
    p.modeledOrbit=true
    p.axis=Math.max(5*host.r/AU,(p.method==='Imaging'?24:1.5)*(1+p.seed%997/380))
   }
  }
  if(!(p.period>0)){
   p.estimatedPeriod=true
   p.period=365.2568983*Math.sqrt(p.axis**3/mu)
  }
 }
}
export function updateSolar(days){
 let moon=orbit(9,days)
 for(let o of solar){o.pos=o.i===9?moon:orbit(o.i,days)
 if(o===earth)o.pos.addScaledVector(moon,-.0121505856)
 if(o.parent)o.pos.add(solar[o.parent].pos)}
}
export function frame(o,days){
 if(o.i===9){
  const axis=RotationAxis('Moon',days)
  const pole=new V(axis.north.x,axis.north.z,-axis.north.y).normalize()
  const prime=new V(0,1,0).cross(pole).normalize().applyAxisAngle(pole,rad*(axis.spin%360))
  return new Matrix3().setFromMatrix4(new Matrix4().makeBasis(prime,pole,pole.clone().cross(prime)))
 }
 let angle=o===earth?280.46061837+360.98564736629*days:o.i===9?218.316+180+13.176396*days:((o.seed%360)+days*360/(o.spin||16))
 let north=o.pole|| (o===earth?new V(0,1,0):o.i===6?vec(40.59,83.54):o.i===5?vec(268.06,64.50):o.i===4?vec(317.68,52.89):o.i===7?vec(257.31,-15.175):o.i===8?vec(299.36,43.46):vec(270,66.56+(o.tilt||0)*.4))
 let east=new V().crossVectors(north,new V(1,0,0)).normalize()
 let x=new V().crossVectors(east,north).normalize().applyAxisAngle(north,(angle%360)*rad)
 east.crossVectors(north,x)
 return new Matrix3().setFromMatrix4(new Matrix4().makeBasis(x,north,east))
}
// IAU J2000 Galactic basis, converted to (X, Z, -Y) scene coordinates.
export const galactic=new Matrix3().set(-.05487556,.49410943,-.86766615,-.48383502,.74698224,.45598378,.87343709,.44482963,.19807637)
export const quasars=[]
// Flat matter + dark energy model. Midpoint quadrature computes the
// line-of-sight comoving distance and the age of the received photons.
export function cosmology(z){
 let c=0,t=0
 const dz=z/128
 for(let i=0;i<128;i++){
  let a=1+dz*(i+.5), inv=1/Math.sqrt(.315*a*a*a+.685)
  c+=inv;t+=inv/a
 }
 const factor=299792.458/67.4*3.26156378e6*dz
 return [c*factor,t*factor]
}
export const all=new Map(),stars=[],galaxies=[],exos=[],systems=new Map()
export const clean=s=>s.toLowerCase().replaceAll('−','-').replace(/[\s.'_-]/g,'')
// HYG and the archive often call the same star by different names, e.g.
// Helvetios and 51 Peg. Prefer an explicit designation, then a unique
// nearby sky and distance match. Different coordinate epochs allow a
// larger angular separation for nearby stars. Keep both original IDs.
const hostLinks=new Map()
export const archiveLink=o=>hostLinks.get(o.id)
function linkHosts(){
 const bands=new Map(),names=new Map(),matches=new Map()
 for(const host of systems.values()){
  names.set(clean(host.name),host)
  const direction=host.pos.clone().normalize(),band=Math.floor(direction.y*1024)
  const entry={host,direction,pc:host.dist*LY/PC}
  if(!bands.has(band))bands.set(band,[])
  bands.get(band).push(entry)
 }
 const unit=new V()
 for(const star of stars){
  const byName=(star.hip&&names.get('hip'+star.hip))||(star.hd&&names.get('hd'+star.hd))||
   (star.name!==star.label&&names.get(clean(star.name)))
  unit.copy(star.pos).normalize()
  const band=Math.floor(unit.y*1024)
  for(let k=band-1;k<=band+1;k++){
   const bucket=bands.get(k)
   if(!bucket)continue
   for(const {host,direction,pc} of bucket){
    const explicit=host===byName
    const angle2=unit.distanceToSquared(direction)*206265**2
    if(angle2>190**2)continue
    if(!explicit&&(Math.abs(star.dist/host.dist-1)>.075||angle2>Math.max(1.7,380/pc)**2))continue
    let best=matches.get(host)
    const score=explicit?-1:angle2
    if(!best||score<best.score)matches.set(host,{star,score,next:best?.score??Infinity})
    else best.next=Math.min(best.next,score)
   }
  }
 }
 for(const [host,{star,score,next}] of matches){
  if(score<0?next<0:next<=score*4)continue
  const previous=hostLinks.get(star.id)
  if(!previous||score<previous.score)hostLinks.set(star.id,{host,score})
 }
}
function register(o,alias=''){
 o.key=clean(o.name+' '+alias);all.set(o.id,o);return o
}
for(let o of solar)register(o,o===sun?'Sol':o===earth?'Terra':o.i===9?'Luna':'')
export const milky=register({category:'Galaxies',kind:'Barred spiral galaxy',name:'Milky Way',id:'mw',gal:true,pos:vec(266.405,-28.936,26600*LY),r:50000*LY,ratio:.53,hub:'SBbc',seed:7291,dist:26600},'Milky Way Galaxy')
galaxies.push(milky)
// Separate procedural domains. Catalogue-space coordinates are reserved
// transit anchors only, never measured distances to another universe.
for(const [realm,name,ra,dec,ratio,hub,seed] of [[1,'Elyrian',32,22,.72,'SAc',44879],[2,'Caldera',155,-51,.48,'SBb',66323],[3,'Nivalis',291,57,.84,'E2',8922]]){
 const dist=(51+realm*4)*1e9
 register({realm,name,ra,dec,ratio,hub,seed,dist,id:'x'+realm,label:'Universe '+realm,gal:true,pos:vec(ra,dec,dist*LY),r:(38000+8240*realm)*LY,kind:'Generated universe',category:'Universes'},'Universe '+realm)
}
const near={31:2.54,33:2.73,51:23,81:11.8,82:12,87:55,101:21,104:29,32:2.5,110:2.69}
export async function unpack(url){
 let stream=(await fetch(url)).body.pipeThrough(new DecompressionStream('gzip'))
 return new Response(stream).json()
}
export async function catalogs(assets){
 let [ss,ee,gg,qq]=await Promise.all(['hyg','exoplanets','galaxies','quasars'].map(f=>unpack(assets[f])))
 for(let [name,hip,hd,x,y,z,mag,abs,ci,spec,con,id] of ss){
 let pos=new V(x,y,z).multiplyScalar(PC),dist=pos.length()/LY
 let t=ci==null?5772:clamp(4600*(1/(.92*ci+1.7)+1/(.92*ci+.62)),1700,45000)
 let r=clamp(pow(10,(4.83-abs)*.2)*pow(5772/t,2),.01,1800)*sun.r
 let label=hip?'HIP '+hip:hd?'HD '+hd:'HYG '+id
 stars.push(register({id:'h'+id,name:name||label,hip,hd,label,pos,dist,mag,abs,ci,spec,con,temp:t,r,seed:id,k:7,kind:'Star',category:'Stars'},label+' '+(hd?'HD'+hd:'')+' HYG'+id))
 }
 for(let [name,host,ra,dec,pc,rs,te,r,m,period,axis,eq,method] of ee){
 let seed=hash(name),temp=eq||0,k=r>=6?3:r>=2.1?4:temp>550?2:temp>170&&temp<325?1:temp&&temp<170?6:0
 let star=systems.get(host)
 if(!star){star=register({name:host,id:'t'+host,k:7,category:'Host stars',kind:'Host star',seed:hash(host),pos:vec(ra,dec,pc*PC),dist:pc*PC/LY,temp:te||5772,r:(rs||1)*sun.r,estRadius:!rs,estTemp:!te,planets:[]});systems.set(host,star)}
 let tint=[0xb3a595,0x8faa80,0xd18e59,0xe4bb8b,0x65aac4,0xe49547,0xd2edf4][k]
 let o=register({id:'e'+name,name,host,star,pos:star.pos,dist:star.dist,seed,k,kind:'Exoplanet',category:'Exoplanets',r:(r||1)*earth.r,er:r,m,period,axis,eq,method,tint,air:k===0?0:.016,ray:k===2?[.12,.055,.026]:[.056,.109,.22],cloud:k===1?.5:0},host==='Proxima Cen'?name.replace('Cen','Centauri'):'')
 star.planets.push(o);exos.push(o)
 }
 for(const host of systems.values())completeOrbits(host)
 linkHosts()
 for(let [label,ra,dec,a,b,pa,hub,red,m,name,con] of gg){
 let dist=(near[m]||red*299792.458/70*3.26156)*1e6
 if(!(dist>0))continue
 let o=register({id:'g'+label,name:(name||label).replace(/ Galaxy$/,''),label,m,con,hub,dist,ra,dec,pa,r:dist*LY*Math.tan(rad*a/120),pos:vec(ra,dec,dist*LY),ratio:clamp((b||a)/a,.1,1),seed:hash(label),gal:true,red,local:!!near[m],category:'Galaxies',kind:hub.startsWith('E')?'Elliptical galaxy':hub.startsWith('S')?'Spiral galaxy':'Galaxy'},label+' '+(m?'M'+m+' Messier'+m:'')+' '+name)
 galaxies.push(o)
 }
 // Model units are chosen so qsRS in the vacuum transfer equals 2GM/c².
 for(let [hole,name,gal,mass,aliases] of [[1,'Sagittarius A*',milky,4e6,'Sgr A Milky Way black hole Galactic center'],[2,'M87*',galaxies.find(g=>g.m==87),6.5e9,'M87 star Virgo A black hole']]){
  if(!gal)continue
  let rs=2.95325*mass
  register({name,hole,id:'bh:'+hole,dist:gal.dist,pos:gal.pos.clone(),kind:'Supermassive black hole',category:'Black holes',mass,rs,seed:hole===1?621:1452,qso:true,k:8,r:rs/.0769800359,hostGalaxy:gal},aliases)
 }
 for(let [label,ra,dec,red] of qq){
  const [dist,lookback]=cosmology(red)
  let name=label.startsWith('J031343.84')?'J0313−1806':label
  const o=register({name,label,id:'q'+label,red,ra,dec,dist,lookback,pos:vec(ra,dec,LY*dist),kind:'Quasar',category:'Quasars',seed:hash(label),qso:true,k:8,r:AU*1200},label+' '+(name==='TON 618'?'B2 1225+31':'')+' quasar')
  quasars.push(o)
 }
 exos.sort((a,b)=>a.dist-b.dist);galaxies.sort((a,b)=>a.dist-b.dist)
}
