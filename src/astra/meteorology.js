import {Vector3,Matrix3} from 'three'
import {stormTracks,weatherAt,frontPhase} from './circulation.js'
import {clamp} from './catalog.js'

const smooth=(a,b,x)=>{const v=clamp((x-a)/(b-a),0,1);return v*v*(3-2*v)}
const upwind=new Vector3(),east=new Vector3(),north=new Vector3()
const {cos,sin,max,min}=Math

// Independent visual clocks allow hours of cloud advection or weeks of ice
// flow to be inspected without running the ship's integrator at those rates.
export function weatherClock(s,v){
 const dt=s.rate?max(0,v.time-(s.weatherPrev??0)):0
 s.weatherPrev=v.time
 const cinematic=s.motion!=='Real time'&&!s.reduced
 const fast=cinematic&&s.motion==='Time lapse'
 const height=v.clearance*v.obj.r
 const remote=smooth(12,620,height)
 const scale=cinematic?(fast?21:1):0
 const windRate=(3+remote*830)*scale
 s.skyDelta=(s.skyDelta||0)+dt*windRate
 s.iceDelta=(s.iceDelta||0)+dt*scale*.44
 v.skyTime=v.time+s.skyDelta
 v.weatherDay=v.dayNumber+s.skyDelta/86400
 s.vortexTime=(s.vortexTime||0)+dt*(cinematic?(fast?2.2:1):.011)
 v.weatherTime=s.vortexTime
 v.iceDays=(v.dayNumber-9632)+s.iceDelta
 v.tracks=v.obj.k===1&&v.obj.air?stormTracks(v.obj,v.weatherDay):[]
}
export function tracksUniforms(v){
 const positions=new Float32Array(12),strength=new Float32Array(3),shape=new Float32Array(12)
 if(v.clouds){
  for(let i=0;i<min(3,v.tracks.length);i++){
    const t=v.tracks[i]
    if(!t)continue
    t.normal.toArray(positions,i*4)
    positions[i*4+3]=t.radius/v.obj.r
    strength[i]=t.intensity
    shape.set([t.rmw/t.radius,t.peakWind,t.side,(t.spinRate*v.weatherTime)%(2*Math.PI)],i*4)
  }
 }
 return {uStormTracks:positions,uStormPower:strength,uStormShape:shape,
   uSurfaceWind:v.windVector||new Vector3(),
   uWeatherPhase:v.clouds?frontPhase(v.obj,v.weatherDay):[0,0,-1,0],
   uWeatherClock:v.weatherTime,uSkyTime:v.skyTime,uIceDays:v.iceDays}
}

