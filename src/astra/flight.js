import {Vector3 as V,Quaternion as Q,Matrix3,Matrix4,Vector2} from 'three'
import {solar,sun,AU,LY,frame,clamp,rad,milky,galactic,J2000,DAY,updateExoplanets} from './catalog.js'
import {updateGenerated} from './generate.js'
import {ensureSystem} from './expedition.js'
import {tides} from './tides.js'
import {terrainHeight,inlandWater} from './terrain.js'
const vec=(x,y,z)=>new V(x,y,z)
const X=vec(1,0,0),Y=vec(0,1,0),Z=vec(0,0,1)
const basisAt=(o,d)=>!o.gal&&!o.qso?frame(o,d):o===milky?new Matrix3().set(1,0,0,0,1,0,0,0,-1).premultiply(galactic):new Matrix3().set(1,0,0,0,1,0,0,0,-1)
const position=o=>o.localPos||o.pos
const family=o=>o.i!=null?solar:(o.star||o).bodies||((o.star||o).planets?[o.star||o,...(o.star||o).planets]:[o])
const sameFamily=(a,b)=>a.i!=null&&b.i!=null||(a.archiveHost||a.star||a).id===(b.archiveHost||b.star||b).id
const realm=o=>o.realm||o.galaxy?.realm||o.star?.galaxy?.realm||0
const crossesRealm=(from,to)=>realm(from)!==realm(to)
function updateBody(o,day){
 if(o.gal||o.qso||o.i!=null)return
 if(o.generated&&(o.star||o).bodies)updateGenerated(o.star||o,day)
 else updateExoplanets(o,day)
}
function separation(from,to){
 const at=sameFamily(from,to)?position:o=>o.pos
 return at(to).clone().sub(at(from))
}
const floor=o=>o.gal?o.r*.001:o.qso?o.r*.34:o.k===7?o.r*.02:[3,4,5].includes(o.k)?o.r*.0005:.001
const radius=o=>o.gal||o.qso?0:o.r
const mu=o=>o.gal||o.qso?0:o.g?o.r*o.r*.001*o.g:o.k===7?1.3271244e11*(o.stellarMass||Math.pow(o.r/sun.r,1.2)):398600.44*(o.m||Math.pow(o.r/6371,2.1))
const smooth=x=>x*x*(3-2*x)
const ease=x=>smooth(clamp(x,0,1))
const qView=view=>{let m=new Matrix4().setFromMatrix3(view);for(let i=8;i<11;i++)m.elements[i]*=-1;return new Q().setFromRotationMatrix(m).normalize()}
const aim=(direction,top)=>new Q().setFromRotationMatrix(new Matrix4().lookAt(new V(),direction,top)).normalize()
const blend=(dt,speed)=>1-Math.exp(-speed*dt)
const radial=(a,b)=>vec(Math.cos(a)*Math.cos(b),Math.sin(b),Math.sin(a)*Math.cos(b))
export function flightController(app,keys,lightVector){
 const s=app.state
 let p=null
 const notify=t=>app.notify?.(t)
 const controls=new Set()
 function body(o){s.o=o;if(o.map)app.view.texture(o.map);app.changed?.()}
 function launch(o=s.o){
  o=ensureSystem(o)
  if(s.flying&&s.o===o)return
  if(o!==s.o||s.map){app.nav.select(o,null,true);s.last=null}
  if(s.jump)app.nav.stop()
  if(!s.last||s.last.obj!==o||Math.abs(s.last.clearance*o.r-s.h)>.00001)app.nav.tick(0)
  const last=s.last?.obj===s.o&&Math.abs(s.last.clearance*s.o.r-s.h)<.00001?s.last:null
  const d=(s.date-Date.UTC(2000,0,1,12))/86400000,b=basisAt(o,d)
  const up=radial(s.a,s.b).applyMatrix3(b)
  const r=last?last.eye.clone().applyMatrix3(last.local.clone().transpose()).multiplyScalar(o.r):up.clone().multiplyScalar(radius(o)+s.h)
  const nose=last?qView(last.view):aim(up.clone().negate(),Y)
  p={r,q:nose,vel:new V(),rate:new V(),dx:0,dy:0,assist:true,cruise:false,boost:false,trim:1,bank:0,thrust:0,speed:0,forward:0,yaw:0,pitch:0,roll:0,route:null,land:false,turnTo:null,clock:0,view:true,warp:0,heat:0,contact:null,air:0}
  // Observation views look just below the horizon. Reserve one assisted
  // takeoff from the surface so the first forward input clears the ground.
  p.lowLaunch=s.h<.008&&[0,1,2,6].includes(o.k)
  Object.assign(s,{flying:true,craft:true,pilot:p,free:true,map:false,dive:false,spin:false,offset:0,jump:null})
  if(s.rate>1)app.setRate(1)
  app.changed?.();app.sound.chime()
 }
 // Keep the v1 location block usable by earlier builds. A route or a
 // landing is restored in a hover, never at a transfer's peak velocity.
 function snapshot(){
  if(!p||!s.flying)return null
  return {q:p.q.toArray(),velocity:p.route||p.land?[0,0,0]:p.vel.toArray(),assist:p.assist,
   camera:p.view,trim:p.trim,contact:p.contact}
 }
 function resume(data){
  const finite=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite)
  if(!finite(data?.q,4)||!finite(data.velocity,3)||s.map)return
  app.nav.tick(0)
  launch()
  p.q.fromArray(data.q).normalize();p.vel.fromArray(data.velocity)
  p.assist=data.assist!==false
  p.view=data.camera!==false
  p.trim=clamp(Number(data.trim)||1,.015625,64)
  const c=data.contact
  if(c&&s.h<.0012&&[c.impactV,c.sideways,c.a,c.b].every(Number.isFinite)){
   p.contact={...c,time:-10};p.vel.setScalar(0)
  }
  s.craft=p.view&&!p.contact
  app.changed?.()
 }
 function leave(){
  if(!p)return
  p=null;controls.clear();keys.clear()
  Object.assign(s,{pilot:null,flying:false,craft:false,free:false,heading:0,look:0,ta:s.a,tb:s.b,th:s.h})
  app.changed?.()
 }
 function brake(){
  if(!p)return
  p.route=null;p.land=false;p.cruise=false;p.assist=true;p.vel.setScalar(0);p.rate.setScalar(0);p.turnTo=null;p.dx=p.dy=0
 }
 function level(orbit=false){
  if(!p)return
  const up=p.r.clone().normalize(),nose=vec(0,0,-1).applyQuaternion(p.q).projectOnPlane(up)
  if(nose.length()<.03)nose.copy(Y).applyQuaternion(p.q).projectOnPlane(up)
  nose.normalize()
  brake();p.turnTo=aim(nose,up)
  if(orbit&&mu(s.o)>0){
   if(s.h<Math.min(.01*s.o.r,100)){notify('Climb higher before entering orbit');return}
   p.vel.copy(nose).multiplyScalar(Math.sqrt(mu(s.o)/p.r.length()))
   p.assist=false
   notify('Circular velocity set · Gravity on')
  }
 }
 function recover(orbit=false){
  if(!p)return
  const o=s.o
  if(orbit){leave();app.nav.select(o);return}
  brake()
  p.contact=null
  p.r.setLength(p.r.length()+Math.max(0,.18-s.h))
  level()
  p.view=s.craft=true
  keys.clear();controls.clear()
  app.changed?.()
 }
 function land(){
  if(!p||s.o.gal||s.o.qso)return
  if(p.contact?.crash){recover();return}
  if(p.land){brake();return}
  brake();p.land=p.contact||s.h<.0011?'up':'down'
  p.contact=null
  s.craft=p.view
 }
 function course(to){
  to=ensureSystem(to)
  if(!p||!to||!(to.r>0)||!to.pos)return false
  if(p.contact?.crash){notify('Recover before setting a course');return false}
  p.contact=null;s.craft=p.view
  if(to.id===s.o.id){level();return false}
  brake()
  controls.clear();keys.clear()
  const from=s.o,day=(s.date-J2000)/DAY
  updateBody(to,day)
  if(to.map)app.view.texture(to.map)
  const start=p.r.clone(),line=separation(from,to),distance=start.distanceTo(line)
  const deep=!sameFamily(from,to)
  const duration=deep?clamp(9.5+Math.log10(1+distance/LY)*.67,9.5,16.5):
    clamp(5.8+Math.log10(Math.max(1,distance/to.r)),6,13)
  const path=line.lengthSq()?line.normalize():start.clone().normalize()
  const axis=(Math.abs(path.y)<.85?Y:X).clone().projectOnPlane(path).normalize()
  const side=path.clone().cross(axis)
  const apex=axis.addScaledVector(side,.42).normalize()
  if(apex.dot(start)<-.45)apex.negate()
  const startDir=start.clone().normalize(),first=p.q.clone()
  const mid=aim(apex.clone().negate(),path)
  p.route={from,to,start,first,mid,apex,startDir,distance,duration,deep,realm:crossesRealm(from,to),t:0,phase:'Departing'}
  if(radius(from)&&s.h<from.r*.16){
    p.route.surfaceDir=startDir.clone().applyMatrix3(basisAt(from,day).transpose())
    p.route.previousDir=startDir.clone()
    p.route.lift=Math.max(.008,s.h)
  }
  if(s.rate>1)app.setRate?.(1)
  app.sound.chime()
  return true
 }
 function distanceTo(to){
  if(!p||!to?.pos)return 0
  updateBody(to,(s.date-J2000)/DAY)
  return separation(s.o,to).sub(p.r).length()
 }
 function adjust(x){if(p)p.trim=clamp(p.trim*Math.exp(x),.015625,64)}
 function toggle(k){
  if(!p)return false
  if(p.contact?.crash){
   if(k==='r')recover()
   return ['r',' ','f','o','j','t','u','c'].includes(k)
  }
  if(k===' '){brake();return true}
  if(k==='c'){p.view=!p.view;s.craft=p.view;app.changed?.();return true}
  if(k==='r'){level();return true}
  if(k==='o'){level(true);return true}
  if(k==='f'){if(p.route)brake();p.land=false;p.assist=!p.assist;notify(p.assist?'Flight assist enabled':'Inertial flight · Gravity on');return true}
  if(k==='t'){if(p.route)brake();p.land=false;p.cruise=!p.cruise;return true}
  if(k==='j'){app.open('course');return true}
  if(k==='u'){land();return true}
  if(k==='+'||k==='='||k==='-'){adjust(k==='-'?-.5:.5);return true}
  return false
 }
 function steer(x,y){if(p){p.dx+=x;p.dy+=y;p.turnTo=null}}
 function guided(dt,day){
  const a=p.route,{from,to}=a
  a.t=Math.min(1,a.t+dt/a.duration)
  updateBody(s.o===from?to:from,day)
  const t=a.t,depart=t<.5,stage=depart?from:to,L=separation(from,to)
  a.phase=t<.27?'Departing':t<.71?'Transit':'Approach'
  // A fresh target-relative approach each frame avoids subtraction of
  // astronomical coordinates when resolving the final few kilometres.
  const basis=basisAt(to,day),north=Y.clone().applyMatrix3(basis)
  const light=lightVector(to,day)
  const arrival=to.gal||to.qso?radial(to.qso?.6:to.nebula?Math.PI/2:1.17,
    to.qso?.24:to.nebula?.13:-Math.acos(clamp(to.ratio??.55,0,1))*.69-.04).applyMatrix3(basis):
    light.clone().applyAxisAngle(north,.72).addScaledVector(north,.26).normalize()
  if(!arrival.lengthSq())arrival.copy(X)
  const distance=(to.rings||to.i===6?6.6:to.nebula?2.56:to.gal?2.83:to.hole===1?2:to.qso?3.23:3.55)
    *to.r*Math.max(1,1.06*innerHeight/innerWidth)
  const start=depart?a.start.length():distance
  const span=Math.max(L.length()*.57,a.start.length()*1.2,distance*1.2)
  const leg=ease((depart?t:1-t)/.418)
  const lifting=depart&&a.surfaceDir
  // At landscape scale, ease the climb relative to ground clearance.
  // Exponentiating an entire planetary radius jumps kilometres on the
  // first frame. Follow the rotating launch point until clear of relief.
  const scale=lifting?a.lift:start
  const logRise=Math.log1p((span-start)/scale)
  const rise=scale*Math.expm1(leg*logRise)
  const r=start+rise
  const begin=lifting?Math.min(.62,Math.log1p(from.r*.008/scale)/logRise):0
  const turn=.17+.072*ease((begin-.34)/.28)
  const u=depart?ease((t-turn)/(.418-turn)):ease((leg-.13)/.87)
  let dir=depart?a.startDir:arrival
  if(lifting){
    dir=a.surfaceDir.clone().applyMatrix3(basisAt(from,day))
    dir.lerp(a.startDir,ease(rise/(from.r*.075))).normalize()
  }
  const rotate=new Q().setFromUnitVectors(dir,a.apex)
  const next=dir.clone().applyQuaternion(new Q().slerp(rotate,u)).multiplyScalar(r)
  const cross=ease((t-.38)/.24)
  next.addScaledVector(L,depart?cross:cross-1)
  const prev=p.r.clone()
  if(lifting){
    prev.applyQuaternion(new Q().setFromUnitVectors(a.previousDir,dir))
    a.previousDir.copy(dir)
  }
  if(stage!==s.o)prev.sub(L)
  p.vel.copy(next).sub(prev).multiplyScalar(1/Math.max(.00001,dt))
  const final=aim(arrival.clone().negate(),north)
  if(depart){
    const into=aim(a.startDir.clone().negate(),Math.abs(a.startDir.y)>.98?Z:Y)
    // Finish the pitch to the departure body before changing the roll
    // reference. Blending both at once can cross a quaternion antipode.
    if(t<.17)p.q.copy(a.first).slerp(into,ease(t/.17))
    else p.q.copy(into).slerp(a.mid,u)
  } else p.q.copy(final).slerp(a.mid,u)
  p.r.copy(next)
  if(stage!==s.o)body(stage)
  if(t>=1){brake();notify('Arrived at '+to.name)}
 }
 function tick(dt,day,time){
  if(!p)return
  if(s.panel||document.hidden)dt=0
  p.clock+=dt
  const down=k=>+(keys.has(k)||controls.has(k)),axis=(a,b)=>down(a)-down(b)
  const boost=!!(down('ShiftLeft')||down('ShiftRight'))
  const strafe=axis('KeyD','KeyA'),rise=axis('KeyE','KeyQ'),forward=axis('KeyW','KeyS')
  const ax=axis('ArrowUp','ArrowDown'),ay=axis('ArrowRight','ArrowLeft'),az=axis('KeyZ','KeyX')
  const moving=strafe||rise||forward||ax||ay||az||Math.abs(p.dx)+Math.abs(p.dy)>.002
  if(p.contact&&!p.contact.crash&&rise>0){p.contact=null;s.craft=p.view}
  if(moving&&p.route){
    const {dx,dy}=p
    brake()
    p.dx=dx;p.dy=dy
  }
  if(moving)p.land=false
  if(forward<0)p.cruise=false
  if(down('Space'))brake()
  const o=s.o,gm=mu(o),up=p.r.clone().normalize()
  let basis=basisAt(o,day)
  const k=blend(dt,11),smoothing=blend(dt,14)
  p.rate.lerp(vec(ax,ay,az),k)
  let y=-p.rate.y*dt*1.3-p.dx*smoothing,x=p.rate.x*dt*1.1-p.dy*smoothing,z=p.rate.z*dt*1.58
  p.dx*=1-smoothing;p.dy*=1-smoothing
  p.yaw=clamp(-y/Math.max(.001,dt),-1,1);p.roll=p.rate.z;p.pitch=clamp(x/Math.max(.001,dt),-1,1)
  p.bank+=((-.24*p.yaw-.16*strafe+.21*p.roll)-p.bank)*blend(dt,5)
  p.boost=boost;p.forward=forward||(p.cruise?1:0)
  p.q.multiply(new Q().setFromAxisAngle(Y,y)).multiply(new Q().setFromAxisAngle(X,x)).multiply(new Q().setFromAxisAngle(Z,z)).normalize()
  if(ax||ay||az)p.turnTo=null
  if(p.turnTo){p.q.slerp(p.turnTo,blend(dt,5.5));if(p.q.angleTo(p.turnTo)<.001)p.turnTo=null}
  const input=vec(strafe,0,-p.forward).applyQuaternion(p.q).addScaledVector(up,rise).clampLength(0,1)
  const h=s.h
  const canTouch=[0,1,2,6].includes(o.k)&&!o.gal&&!o.qso
  if(h>=.008||!p.assist||p.land||p.route||p.contact||rise<0||ax<0)p.lowLaunch=false
  const lifting=p.lowLaunch&&dt>0&&(strafe||p.forward)&&rise===0
  if(lifting){
    const vertical=input.dot(up)
    if(vertical<.21)input.addScaledVector(up,.21-vertical).normalize()
    if(!p.launched&&p.forward>0){
      const nose=vec(0,0,-1).applyQuaternion(p.q)
      const pitch=nose.dot(up)
      if(pitch<.06&&pitch>-.24&&!ax&&!ay&&!p.dx&&!p.dy)
        p.turnTo=aim(nose.projectOnPlane(up).normalize().addScaledVector(up,.08),up)
      p.launched=true
    }
  }
  const column=o.air>0?(o.scaleHeight||o.air*o.r*.1):0
  const density=column>0?Math.min(20,o.atmosphericDensity||((o.i===4)?.02:1.22))*Math.exp(-Math.max(p.r.length()-radius(o),0)/column):0
  p.air=density
  const climate=s.last?.obj===o?s.last.climate:null
  // Air-relative motion in the rotating atmosphere. The wind vector
  // shares the seasonal trade-wind belt used by the weather model.
  const flow=new V()
  if(climate&&density>0){
   const pole=Y.clone().applyMatrix3(basis)
   const latitude=Math.abs(pole.dot(up))
   const east=pole.cross(up).normalize()
   const gust=.21*Math.sin(.89*time)+.14*Math.sin(2.54*time+.8)
   const turbulence=climate.precipitation*(.43*Math.sin(5.1*time)+.31*Math.cos(3.67*time))
   const jet=climate.wind*.001*Math.exp(-Math.max(0,h)/Math.max(column,1))
   flow.copy(east).multiplyScalar(jet*(2*clamp((latitude-.42)/.3,0,1)-1+gust))
     .addScaledVector(up,jet*turbulence*.31)
   if(s.last?.obj===o&&s.last.storm?.windVector)flow.lerp(s.last.storm.windVector.clone().applyMatrix3(basis).multiplyScalar(.001*Math.exp(-Math.max(0,h)/Math.max(column,1))),s.last.storm.intensity)
   if(!p.assist&&o.spin)flow.addScaledVector(east,2*Math.PI*p.r.length()/(o.spin*86400)*Math.sqrt(Math.max(0,1-latitude*latitude)))
  }
  const relativeSpeed=p.vel.distanceTo(flow)
  p.dynamicPressure=.5*density*(relativeSpeed*1000)**2
  const heating=Math.min(1,Math.sqrt(density)*Math.pow(relativeSpeed/5.8,3))
  p.heat+=((p.route||p.contact?0:heating)-p.heat)*blend(dt,4)
  let touchdown=false,guideHeight=null
  const wasLanding=p.land==='down'
  const fast=clamp((Math.max(h,.001)*.50+.018+Math.sqrt(Math.max(0,h))*.071)*s.speed*p.trim*(boost?5:1),.0005,1.5e10*LY)
  p.limit=fast
  if(p.contact){
    p.r.copy(radial(p.contact.a,p.contact.b)).applyMatrix3(basis).multiplyScalar(p.r.length())
    p.vel.setScalar(0);p.forward=0;p.boost=false;p.cruise=false
  }else if(p.route&&dt)guided(dt,day)
  else if(p.land){
    let target=p.land==='up'?2.53*o.r:floor(o)
    let next=Math.max(floor(o),h*Math.exp(clamp(Math.log(target/h),-2.25*dt,2.25*dt)))
    if(wasLanding&&canTouch&&h<.012)next=Math.max(target,h-Math.min(.004,.001+1.5*(h-target))*dt)
    if(Math.abs(next-target)<(wasLanding&&canTouch?1.e-10:.00001)){next=target;p.land=false;touchdown=wasLanding&&canTouch}
    p.vel.copy(up).multiplyScalar((next-h)/Math.max(dt,.00001))
    guideHeight=next
    p.r.copy(radial(s.a,s.b)).applyMatrix3(basis).multiplyScalar(radius(o)+next)
    const tangent=vec(0,0,-1).applyQuaternion(p.q).projectOnPlane(up)
    if(tangent.length()<.001)tangent.copy(Y).applyQuaternion(p.q).projectOnPlane(up)
    const elevation=clamp(1.35*Math.pow(next/o.r,.29),.045,1.55)
    const targetQ=aim(tangent.normalize().multiplyScalar(Math.cos(elevation)).addScaledVector(up,-Math.sin(elevation)),up)
    p.q.slerp(targetQ,blend(dt,5))
    if(!p.land&&!touchdown)p.vel.setScalar(0)
  }else if(dt>0){
    if(p.assist){
     input.multiplyScalar(fast/(1+.3*density))
     if(input.lengthSq()>0)input.addScaledVector(flow,.18*clamp(density,0,1))
     p.vel.lerp(input,blend(dt,down('Space')?28:6.8))
     if(p.vel.length()<1e-7)p.vel.setScalar(0)
     p.vel.clampLength(0,fast*1.62)
     p.r.addScaledVector(p.vel,dt)
     // Match the rotating surface at low altitude while assisted.
     if(h<o.r*.05&&s.rate&&o.spin){
      let axis=Y.clone().applyMatrix3(basis),angle=2*Math.PI*dt/(o.spin*86400)*clamp(1-h/(o.r*.05),0,1)
      p.r.applyAxisAngle(axis,angle);p.vel.applyAxisAngle(axis,angle);p.q.premultiply(new Q().setFromAxisAngle(axis,angle))
     }
    }else{
     // Inertial mode in km and seconds. Kick-drift-kick central gravity.
     p.vel.addScaledVector(input,dt*fast*1.7)
     p.vel.addScaledVector(p.r,-.5*dt*gm/Math.max(1.e-20,p.r.length()**3))
     // Midpoint density, then exact velocity and displacement under
     // constant quadratic drag. log1p stays accurate near a vacuum.
     if(density>1.e-14){
      const middle=density*Math.exp(clamp(-.5*dt*p.vel.dot(up)/column,-3,3))
      p.vel.sub(flow)
      const drag=.43*middle*p.vel.length()*dt
      p.r.addScaledVector(flow,dt).addScaledVector(p.vel,dt*(drag>0?Math.log1p(drag)/drag:1))
      p.vel.multiplyScalar(1/(1+drag)).add(flow)
     }else p.r.addScaledVector(p.vel,dt)
     p.vel.addScaledVector(p.r,-.5*dt*gm/Math.max(1.e-20,p.r.length()**3))
    }
    // After a guided arrival the ship is stationary in the chosen
    // reference frame. A nearby satellite must not steal the selection.
    if(p.vel.lengthSq()>1e-12&&p.r.length()>o.r*1.6){
     let best=o,dist=p.r.length()-.9*radius(o)
     const point=p.r.clone().add(position(o))
     for(const c of family(o)){
      if(c===o)continue
      let d=point.distanceTo(position(c))-.9*c.r
      if(d<dist*.77){dist=d;best=c}
     }
     if(best!==o){p.r.copy(point).sub(position(best));body(best)}
    }
  }
  const obj=s.o
  basis=basisAt(obj,day)
  if(!Number.isFinite(p.r.length())||p.r.length()<1e-12){p.r.copy(up).multiplyScalar(radius(obj)+floor(obj));brake()}
  const local=basis.clone().transpose(),normal=p.r.clone().normalize(),n=normal.clone().applyMatrix3(local)
  const base=radius(obj)
  const water=tides(obj,n,local,lightVector(obj,day))
  let elevation=base&&p.r.length()<base*1.18?terrainHeight(n,obj.k,obj.seed,obj.r,!!obj.map,obj.eq||obj.temp||0,water.level)*obj.r*(1-smooth(clamp((p.r.length()/base-1.07)/.11,0,1))):0
  const limit=base+elevation+floor(obj)
  if(lifting&&p.r.length()<limit+.00001)p.r.setLength(limit+.00001)
  if(guideHeight!=null)p.r.setLength(base+elevation+guideHeight)
  if(p.contact)p.r.setLength(limit)
  const impactV=Math.max(0,-p.vel.dot(normal)*1000)
  const sideways=p.vel.clone().projectOnPlane(normal).length()*1000
  if(canTouch&&!p.contact&&!p.route&&(touchdown||p.r.length()<=limit+.0000001&&(impactV>.08||sideways>14||!p.assist))){
   const crash=!wasLanding&&(impactV>6||sideways>14)
   p.contact={crash,impactV,sideways,time:p.clock,a:Math.atan2(n.z,n.x),b:Math.asin(clamp(n.y,-1,1)),sea:obj.k===1&&(elevation<=Math.max(.00004,water.level*.001+.00003)||inlandWater({obj,eye:n})?.edge<0)}
   keys.clear();controls.clear()
   level();p.r.setLength(limit)
   s.craft=false;app.sound.chime()
  }
  if(p.r.length()<limit){
   p.r.copy(normal).multiplyScalar(limit)
   const inward=p.vel.dot(normal)
   if(inward<0)p.vel.addScaledVector(normal,-inward)
   if(!p.assist){brake();notify('Surface reached · Flight assist engaged')}
  }
  if(p.r.length()>102e9*LY){p.r.setLength(102e9*LY);brake()}
  s.a=s.ta=Math.atan2(n.z,n.x);s.b=s.tb=Math.asin(clamp(n.y,-1,1));s.h=s.th=Math.max(floor(obj),p.r.length()-base-elevation)
  const light=lightVector(obj,day)
  const view=new Matrix3().setFromMatrix4(new Matrix4().makeRotationFromQuaternion(p.q))
  for(let i=6;i<9;i++)view.elements[i]*=-1
  p.speed=p.vel.length()
  p.vertical=p.vel.dot(normal);p.gravity=mu(obj)/Math.max(1e-12,p.r.lengthSq())*1000
  p.nose=vec(0,0,-1).applyQuaternion(p.q)
  p.incline=Math.asin(clamp(p.nose.dot(normal),-1,1))/rad
  let north=Y.clone().applyMatrix3(basis).projectOnPlane(normal).normalize()
  p.heading=(Math.atan2(p.nose.dot(north.clone().cross(normal)),p.nose.dot(north))/rad+360)%360
  let thrust=p.route||p.land||boost ? 1 : (input.lengthSq()>.0000001||forward||strafe||rise||p.cruise ? .66 : 0)
  if(p.contact)thrust=0
  p.thrust+=(thrust-p.thrust)*blend(dt,7)
  p.warp+=((p.route?Math.min(1,p.speed/500000):boost?Math.min(1,p.speed/800):0)-p.warp)*blend(dt,5)
  const w=innerWidth,hgt=innerHeight,scale=Math.tan((s.fov+(s.reduced?0:p.warp*9))*rad*.5)
  const v={w,water,tide:water.level,h:hgt,dayNumber:day,time,dt,pos:obj.pos.clone().add(p.r),obj,eye:p.r.clone().applyMatrix3(local).multiplyScalar(1/obj.r),local,view,light,
   scale:new Vector2(scale*w/hgt,scale),shift:0,clearance:s.h/obj.r,quality:s.quality,starPower:s.stars,clouds:s.clouds,dpr:s.dpr,exposure:s.exposure,
   pilot:p,flying:true,craft:s.craft,bank:p.bank,thrust:p.thrust,day:clamp(normal.dot(light)*1.4+.5,0,1)}
  if(obj.localPos)v.cameraSystem=obj.localPos.clone().add(p.r)
  s.last=v
  return v
 }
 return {tick,launch,leave,snapshot,resume,recover,steer,controls,adjust,toggle,brake,course,distanceTo,crossesRealm,land,level,family}
}
