import {ensureSystem} from './expedition.js'
import {tides} from './tides.js'
import {flightController} from './flight.js'
import {planTransfer,transferView} from './transfer.js'
import {updateGenerated} from './generate.js'
import {Vector3 as V,Vector2,Matrix3,Matrix4} from 'three'
import {exoOrbit,updateExoplanets,galactic,milky,all,solar,stars,galaxies,frame,orbit,earth,sun,rad,clamp,updateSolar,J2000,DAY,AU,LY,vec} from './catalog.js'
import {terrainHeight} from './terrain.js'
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x)}
export const startDate=Date.UTC(2026,4,17,15,21)
export const speed=[0,1,60,3600,86400,604800,2592000]
const axisY=new V(0,1,0),zero=new V()
const radial=(a,b)=>new V(Math.cos(a)*Math.cos(b),Math.sin(b),Math.sin(a)*Math.cos(b))
const spinRate=o=>360*rad/(o.spin||20)
const mat=(x,y,z)=>new Matrix3().setFromMatrix4(new Matrix4().makeBasis(x,y,z))
export function minAlt(o){
 return o.qso?o.r*.34:o.gal?o.r*.001:o.k===7?o.r*.02:[3,4,5].includes(o.k)?o.r*.0005:.001
}
export function canLand(o){return !o.gal&&[0,1,2,6].includes(o.k)}
function lightVector(o,day){
 if(o.i!==undefined&&o.i)return o.pos.clone().normalize().negate()
 if(o.generated&&o.star)return o.localPos.clone().normalize().negate()
 if(o.star)return exoOrbit(o,day).normalize().negate()
 return vec(175,22)
}
function viewDefault(o,day,aspect){
 let light=lightVector(o,day).applyMatrix3(frame(o,day).transpose())
 let a=Math.atan2(light.z,light.x)+1.04,b=.265
 if(o===earth){a=17*rad;b=20*rad}
 if(o.i===6||o.rings)b=.41
 if(o.qso){a=.6;b=o.hole===2?.27:.235}
 if(o.gal){a=1.17;b=-Math.acos(o.ratio)*.69-.04}
 if(o.primary){const home=o.primary.localPos.clone().sub(o.localPos).normalize().applyMatrix3(frame(o,day).transpose())
   a=Math.atan2(-home.z,-home.x)-.375;b=clamp(Math.asin(clamp(-home.y,-1,1))+.217,-1.465,1.465)
   if(radial(a,b).dot(light)<-.45){a=Math.atan2(light.z,light.x)+.95;b=.265}
 }
 if(o.i===9){a=.54+Math.atan2(light.z,light.x);b=.18}
 if(o.nebula){a=Math.PI/2;b=.13}
 let r=o.i===6||o.rings?6.45:o.nebula?2.56:o.gal?2.83:o.hole===1?2:o.hole===2?2.92:o.qso?3.23:3.53
 if(aspect<1.25)r*=Math.max(1,1.06/aspect)
 return {a,b,h:(o.gal||o.qso?r:r-1)*o.r}
}
export function makeNav(app){
 const {canvas,state:s,view}=app,keys=new Set()
 const flight=app.flight=flightController(app,keys,lightVector)
 let w=innerWidth,h=innerHeight,drag=null,pointers=new Map(),stretch=0,t=0,turn=0,thrust=0
 const mode=()=>s.map||s.h>Math.max(s.o.r*14,AU*.008)
 function reset(o=s.o,preset=null){
  o=ensureSystem(o)
  if(s.flying)flight.leave()
  updateSolar((s.date-J2000)/DAY)
  if(o.generated&&!o.nebula)updateGenerated(o.star||o,(s.date-J2000)/DAY)
  const d=preset||viewDefault(o,(s.date-J2000)/DAY,w/h)
  Object.assign(s,{o,a:d.a,b:d.b,h:d.h,ta:d.a,tb:d.b,th:d.h,heading:d.heading||0,look:d.look||0,map:!!d.map,free:!!d.free,aim:0})
  if(o.map)view.texture(o.map)
 }
 function select(o,preset,immediate=false){
  o=ensureSystem(o)
  if(!o)return
  if(s.flying){
    if(!preset&&!immediate){flight.course(o);return}
    flight.leave()
  }
  if(o.id!==s.o.id)app.sound.chime()
  s.dive=false
  if(o.map)view.texture(o.map)
  if((immediate||s.reduced)&&view.terrainReady===false&&preset&&!preset.map&&preset.h<.48*o.r&&[0,1,2,6].includes(o.k)){
   s.jump={o,preset,start:s.h,t:0,queued:true};app.changed?.();return
  }
  if(immediate||s.reduced){s.jump=null;reset(o,preset);app.changed?.();return}
  const route=s.rate<=3?planTransfer(s,o,preset):null
  s.jump={o,preset,t:0,start:s.h,old:s.o,changed:false,route}
  app.changed?.()
 }
 function atlas(level=0){
  let o=level===0?sun:level===1?sun:level===2?all.get('mw'):sun
  let distance=[20*AU,21*LY,143000*LY,8.6e8*LY,64e9*LY][level]
  select(o,{a:1.7,b:level===0?.98:.4,h:distance,map:true})
 }
 function zoom(dx){
  if(s.flying){flight.adjust(-dx);return}
  if(s.jump)return
  s.th=clamp(s.th*Math.exp(dx),minAlt(s.o),102e9*LY)
  if(s.map&&s.th<s.o.r*(s.o.gal?2.1:8)){s.map=false;app.changed?.()}
 }
 function descend(){
  if(s.flying){flight.land();return}
  s.map=false;s.free=false;s.look=0;s.heading=0
  if(s.h<.03*s.o.r){select(s.o);return}
  s.th=minAlt(s.o);s.dive=true
 }
 function stop(){if(s.jump?.route){let target=s.o;s.jump=null;reset(target);app.changed?.();return}s.jump=null;s.dive=false;s.th=s.h;s.ta=s.a;s.tb=s.b}
 function key(e,on){
  if(!on){keys.delete(e.code);return}
  if(['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)||e.ctrlKey||e.metaKey||e.altKey)return
  
  if(app.shortcut?.(e))return
  if(s.panel||e.repeat)return
  keys.add(e.code)
 }
 window.addEventListener('keydown',e=>key(e,true))
 window.addEventListener('keyup',e=>key(e,false))
 window.addEventListener('blur',()=>{keys.clear();flight.controls.clear();drag=null;pointers.clear()})
 canvas.oncontextmenu=e=>e.preventDefault()
 canvas.addEventListener('wheel',e=>{
  e.preventDefault();s.dive=false;zoom(clamp(e.deltaY*(e.deltaMode===1?.075:.0035),-1.05,1.05))
 },{passive:false})
 function pinch(){let [a,b]=[...pointers.values()];return Math.hypot(a[0]-b[0],a[1]-b[1])}
 canvas.onpointerdown=e=>{
  canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY])
  if(pointers.size===2){stretch=pinch();drag=null;return}
  drag={x:e.clientX,y:e.clientY,r:e.button===2||e.shiftKey,moved:0}
  canvas.classList.add('dragging')
 }
 canvas.onpointermove=e=>{
  if(!pointers.has(e.pointerId)){app.hover?.(e.clientX,e.clientY);return}
  pointers.set(e.pointerId,[e.clientX,e.clientY])
  if(pointers.size===2){let v=pinch();zoom(Math.log(Math.max(1,stretch)/Math.max(1,v)));stretch=v;return}
  if(!drag||s.jump)return
  let dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;drag.moved+=Math.abs(dx)+Math.abs(dy)
  if(s.flying){flight.steer(dx*2.3/h,dy*1.9/h);return}
  if(drag.r||s.free||s.h/s.o.r<.008){
    s.heading-=dx*2.3/h;s.look=clamp(s.look+dy*1.9/h,-1.55,s.free?1.51:3.04)
  }else{
    let rate=clamp(s.h/s.o.r,.055,2.84)/h
    s.ta-=dx*rate;s.tb=clamp(s.tb+dy*rate,-1.563,1.563);turn=clamp(-dx*.009,-.35,.35)
  }
 }
 function release(e){
  if(drag&&drag.moved<5&&!drag.r)app.pick?.(e.clientX,e.clientY)
  drag=null;canvas.classList.remove('dragging');pointers.delete(e.pointerId)
 }
 canvas.onpointerup=release;canvas.onpointercancel=release
 canvas.ondblclick=e=>{
  if(!s.last||s.o.gal||s.map||s.jump||s.flying)return
  let f=s.last,r=new V((2*e.clientX/w-1-f.shift)*f.scale.x,(1-2*e.clientY/h)*f.scale.y,1).normalize().applyMatrix3(f.view).applyMatrix3(f.local)
  let b=-r.dot(f.eye),disc=b*b-f.eye.lengthSq()+1
  if(b<0||disc<0)return
  let n=f.eye.clone().addScaledVector(r,b-Math.sqrt(disc)).normalize()
  let delta=Math.atan2(n.z,n.x)-s.a
  s.ta=s.a+Math.atan2(Math.sin(delta),Math.cos(delta));s.tb=Math.asin(n.y)
  s.th=Math.max(minAlt(s.o),s.h*.155)
 }
 function tick(dt){
  w=innerWidth;h=innerHeight
  let dDay=dt*speed[s.rate]/86400
  s.date+=dDay*DAY
  if(s.date>=Date.UTC(2051,0,1)){s.date=Date.UTC(2051,0,1)-1000;s.rate=0;dDay=0;app.notify?.('End of orbital model · 2050')}
  let day=(s.date-J2000)/DAY;updateSolar(day)
  if(s.rate)t+=dt*Math.min(35,Math.sqrt(speed[s.rate]))
  if(s.jump?.queued&&view.terrainReady){
   const j=s.jump;s.jump=null;reset(j.o,j.preset);app.changed?.()
  }
  if(s.jump&&!s.jump.queued){
   let j=s.jump;j.t+=dt/(j.route?j.route.duration:.78)
   if(j.route){
     if(j.t>=.5&&!j.changed){reset(j.o);j.changed=true;app.changed?.()}
     s.h=j.changed?s.th:j.start
     if(j.t>=1){s.jump=null;s.h=s.th}
   }
   else if(j.t<.42)s.h=j.start*Math.exp(1.4*smooth(j.t/.42))
   else{
    if(!j.changed){reset(j.o,j.preset);j.changed=true;app.changed?.()}
    s.h=s.th*Math.exp(1.65*(1-smooth((j.t-.42)/.58)))
    if(j.t>=1){s.jump=null;s.h=s.th}
   }
  }
  let o=s.o
  if(o.generated&&!o.nebula)updateGenerated(o.star||o,day)
  else updateExoplanets(o,day)
  if(s.flying)return flight.tick(dt,day,t)
  let da=(!o.gal&&!o.qso&&s.h>o.r*.05&&!s.jump&&!s.map?spinRate(o)*dDay:0)
  if(s.spin&&!s.jump)da-=dt*.025
  s.a-=da;s.ta-=da
  const held=k=>+keys.has(k)
  let ahead=held('KeyW')-held('KeyS'),side=held('KeyD')-held('KeyA'),lift=held('KeyE')-held('KeyQ')
  let throttle=held('ShiftLeft')||held('ShiftRight')?4:1
  let ground=canLand(o)&&s.h/o.r<.02
  if(!s.panel&&!s.jump){
   let move=dt*throttle*s.speed
   let direction=s.free?Math.sin(clamp(Math.PI/2+s.look,.01,3.09)):1
   let rate=Math.min(.86,Math.max(s.h/o.r,.003/o.r))*move
   s.ta+=dt*(held('ArrowRight')-held('ArrowLeft'))+rate*(side*Math.cos(s.heading)+(s.free||ground?ahead*direction*Math.sin(s.heading):0))/Math.max(.08,Math.cos(s.b))
   s.tb=clamp(s.tb+dt*(held('ArrowUp')-held('ArrowDown'))+rate*((ground||s.free?ahead*direction*Math.cos(s.heading):0)-side*Math.sin(s.heading)),-1.564,1.564)
   let vertical=lift-(s.free?-ahead*Math.sin(s.look):ground?0:ahead)+held('Minus')-held('Equal')
   if(vertical){s.dive=false;zoom(vertical*move*1.33)}
  }
  thrust+=(Math.min(1,Math.abs(ahead)+Math.abs(side)+Math.abs(lift)+Math.abs(Math.log(s.h/s.th))*.55)-thrust)*(1-Math.exp(-dt*7))
  turn+=(side*-.17-turn)*(1-Math.exp(-dt*6))
  let blend=s.reduced?1:1-Math.exp(-dt*12)
  s.a+=(s.ta-s.a)*blend;s.b+=(s.tb-s.b)*blend
  if(!s.jump){let diff=Math.log(s.th/s.h)
   s.h*=Math.exp(s.dive?Math.max(-5.5*dt,diff*(1-Math.exp(-dt*4))):diff*blend)
   if(Math.abs(diff)<.0003){s.h=s.th;s.dive=false}
  }
  let basis=o.gal||o.qso?new Matrix3():frame(o,day)
  if(s.map&&o.planets)basis=new Matrix3().set(1,0,0,0,1,0,0,0,-1)
  if(s.map&&o.generated&&o.planets)basis=frame(o,0)
  if(s.map&&o===sun)basis=new Matrix3().set(1,0,0,0,.91748,.39778,0,.39778,-.91748)
  if(o.gal||o.qso)basis.elements[8]=-1
  if(o===milky)basis.premultiply(galactic)
  let n=radial(s.a,s.b)
  const water=tides(o,n,basis.clone().transpose(),lightVector(o,day))
  let height=s.h/o.r,land=!o.gal&&!o.qso&&height<.18?terrainHeight(n,o.k,o.seed,o.r,!!o.map,o.eq||o.temp||0,water.level)*(1-smooth((height-.07)/.11)):0
  let eye=n.clone().multiplyScalar(o.gal||o.qso?height:1+land+height),world=eye.clone().applyMatrix3(basis)
  let pos=o.pos.clone().addScaledVector(world,o.r)
  let up=n.clone().applyMatrix3(basis),east=radial(s.a+Math.PI*.5,0).applyMatrix3(basis).normalize()
  let north=east.clone().cross(up).negate().normalize()
  let autoPitch=o.gal||o.qso||s.map?0:(1-smooth((Math.log10(height)+2.45)/2.4))*(Math.PI*.5-.055)-.48*Math.sqrt(Math.min(1,height))*(1-smooth(height*9))
  let pitch=clamp((s.free?Math.PI/2:autoPitch)+s.look,-1.52,3.09)
  let fwd=north.clone().multiplyScalar(Math.cos(s.heading)).addScaledVector(east,Math.sin(s.heading)).normalize()
  let right=east.clone().multiplyScalar(Math.cos(s.heading)).addScaledVector(north,-Math.sin(s.heading)).normalize()
  let dir=up.clone().multiplyScalar(-Math.cos(pitch)).addScaledVector(fwd,Math.sin(pitch)).normalize()
  let screenUp=right.clone().cross(dir).normalize()
  let light=lightVector(o,day)
  let centered=s.map||s.free||s.craft||s.hidden||w<800||s.h>o.r*15
  let z=centered?0:(w/h>1.25?.215:.18)*smooth(height*2)
  s.offset+= (z-s.offset)*blend
  const scale=Math.tan(s.fov*rad*.5)
  const v={w,h,dt,water,tide:water.level,dayNumber:day,time:t,obj:o,pos,eye,local:basis.clone().transpose(),view:mat(right,screenUp,dir),light,scale:new Vector2(scale*w/h,scale),shift:s.offset,clearance:height,quality:s.quality,starPower:s.stars,clouds:s.clouds,dpr:s.dpr,exposure:s.exposure,craft:s.craft&&!s.map,thrust,bank:turn,day:clamp(up.dot(light)*1.4+.5,0,1)}
  if(o.localPos)v.cameraSystem=o.localPos.clone().addScaledVector(world,o.r)
  if(s.jump?.route)transferView(s.jump.route,s.jump.t,v,s)
  s.last=v
  return v
 }
 return {tick,select,reset,zoom,atlas,descend,stop,mode}
}
