import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {drawSplashes} from '../splashes.js'
import {terrainPatch,createTerrainTexture} from '../terrain.js'
createTerrainTexture(T)
const view={
  clouds:true,eye:new T.Vector3(0,1+1/6371000,0),local:new T.Matrix3(),
  view:new T.Matrix3().set(1,0,0,0,.8,-.6,0,.6,.8),light:new T.Vector3(0,.9,.3),
  climate:{precipitation:1,temp:24,wind:4,water:false},
  obj:{k:1,r:6371,g:9.81,air:.3,seed:3.6},
  clearance:1/6371000,scale:new T.Vector2(.78,.43),quality:1,time:28.1
}
function capture(v){
 let points=[]
 drawSplashes({domElement:{height:2160},render(scene){
   const {geometry:g}=scene.children[0]
   assert.ok(g.instanceCount<=1536)
   const active=g.attributes.contact.array.slice(0,4*g.instanceCount)
   assert.ok(active.every(Number.isFinite))
   points=active
 }},v)
 return points
}
test('dry air, freezing temperatures, orbit and hidden weather suppress impacts',()=>{
 for(const override of [{clouds:false},{clearance:1},{climate:{...view.climate,temp:-8}},
   {climate:{...view.climate,precipitation:0}},{obj:{...view.obj,pressure:0}}])
   assert.equal(capture({...view,...override}).length,0)
})
test('impacts use the terrain patch and repeat at a fixed time',()=>{
 const points=capture(view),patch=terrainPatch(view)
 assert.ok(points.length>20)
 assert.deepEqual(points,capture({...view}))
 assert.notDeepEqual(points,capture({...view,time:30}))
 for(let i=0;i<points.length;i+=4){
   const [x,y,z]=points.subarray(i,i+3)
   assert.ok(Math.abs(y+1-.004-patch.height(x,0,z))<.001)
 }
})
test('camera motion leaves the impact field fixed in the world',()=>{
 const before=capture(view),distance=.046
 const moved=view.eye.clone()
 moved.x+=distance/(view.obj.r*1000)
 const after=capture({...view,eye:moved})
 const byAge=new Map()
 for(let i=0;i<after.length;i+=4)byAge.set(after[i+3],i)
 let matched=0
 for(let i=0;i<before.length;i+=4){
   const j=byAge.get(before[i+3])
   if(j===undefined)continue
   assert.ok(Math.abs(before[i]-distance-after[j])<.0001)
   assert.ok(Math.abs(before[i+2]-after[j+2])<.0001)
   matched++
 }
 assert.ok(matched>.88*before.length/4)
})
