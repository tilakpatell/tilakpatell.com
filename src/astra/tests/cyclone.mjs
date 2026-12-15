import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {cyclonePhysics,cycloneWind,cycloneSlice} from '../cyclone.js'
import {sampleAtmosphere,tracksUniforms} from '../meteorology.js'
import {stormTracks,frontPhase} from '../circulation.js'
import {createStormPass,applyStorm} from '../storms.js'
import {lookup} from '../expedition.js'

const home=lookup('u1:mw:0:2'),day=9633.139583333334
const point=(a,b)=>new T.Vector3(Math.cos(b)*Math.cos(a),Math.sin(b),Math.cos(b)*Math.sin(a))
function view(eye){
 return {obj:home,eye,climate:{wind:7,temp:24,cloud:.4,precipitation:.1,humidity:.42},light:eye.clone(),
   local:new T.Matrix3(),view:new T.Matrix3(),clouds:true,time:18,weatherTime:5,weatherDay:day,clearance:.0000003,
   tracks:stormTracks(home,day),scale:new T.Vector2(1,.5),shift:0,quality:1}
}
test('Holland pressure and speed obey the analytic limits, gradient balance and Coriolis correction',()=>{
 const r=30000
 const v=cyclonePhysics(home,0,1)
 const center=cycloneWind(v,0,r),wall=cycloneWind(v,r,r),far=cycloneWind(v,1e10,r)
 assert.ok(Math.abs(center.pressure-(v.ambient-v.deficit))<1e-6)
 assert.ok(center.speed<.01&&far.speed<.02&&Math.abs(far.pressure-v.ambient)<1e-6)
 assert.ok(Math.abs(wall.speed-v.reduction*Math.sqrt(v.energy/Math.E))<1e-8)
 assert.ok(wall.pressure>center.pressure&&wall.pressure<far.pressure)
 assert.ok(cycloneWind(cyclonePhysics(home,.7,1),r,r).speed<wall.speed)
 const heavy={...home,atmosphericDensity:home.atmosphericDensity*2}
 assert.ok(cycloneWind(cyclonePhysics(heavy,0,1),r,r).speed<wall.speed)
})
test('Storm motion augments the right side in the north and reverses under retrograde rotation',()=>{
 const r=32000
 for(const spin of [1,-1]){
  const model=cyclonePhysics({...home,spin},.31,1)
  const sample=x=>cycloneSlice(model,x,0,r,r,420000,0,7,0)
  assert.ok(sample(spin*r).wind>sample(-spin*r).wind+8)
  assert.ok(Math.cos(sample(r).heading)*spin>.8)
 }
})
test('Map tracks, orbital bands, volume and local wind share a radius and phase across the eye',()=>{
 const s=stormTracks(home,day)[0]
 const v=view(point(s.a+s.rmw/(home.r*Math.cos(s.b)),s.b))
 sampleAtmosphere(v)
 const u=tracksUniforms(v)
 assert.ok(v.forecast.eyewall>.99&&v.storm.eyewall>.99)
 assert.ok(v.windVector.y>45&&Math.abs(v.windVector.dot(v.eye))<1e-7)
 assert.ok(Math.abs(v.windVector.length()-v.climate.wind)<1e-6&&v.climate.gust>v.climate.wind)
 assert.ok(Math.abs(u.uStormShape[0]*s.radius-s.rmw)<1e-4)
 assert.equal(u.uStormShape[2],v.storm.side)
 assert.ok(Math.abs(u.uStormShape[3]-v.storm.bandPhase)<1e-5)
 assert.equal(v.storm.rmw,s.rmw*1000)
 const eye=view(s.normal.clone())
 sampleAtmosphere(eye)
 assert.ok(eye.storm.eye>.99&&eye.climate.wind<5&&eye.climate.precipitation<.01)
 assert.ok(eye.storm.pressure<v.storm.pressure)
 assert.ok(eye.storm.toLocal.elements.every(Number.isFinite))
})
test('The synoptic front phase wraps at its common period, including for retrograde worlds',()=>{
 const o={...home,spin:-1}
 const origin=frontPhase(o,-32)
 const after=frontPhase(o,-32-100*Math.PI*50/home.world.jet)
 assert.ok(Math.abs(origin[0]-after[0])<1e-8)
 assert.ok(frontPhase(o,1e8).every(Number.isFinite))
})
test('An event carries surface pressure, gusts and local wind into the storm render passes',()=>{
 const v=view(point(.2,.13))
 const cell=applyStorm(v,{kind:'cyclone',age:18.5,origin:{a:.2,b:.13,heading:0}})
 assert.ok(cell.eyewall>.98&&cell.gust>cell.wind&&cell.pressure<home.pressure*1000)
 assert.equal(v.windVector,cell.windVector)
 const pass=createStormPass(T,new T.Texture()),draws=[]
 const gl={domElement:{width:1280,height:720},setRenderTarget(){},clear(){},render(scene){
   draws.push(scene.children[0].material.uniforms)
 }}
 pass.begin(gl,v)
 pass.finish(gl,v)
 assert.equal(draws.length,2)
 for(const u of draws){
   assert.equal(u.vortex.value.x,cell.rmw)
   assert.equal(u.vortex.value.y,cell.radius)
   assert.equal(u.vortex.value.z,cell.bandPhase)
   assert.ok(u.vigor.value>.5)
 }
})
