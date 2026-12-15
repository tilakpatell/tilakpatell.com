import test from 'node:test'
import assert from 'node:assert/strict'
import {earth,solar,J2000,DAY,updateSolar} from '../catalog.js'
import {flightController} from '../flight.js'
import {makeNav,startDate} from '../nav.js'
import {lookup} from '../expedition.js'
import {climateAt} from '../climate.js'

globalThis.document={hidden:false}
globalThis.innerWidth=1440
globalThis.innerHeight=900
function setup(h,o=earth){
 const keys=new Set()
 const s={o,h,a:.35,b:.1,fov:43,date:Date.UTC(2026,4,17),rate:1,speed:1}
 let day=(s.date-J2000)/DAY
 updateSolar(day)
 const app={state:s,view:{texture(){}},sound:{chime(){}},nav:{tick(){}}}
 const f=flightController(app,keys,(o,d)=>o.pos.clone().normalize().negate())
 f.launch()
 function tick(n=1,dt=1/60){
  for(let i=0;i<n;i++){
   day+=dt/DAY
   updateSolar(day)
   f.tick(dt,day,i*dt)
   assert.ok(Number.isFinite(s.h)&&s.h>0)
  }
 }
 return {s,f,keys,p:s.pilot,tick}
}
test('assist, steer, cruise and brake',()=>{
 const {s,f,p,keys,tick}=setup(2400)
 keys.add('KeyW');tick(35);keys.clear()
 assert.ok(s.h<2200&&p.speed>0)
 const prev=p.q.clone()
 f.steer(.4,-.2);tick(20)
 assert.ok(p.q.angleTo(prev)>.1)
 f.toggle('t');tick()
 assert.equal(p.cruise,true)
 f.toggle(' ');tick()
 assert.ok(!p.cruise&&p.speed===0&&p.assist)
 f.leave()
 assert.ok(!s.flying&&!s.pilot)
})
test('circular orbit conserves radius at altitude',()=>{
 const {s,f,p,tick}=setup(400)
 f.level(true)
 assert.ok(p.vel.length()>7.6&&p.vel.length()<7.8)
 tick(1800,.05)
 assert.ok(Math.abs(p.r.length()-earth.r-400)<.00001)
 assert.ok(!p.assist)
})
test('guided descent, landing, liftoff, hard landing and recovery',()=>{
 const {s,f,p,keys,tick}=setup(160)
 f.land();tick(700)
 assert.equal(p.contact?.crash,false)
 assert.ok(p.contact.impactV<6)
 assert.ok(Math.abs(s.h-.001)<1e-9)
 f.land();tick(90);f.brake()
 assert.ok(s.h>.01)
 keys.add('ShiftLeft');keys.add('KeyQ');tick(90)
 assert.equal(p.contact?.crash,true)
 f.recover();tick(2)
 assert.ok(!p.contact&&s.h>.17)
})
test('rocky satellite descent and course to Earth',()=>{
 const {s,f,p,tick}=setup(.2,solar[9])
 f.land();tick(490)
 assert.equal(p.contact?.crash,false)
 assert.equal(p.contact?.sea,false)
 f.course(earth);tick(760)
 assert.equal(s.o,earth)
 assert.ok(!p.contact&&!p.route&&s.h>10000)
})
test('drag reduces inward velocity in dense air',()=>{
 const {s,f,p,tick}=setup(2)
 f.toggle('f')
 p.vel.copy(p.r).normalize().multiplyScalar(-3)
 tick(1)
 assert.ok(p.speed<3&&p.air>0&&p.heat>0)
})

test('One-metre observation views launch under forward thrust and can still land',()=>{
 const oldWindow=globalThis.window
 globalThis.window={addEventListener(){}}
 try{
  for(const [o,lon,lat] of [[earth,-38,13],[lookup('u1:mw:0:2'),-160.2,-28.2],[lookup('u1:mw:0:2'),-178,-14]]){
   const s={o,date:startDate,rate:1,speed:1,fov:43,offset:0}
   const app={state:s,view:{texture(){}},canvas:{addEventListener(){}},sound:{chime(){}}}
   const nav=app.nav=makeNav(app)
   nav.reset(o,{a:lon*Math.PI/180,b:lat*Math.PI/180,h:.001})
   nav.tick(0)
   const f=app.flight
   f.launch()
   const tick=()=>{
    const v=nav.tick(1/60)
    v.climate=climateAt(v)
    assert.ok(s.h>=.001&&Number.isFinite(s.h))
   }
   for(let i=0;i<30;i++)tick()
   f.controls.add('KeyW')
   for(let i=0;i<180;i++){tick();assert.ok(!s.pilot.contact)}
   assert.ok(s.h>.006&&s.pilot.speed>.01)
   f.controls.clear();f.brake();f.land()
   for(let i=0;i<540;i++)tick()
   assert.equal(s.pilot.contact?.crash,false)
   assert.equal(s.pilot.contact.sea,lon!==-160.2)
  }
 }finally{globalThis.window=oldWindow}
})
