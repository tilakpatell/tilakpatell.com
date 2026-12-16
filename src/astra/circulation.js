// Tropical cyclones are local, finite-lived objects shared between orbit,
// flight and the surface. Coordinates are fixed to the rotating body. Time
// is measured in days from J2000, independent of refresh rate and visit order.
// https://oceanservice.noaa.gov/facts/how-hurricanes-form.html
// https://www.noaa.gov/jetstream/tropical/tropical-cyclone-introduction/tropical-cyclone-structure
import {Vector3} from 'three'
import {baseGround} from './terrain.js'
import {currentAt} from './currents.js'
import {cyclonePhysics,cycloneSlice,cycloneWind,seaLevelPressure} from './cyclone.js'

const {sin,cos,atan2,asin,abs,min,max,exp,sqrt,PI,floor}=Math
const rad=PI/180, tau=2*PI, cache=new WeakMap()
const sat=x=>min(1,max(0,x))
function ramp(a,b,x){const f=sat((x-a)/(b-a));return f*f*(3-2*f)}
const radial=(a,b)=>new Vector3(cos(b)*cos(a),sin(b),cos(b)*sin(a))
const names=['Aster','Beryl','Caspian','Delta','Elan','Fenn','Galena','Halley','Ira','Juno','Kepler','Lux','Mira','Nessa','Odin','Pavo','Rhea','Sable','Tansy','Vesper']
function random(key){
 let x=2166136261
 for(const s of key)x=Math.imul(x^s.charCodeAt(0),16777619)
 return ()=>{
  x=x+0x9e3779b9|0
  let t=Math.imul(x^x>>>16,0x21f0aaad)
  t=Math.imul(t^t>>>15,0x735a2d97)
  return ((t^t>>>15)>>>0)/4294967296
 }
}
// The introductory scene starts partway through three independent tracks.
// Their tracks lie above the same water mask that controls wave rendering.
const referenceDay=9633.139583333334
const intro=[[-46,8,940,'Vesper'],[-105,-17,670,'Nessa'],[133,10,560,'Pavo']]
// Broad offshore ocean corridors, not historical or forecast positions.
const ocean=[[145,13],[-145,14],[-47,15],[69,-14],[85,11],[163,-16],[-117,13],[-165,-12]]
const eligible=o=>o?.k===1&&o.air>0&&(o.pressure??1)>.08&&o.r>0

function position(track,t){
 // Westward motion bends gradually poleward. Curvature is continuous at
 // the antimeridian and the direction is measured east of local north.
 const a=track.a+track.dx*(t-.38*t*t)
 const b=track.b+track.dy*(t+.32*t*t)
 const heading=atan2(track.dx*(1-.76*t)*cos(b),track.dy*(1+.64*t))
 return {a:atan2(sin(a),cos(a)),b,normal:radial(a,b),heading}
}
// (the ground the river network stands on: its valleys end at the sea's level, never under it, so a land-or-sea
// ask needs no network, which costs seconds to build)
function sea(o,n){
 return baseGround(n,1,o.seed,o.r,!!o.map,o.eq||o.temp||0)<=0
}
function birth(o,slot,index,born,duration){
 const earth=o.id==='s3',introductory=o.id==='u1:mw:0:2'&&index===0
 const rand=random(o.id+'/'+o.seed+'/cyclone/'+slot+'/'+index)
 const kelvin=earth?288:o.temp||288
 // Use the terrestrial genesis threshold on Earth. A modest relative
 // offset approximates cooler free tropospheres on simulated worlds.
 const threshold=26.5+max(-1.65,min(0,kelvin-288))
 const mean=born+.5*duration
 const tilt=sin((o.tilt??23.4)*rad)
 const season=sin(tau*(mean/(o.primary?.period||o.period||365.25)-.28))*tilt
 const pick=introductory?intro[slot]:null
 const scale=min(1.43,max(.48,sqrt(o.r/6371)))
 const dx=-(o.spin<0?-1:1)*(pick?2.8:2.8+rand()*5.2)*rad
 const size=pick?pick[2]:min(.15*o.r,(455+rand()*339)*scale)
 const longitude=rand()*tau+slot*tau/3
 for(let i=0;i<(pick?1:20);i++){
  const basin=earth?ocean[(floor(rand()*ocean.length)+slot)%ocean.length]:null
  const a=pick?pick[0]*rad:basin?(basin[0]+(rand()-.5)*8)*rad:
    longitude+(i*.074+rand()*.095)*tau
  const b=pick?pick[1]*rad:basin?(basin[1]+(rand()-.5)*6)*rad:
    (rand()<.5+.44*season?1:-1)*(8.1+rand()*13.8)*rad
  if(!pick&&b*season<-.067)continue
  const dy=Math.sign(b)*(pick?.75:.84+1.89*rand())*rad
  const track={a,b,dx,dy,radius:size}
  const center=radial(a,b)
  if(!sea(o,center))continue
  // Never energize storms on the permanently frozen side of a locked ocean.
  if(o.world?.stellarLock&&center.dot(o.world.substellar)<.23)continue
  const sst=currentAt(o,center,mean).temp
  if(sst<threshold)continue
  let open=true
  for(let j=-5;j<=5;j++){
   if(!j)continue
   const n=position(track,j*.2).normal
   if(!sea(o,n)||currentAt(o,n,mean).temp<threshold-2.1){open=false;break}
  }
  if(!open)continue
  const energy=sat(.55+.31*rand()+.066*(sst-threshold))
  track.thermal=sst-threshold
  track.peak=pick?1-.09*slot:energy
  track.name=pick?pick[3]:names[((index*3+slot+(o.seed|0))%names.length+names.length)%names.length]
  return track
 }
 return null
}

