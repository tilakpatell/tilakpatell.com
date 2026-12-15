import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {marshAt,marshFrame,marshOffset,marshSites} from '../marsh.js'
import {terrainPatch,terrainHeight} from '../terrain.js'
import {createGrove} from '../grove.js'
import {marshPlantGeometry} from '../marshplants.js'

const obj={k:1,id:'u1:mw:0:2',seed:614,r:6625.84,air:.015,g:10.08}
const context=new Proxy({}, {get:()=>()=>{}})
globalThis.document={createElement(){return {getContext:()=>context}}}
const grove=createGrove(()=>new T.Texture())
delete globalThis.document
const gl={clear(){},setRenderTarget(){},render(scene,cam){if(cam.isPerspectiveCamera)this.scene=scene}}
function examine(type,dx=0,alt=1.6){
 const frame=marshFrame(type),east=new T.Vector3(...frame.across)
 const eye=new T.Vector3(...frame.up).addScaledVector(east,dx/(1000*obj.r)).normalize()
 const marsh=marshAt(obj,eye),clearance=alt/(1000*obj.r)
 const v={obj,marsh,eye,light:eye.clone(),view:new T.Matrix3(),local:new T.Matrix3(),
  climate:{biomeId:'wetland',water:marsh.water,wind:4,humidity:.91,moisture:.94},
  forest:.064,day:1,clearance,scale:new T.Vector2(.76,.45),w:1080,h:600,quality:1,exposure:1,time:1}
 eye.multiplyScalar(1+terrainHeight(eye,1,obj.seed,obj.r,false)+clearance)
 grove.prepare(gl,v)
 grove.draw(gl)
 const {up,i}=terrainPatch(v)
 const ex=new T.Vector3();ex[i]=1;ex.projectOnPlane(up).normalize()
 const ez=up.clone().cross(ex)
 const result=[],species=new Set()
 let triangles=0
 for(const m of gl.scene.children){
  if(!m.visible||!m.isInstancedMesh||!m.geometry.name.startsWith('Marsh'))continue
  const name=m.geometry.name.split(' ').at(-1)
  species.add(name)
  assert.ok(m.count<m.instanceMatrix.count)
  triangles+=m.count*m.geometry.index.count/3
  for(let k=0;k<m.count;k++){
   const p=new T.Vector3().fromArray(m.instanceMatrix.array,16*k+12)
   const off=ex.clone().multiplyScalar(p.x).addScaledVector(ez,p.z)
   const elevation=marshOffset(obj,up,off.x,off.y,off.z)
   const radial=p.y+Math.max(0,marsh.elevation)+.5*off.lengthSq()/(obj.r*1000)
   result.push({name,elevation,radial,range:off.length(),x:off.dot(east)+dx,z:off.dot(new T.Vector3(...frame.along))})
  }
 }
 return {species,result,triangles,marsh}
}
test('Both managed wetland sites support dense, depth-zoned vegetation and floating lilies',()=>{
 for(const {type} of marshSites){
  const {species,result,triangles}=examine(type)
  assert.equal(species.size,8)
  assert.ok(result.length>1000&&triangles<510000)
  assert.ok(result.some(r=>r.range>82))
  assert.ok(result.filter(r=>r.name==='lily').length>7)
  for(const r of result){
   assert.ok(Number.isFinite(r.radial))
   if(['pad','lily'].includes(r.name)){
    assert.ok(r.elevation<-.11&&r.radial>=.0059&&r.radial<.0091)
   }else{
    assert.ok(r.radial<Math.max(0,r.elevation))
    if(['arrowhead','pickerelweed'].includes(r.name))assert.ok(r.elevation>-.29&&r.elevation<.14)
   }
  }
  assert.equal(examine(type,0,150).result.length,0)
 }
})
test('Walking from the pool to an exposed ridge leaves the same lily crowns on the water',()=>{
 const wet=examine('swamp')
 const bank=examine('swamp',6.4)
 assert.ok(wet.marsh.water&&bank.marsh.elevation>0)
 const pads=data=>data.result.filter(r=>r.name==='pad'&&r.range<13)
 const a=pads(wet),b=pads(bank)
 const common=a.filter(p=>b.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<.004))
 assert.ok(common.length>25)
 for(const p of common)assert.ok(p.radial<.01)
})
test('Aquatic crowns have nonplanar, deterministic wet surfaces with distinct variants',()=>{
 for(const kind of ['pad','lily','pickerelweed','sawgrass','rush','distant','cattail','arrowhead']){
  const g=marshPlantGeometry(kind,0)
  assert.ok(g.index.array.every(i=>i<g.attributes.position.count))
  assert.ok(g.attributes.normal.array.every(Number.isFinite))
  const coords=g.attributes.position.array
  assert.deepEqual(coords,marshPlantGeometry(kind,0).attributes.position.array)
  assert.notDeepEqual(coords,marshPlantGeometry(kind,1).attributes.position.array)
  if(kind==='pad'){
   const levels=coords.filter((y,i)=>i%3===1&&y>0)
   assert.ok(Math.max(...levels)-Math.min(...levels)>.01)
  }
 }
})
