import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createRocks} from '../rocks.js'
import {terrainHeight} from '../terrain.js'

const obj={k:0,r:1737.4,seed:398,id:'s9',map:'moon'}
function view(){
 const up=new T.Vector3(1,.43,.3).normalize(),clearance=.0016/obj.r
 const h=terrainHeight(up,obj.k,obj.seed,obj.r,true)
 return {obj,eye:up.clone().multiplyScalar(1+h+clearance),clearance,
  local:new T.Matrix3().set(1,0,0,0,1,0,0,0,-1),view:new T.Matrix3(),light:up,
  scale:new T.Vector2(.8,.4),w:800,h:400,quality:1}
}
function inspect(v){
 let result=[]
 createRocks(T,()=>new T.Texture()).draw({render(scene,camera){
  assert.equal(camera.near,.045);assert.equal(camera.far,5500)
  for(const m of scene.children)if(m.visible&&m.isInstancedMesh){
   assert.ok(m.count<=m.instanceMatrix.count)
   const matrices=m.instanceMatrix.array.slice(0,m.count*16)
   assert.ok(matrices.every(Number.isFinite))
   if(m.material.isMeshStandardMaterial){
    assert.ok(m.instanceColor.array.every(Number.isFinite))
    assert.ok(m.geometry.attributes.normal.array.every(Number.isFinite))
   }
   result.push(matrices)
  }
 }},v)
 return result
}
test('Seeded fragments and contact shadows have deterministic finite transforms',()=>{
 const a=inspect(view())
 assert.ok(a.length>=8)
 assert.deepEqual(inspect(view()),a)
})
test('Ocean, high altitude, giant and dense forest all skip rocks',()=>{
 for(const extras of [{climate:{biome:'Ocean'}},{obj:{...obj,k:4}},{clearance:.13},{forest:.94}])
  assert.deepEqual(inspect({...view(),...extras}),[])
})