export function stormTracks(o,dayNumber=0){
 if(!eligible(o)||!Number.isFinite(dayNumber))return []
 if(o.id!=='s3'&&((o.temp||288)<276||o.temp>338))return []
 let slots=cache.get(o)
 if(!slots){slots=[];cache.set(o,slots)}
 const storms=[]
 for(let slot=0;slot<3;slot++){
  const duration=[5.3,7.2,6.1][slot]
  const elapsed=(dayNumber-referenceDay)/duration+[.50,.43,.62][slot]
  const index=floor(elapsed),life=elapsed-index
  const born=referenceDay+(index-[.50,.43,.62][slot])*duration
  if(slots[slot]?.index!==index)slots[slot]={index,track:birth(o,slot,index,born,duration)}
  const track=slots[slot].track
  if(!track)continue
  const pos=position(track,life*2-1)
  let intensity=track.peak*ramp(0,.29,life)*(1-ramp(.68,1,life))
  if(intensity<=.002||!sea(o,pos.normal))continue
  // Suppress overlapping circulation cells without changing the remaining
  // tracks' identities or restarting the smaller storm's life cycle.
  for(const prev of storms){
   const d=pos.normal.distanceTo(prev.normal)*o.r/(track.radius+prev.radius)
   intensity*=1-prev.intensity*(1-ramp(.42,1,d))
  }
  if(intensity<=.002)continue
  const model=cyclonePhysics(o,pos.normal.y,intensity,track.thermal)
  const rmw=track.radius*model.rmwFraction
  const d=life*2-1
  const translation=2*o.r*1000*Math.hypot(track.dx*(1-.76*d)*cos(pos.b),track.dy*(1+.64*d))/(duration*86400)
  const peakWind=cycloneWind(model,rmw*1000,rmw*1000).speed+.84*translation
  const spinRate=.065*min(1.44,max(.48,peakWind/56))
  storms.push({...pos,kind:'cyclone',name:track.name,radius:track.radius,
    model,rmw,translation,peakWind,spinRate,side:model.side,
    intensity,age:life*duration,duration,life,slot})
 }
 return storms
}

