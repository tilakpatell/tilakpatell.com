import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix3,Vector2,Vector3} from 'three'
import {nearestVolcano,volcanoSites,vcRift} from '../volcano.js'
import {lookup} from '../expedition.js'
import {drawEruption,eruptionModel,eruptionState,ejectedHeight} from '../eruption.js'

const o=lookup('u1:mw:0:0')
const event={kind:'eruption',duration:54,scale:1,a:5*Math.PI/6,b:0,age:3}
const apex=(model,p)=>ejectedHeight(p.y,model.gravity,.5*p.life)
const tallest=model=>Math.max(...model.spray.map(p=>apex(model,p)))
test('Five vent geometries choose different launch sites, heights and column dynamics',()=>{
 const vents=volcanoSites(o)
 assert.deepEqual(vents.map(v=>v.family),[0,1,2,3,4])
 const models=vents.map(v=>eruptionModel(o,v))
 const [shield,cone,fissure,caldera,strato]=models
 assert.ok(tallest(shield)>.1&&tallest(shield)<.6)
 assert.ok(tallest(strato)>tallest(shield)&&tallest(cone)<tallest(shield))
 assert.ok(caldera.style.column>strato.style.column)
 assert.equal(cone.outlets.length,1)
 assert.ok(fissure.outlets.length>15)
 for(const model of models){
  assert.equal(model.discharges.length>0,model.family>=3)
  assert.equal(model.drifts.length>0,model.family>=3)
  for(const p of model.outlets){
   assert.equal(p.y,model.elevation(p.x,p.z))
   assert.ok(Math.abs(p.y)<.002)
   if(model.family===2){
    const m=10*model.scale
    assert.ok(Math.abs(p.z/m-vcRift(p.x/m))<.002)
   }
   if(model.family===3)assert.ok(Math.hypot(p.x,p.z)>model.scale)
  }
 }
})
test('Quiet vents retain low spatter, with no avalanche or lightning work',()=>{
 for(const vent of volcanoSites(o)){
  const model=eruptionModel(o,vent,true)
  assert.ok(model.fumes.length>0&&model.fumes.length<=32)
  assert.ok(model.spray.length>0&&model.spray.length<128)
  assert.ok(tallest(model)<.04)
  for(const items of [model.paths,model.cloud,model.discharges,model.jets,model.drifts])assert.equal(items.length,0)
 }
 const airless=eruptionModel({...o,air:0},event,true)
 assert.equal(airless.fumes.length,0)
 assert.ok(airless.spray.length>0)
})
test('Atmospheric confinement reduces fountain apogee and vacuum suppresses ash lightning',()=>{
 const vacuum=eruptionModel({...o,air:0,pressure:0},event)
 const deep=eruptionModel({...o,pressure:21},event)
 assert.equal(vacuum.discharges.length,0)
 assert.ok(tallest(deep)<tallest(vacuum))
 for(const p of deep.spray)assert.ok(Math.abs(ejectedHeight(p.y,deep.gravity,p.life))<1e-9)
})
test('Per-frame mesh uploads track the shared terrain clip distances and event time',()=>{
 const vent=nearestVolcano(o),m=eruptionModel(o,vent)
 const [x,up,z]=[0,1,2].map(i=>new Vector3().setFromMatrix3Column(m.axes,i))
 const view=new Matrix3().set(x.x,z.x,-up.x,x.y,z.y,-up.y,x.z,z.z,-up.z)
 const v={obj:o,ambientVent:vent,time:1.6,local:new Matrix3(),view,light:up,quality:1,
  scale:new Vector2(.9,.57),eye:m.origin.clone().addScaledVector(up,1).divideScalar(o.r),clearance:.001/o.r}
 const frames=[]
 const gl={domElement:{height:2160},render(scene){
   const [gas,fire]=scene.children
   const clip=fire.material.uniforms.clip.value.toArray()
   for(const mesh of scene.children){
    const geo=mesh.geometry
    for(const attr of Object.values(geo.attributes)){
     if(!attr.isInstancedBufferAttribute)continue
     const n=geo.instanceCount*attr.itemSize
     assert.ok(n<=attr.array.length)
     assert.equal(attr.updateRanges[0].count,n)
     assert.ok(attr.array.subarray(0,n).every(Number.isFinite))
    }
   }
   frames.push({clip,smoke:gas.geometry.instanceCount,fire:fire.geometry.instanceCount,
    first:fire.geometry.attributes.first.array.slice(0,80)})
 }}
 drawEruption(gl,v)
 assert.deepEqual(frames[0].clip,[.000065,125])
 assert.ok(frames[0].fire>0&&frames[0].smoke>0)
 v.event={...event,...vent,age:11.9}
 v.clearance=1/o.r
 drawEruption(gl,v)
 assert.deepEqual(frames[1].clip,[.002,125])
 assert.ok(frames[1].fire>frames[0].fire&&frames[1].smoke>frames[0].smoke)
 v.time+=1
 drawEruption(gl,v)
 assert.deepEqual(frames[1],frames[2])
 v.event.age+=.3
 drawEruption(gl,v)
 assert.notDeepEqual(frames[2].first,frames[3].first)
})
test('Eruption clock can seek, pause and fade, with no residual light at the boundary',()=>{
 assert.equal(eruptionState({...event,age:-1}),null)
 assert.equal(eruptionState({...event,age:0}).intensity,0)
 assert.deepEqual(eruptionState(event),eruptionState({...event,duration:108,age:6}))
 assert.equal(eruptionState({...event,age:30}).jet,0)
 assert.ok(eruptionState({...event,age:53.5}).intensity<.01)
 assert.equal(eruptionState({...event,age:54}),null)
 assert.equal(eruptionState({...event,kind:'storm'}),null)
})
test('Offset vents use the local frame, scale, coordinates, and crater height',()=>{
 for(const n of [{x:1,y:.42,z:-.3},{x:-.4,y:.1,z:.54},{x:0,y:1,z:1}]){
  const vent=nearestVolcano(o,n),model=eruptionModel(o,vent)
  assert.ok(!vent.main)
  assert.ok(Math.abs(model.elevation(0,0))<.0001)
  assert.ok(Math.abs(model.origin.length()-o.r-vent.elevationKm)<.0001)
  assert.ok(Math.abs(model.axes.determinant()-1)<1e-8||Math.abs(model.axes.determinant()+1)<1e-8)
 }
})
test('Avalanche branches stay on the terrain and thermal fragments follow local gravity',()=>{
 const a=eruptionModel(o,event),b=eruptionModel(o,event)
 assert.equal(a.entrainment,1)
 const vacuum=eruptionModel({...o,air:0,pressure:0},event)
 assert.equal(vacuum.entrainment,0)
 assert.equal(vacuum.paths.length,0)
 assert.equal(vacuum.drifts.length,0)
 assert.ok(vacuum.jets.length>0)
 assert.deepEqual(a.paths,b.paths)
 assert.deepEqual(a.jets,b.jets)
 assert.ok(Math.abs(a.origin.length()-o.r-5.57)<.0001)
 assert.ok(Math.abs(a.elevation(0,0))<.001)
 for(const branch of a.paths){
  assert.ok(branch.length>16)
  assert.ok(branch.at(-1)[1]<-1)
  for(const [x,y,z] of branch)assert.equal(y,a.elevation(x,z))
 }
 for(const p of a.jets){
   let t=p.y*1000/o.g
   assert.ok(ejectedHeight(p.y,o.g,t)>0)
   assert.ok(Math.abs(ejectedHeight(p.y,o.g,t*2))<1e-8)
 }
 const alt=eruptionModel({...o,g:2*o.g},event)
 assert.equal(alt.jets.length,a.jets.length)
 assert.ok(alt.clock<a.clock)
 assert.ok(Math.abs(alt.jets[0].life/a.jets[0].life-1/Math.sqrt(2))<1e-8)
})