// Use the same storm centre as the orbital cloud field. Exposure and
// wind persist during descent. A scripted event takes local priority.
export function sampleAtmosphere(v){
 const o=v.obj,c=v.climate
 if(!v.clouds||!c||!o.air||o.pressure===0||![1,2,6].includes(o.k))return
 const n=v.eye.clone().normalize()
 east.set(-n.z,0,n.x)
 if(east.lengthSq()<1e-12)east.set(0,0,1)
 east.normalize()
 // Heading is clockwise from increasing latitude (+Y). The local
 // render frame instead uses east/up/south for right-handed positions.
 north.crossVectors(east,n).normalize()
 if(o.k!==1||v.event){
   const trades=Math.abs(n.y)<.49?-1:1
   const bearing=trades*(o.spin<0?-1:1)*Math.PI*.5+.31*sin(n.x*7+n.z*11+(o.seed||0))
   c.gust=c.wind*(1.14+.14*(c.precipitation||0))
   v.windVector=east.clone().multiplyScalar(sin(bearing)).addScaledVector(north,cos(bearing)).multiplyScalar(c.wind)
   return
 }
 const a=weatherAt(o,v.weatherDay,n,v.tracks,v.weatherTime)
 v.forecast=a
 const h=max(0,v.clearance*o.r)
 const weight=1-smooth(8,18,h)
 const power=clamp(a.strength||0,0,1)*weight
 const eye=clamp(a.eye||0,0,1)*weight
 c.temp+=clamp(a.temperatureDelta,-8,5)*weight
 c.cloud=max(c.cloud,a.cloud*weight)*(1-.87*eye)
 c.humidity=max(c.humidity,a.humidity*weight)
 c.wind=(1-power)*max(c.wind,a.wind*weight)+power*a.wind
 c.gust=max(c.wind*1.1,a.gust*weight)
 c.precipitation=max(c.precipitation,a.precipitation*weight)*(1-eye)
 upwind.copy(north).multiplyScalar(cos(a.heading)).addScaledVector(east,sin(a.heading))
 const windVector=v.windVector=upwind.clone().multiplyScalar(c.wind)
 if(!a.storm||power<.004||h>16)return
 // Keep the rendering basis attached to the centre, including when the
 // observer crosses the eye. Pointing toward it would flip all clouds.
 const center=a.storm.normal
 const right=new Vector3(-center.z,0,center.x).projectOnPlane(n).normalize()
 const forward=n.clone().cross(right).normalize()
 const toLocal=new Matrix3().set(right.x,right.y,right.z,n.x,n.y,n.z,forward.x,forward.y,forward.z).multiply(v.local)
 const t=v.time,side=a.storm.side
 const phase=(o.seed%997)*.03141,thunder=c.precipitation>.54?(t+phase)%9.7:-1
 const flash=thunder<0||v.reduced?0:power*.48*Math.exp(-((thunder-1.37)**2)/.047)
 v.storm={kind:'cyclone',t,age:t,windVector,wind:c.wind,bearing:Math.atan2(forward.dot(upwind),right.dot(upwind)),
   power:power*(1-eye)*(.39+.61*c.precipitation),intensity:power,side,squall:c.precipitation,cloud:c.cloud,front:0,pass:a.distance*1000,
   x:cos(a.theta)*a.distance*1000,z:-sin(a.theta)*a.distance*1000,altitude:h*1000,phase,flash,thunder,toLocal,reduced:v.reduced,
   eye:a.eye,eyewall:a.eyewall,rainband:a.rainband,bandPhase:a.phase,rmw:a.storm.rmw*1000,radius:a.storm.radius*1000,
   peakWind:a.storm.peakWind,pressure:a.pressure,gust:c.gust}
}

export function paintTracks(ctx,w,h,v){
 if(!v?.tracks?.length)return
 const tau=2*Math.PI
 ctx.save()
 ctx.font='600 13px Manrope,sans-serif'
 ctx.textAlign='center';ctx.lineWidth=1.8;ctx.shadowColor='#05101e';ctx.shadowBlur=5
 for(const t of v.tracks){
   if(!t||t.intensity<.15)continue
   const y=(.5-t.b/Math.PI)*h
   for(let i=-1;i<=1;i++){
    const x=(t.a/tau+.5+i)*w
    if(x< -65||x>w+65)continue
    ctx.strokeStyle='#82eaff';ctx.fillStyle='#d9f8ff'
    const r=max(13,t.radius/v.obj.r*w/tau),q=cos(t.b)
    ctx.globalAlpha=.55+.45*t.intensity
    ctx.beginPath();ctx.ellipse(x,y,r/q,r,0,0,tau);ctx.stroke()
    ctx.beginPath()
    for(let arm=0;arm<2;arm++){
     for(let j=0;j<43;j++){
      const z=j/42,radial=t.rmw/t.radius+.82*z
      const theta=-3.35*Math.log(.078+radial)+Math.PI*arm+t.spinRate*v.weatherTime
      const size=r*radial
      const px=x+cos(theta)*size/q,py=y-sin(theta)*size*t.side
      if(j===0)ctx.moveTo(px,py);else ctx.lineTo(px,py)
     }
    }
    ctx.stroke();ctx.fillText(t.name,x,y-r-6)
   }
 }
 ctx.restore()
}