// A moving, meandering polar front plus tropical convergence. Equirectangular
// wave numbers are integral so the front joins at the prime meridian.
// https://weather.metoffice.gov.uk/learn-about/weather/atmosphere/weather-fronts
export function frontPhase(o,dayNumber){
 // The four advection frequencies share a period of 50 turns. Bound
 // the clock before converting to GPU floats, including at ancient dates.
 const drift=(dayNumber*(o.world?.jet||1)*(o.spin<0?-1:1))%(50*tau)
 const zone=.78*min(1.18,max(.81,abs(o.spin||1)**.13))
 return [drift,((o.seed||0)*.017)%tau,eligible(o)?sat(((o.temp||288)-264)/25):-1,zone]
}
export function weatherAt(o,dayNumber,n,tracks=stormTracks(o,dayNumber),clock=0){
 const out={cloud:0,precipitation:0,humidity:0,temperatureDelta:0,wind:0,heading:0,
   storm:null,distance:Infinity,eye:0,eyewall:0,rainband:0,front:0,strength:0,gust:0,pressure:seaLevelPressure(o)}
 if(!eligible(o)||!n||!Number.isFinite(dayNumber))return out
 const len=Math.hypot(n.x,n.y,n.z)
 if(!len)return out
 const x=n.x/len,y=n.y/len,z=n.z/len,a=atan2(z,x),b=asin(max(-1,min(1,y)))
 const [drift,seed,warm,zone]=frontPhase(o,dayNumber)
 const phase=5*a-.94*drift+seed+Math.sign(b)*1.61
 const side=abs(b)-zone-.155*sin(phase)-.037*sin(3*phase+.32*drift)
 const front=exp(-((side/.084)**2))*(.66+.34*sin(phase-.79))
 const convergence=exp(-(((b-.092*sin(2*a+.16*drift))/.106)**2))
 const plume=convergence*warm*(.63+.37*sin(4*a+.58*drift))
 out.front=front
 out.cloud=sat(.83*front+.56*plume)
 out.precipitation=sat(.73*ramp(.39,.92,front)+.36*ramp(.38,.99,plume))
 out.temperatureDelta=-3.3*front+.78*plume
 out.humidity=.46+.36*front+.36*plume
 out.wind=(2.4+10.6*front+4.1*plume)*(o.world?.jet||1)
 out.heading=(abs(b)<.51?-1:1)*(o.spin<0?-1:1)*PI*.5+.37*sin(phase)
 for(const storm of tracks){
  const c=storm.normal
  const distance=Math.hypot(x-c.x,y-c.y,z-c.z)*o.r
  const r=distance/storm.radius,influence=storm.intensity*(1-ramp(.72,1.25,r))
  if(influence<=0||influence<=out.strength)continue
  const h=Math.hypot(c.x,c.z)||1
  const east=(z*c.x-x*c.z)/h,north=y*h-c.y*(x*c.x+z*c.z)/h
  const model=storm.model||cyclonePhysics(o,c.y,storm.intensity)
  const rmw=storm.rmw||storm.radius*model.rmwFraction
  const phase=clock*(storm.spinRate||.065)
  const profile=cycloneSlice(model,east,north,distance*1000,rmw*1000,storm.radius*1000,phase,storm.translation,storm.heading)
  const {eye,eyewall,rainband,rain,theta}=profile
  const mix=(a,b)=>a+(b-a)*influence
  Object.assign(out,{storm,distance,eye,eyewall,rainband,theta,phase,strength:influence,pressure:profile.pressure})
  out.cloud=mix(out.cloud,sat(.31+.61*rain+.56*(1-ramp(.1,.43,r)))*(1-eye))
  out.humidity=mix(out.humidity,.81+.17*rain-.13*eye)
  out.temperatureDelta=mix(out.temperatureDelta,2.4*eye-4.6*rain)
  out.precipitation=mix(out.precipitation,rain)
  // Pressure already carries the growth envelope. Blend velocity
  // components instead of wrapping abruptly across north or the edge.
  const flow=ramp(0,.39,storm.intensity)*(1-ramp(.63,1.25,r))
  const vx=sin(out.heading)*out.wind*(1-flow)+sin(profile.heading)*profile.wind*flow
  const vy=cos(out.heading)*out.wind*(1-flow)+cos(profile.heading)*profile.wind*flow
  out.wind=Math.hypot(vx,vy)
  out.heading=atan2(vx,vy)
 }
 out.gust=out.wind*(1.11+.11*out.precipitation+.07*out.eyewall+.06*out.front)
 return out
}
