import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {terrainHeight} from '../terrain.js'
import {createRocks} from '../rocks.js'

const planet={k:2,r:4678,eq:1560,seed:398,id:'hot',air:.013,ray:[.032,.122,.221]}
const up=new T.Vector3(1,.43,.3).normalize()
function view(obj,meters=1.6,lavaField=()=>0){
 const clearance=meters/(obj.r*1000)
 const h=terrainHeight(up,obj.k,obj.seed,obj.r,false,obj.eq||obj.temp)
 return {obj,eye:up.clone().multiplyScalar(1+h+clearance),clearance,lavaField,
  local:new T.Matrix3(),view:new T.Matrix3(),light:up,
  scale:new T.Vector2(.8,.4),w:800,h:400,quality:1}
}
function create(){
 const rocks=createRocks(T,()=>new T.Texture())
 return v=>{
  let state
  rocks.draw({render(scene,cam){
   const meshes=scene.children.filter(m=>m.isInstancedMesh&&m.visible&&m.material.isMeshStandardMaterial)
   const joints=meshes.filter(m=>m.geometry.name==='Columnar basalt')
   const sun=scene.children.find(m=>m.isDirectionalLight)
   for(const m of meshes){
    assert.ok(m.instanceMatrix.array.every(Number.isFinite))
    assert.ok(m.geometry.attributes.normal.array.every(Number.isFinite))
    assert.ok(m.count<=m.instanceMatrix.count)
   }
   state={meshes,joints,sun:sun.color.clone(),near:cam.near,far:cam.far}
  }},v)
  return state
 }
}
test('Columnar basalt is repeatable, remains visible from low flight, and shares volcanic depth',()=>{
 const render=create()
 const a=render(view(planet,174))
 assert.equal(a.near,.065)
 assert.equal(a.far,125000)
 assert.ok(a.joints.length===4)
 const b=create()(view({...planet,eq:undefined,temp:1560},174))
 assert.deepEqual(a.joints.map(m=>m.instanceMatrix.array),b.joints.map(m=>m.instanceMatrix.array))
 const c=render(view({...planet,eq:510}))
 assert.equal(c.near,.045)
 assert.equal(c.far,5500)
 assert.equal(c.joints.length,0)
 assert.ok(c.meshes.every(m=>!m.material.defines.VOLCANIC_ROCK))
})
test('Lava suppresses loose clasts and columns. Nearby banks receive a directional lobe',()=>{
 assert.equal(create()(view(planet,1.6,()=>1)).meshes.length,0)
 const render=create()
 let calls=0
 const field=(x,y,z)=>{calls++;return +(z>7)}
 const {meshes}=render(view(planet,1.6,field))
 let lit=0
 for(const m of meshes){
  const bank=m.geometry.attributes.lavaLobe
  assert.ok(bank.array.every(Number.isFinite))
  for(let i=0;i<m.count;i++){
   if(bank.getZ(i)>.04)lit++
  }
 }
 assert.ok(lit>100)
 calls=0
 render(view(planet,1.93,field))
 assert.ok(calls<60)
})
test('Direct sunlight reddens at low elevation and vanishes on the night side',()=>{
 const render=create(),v=view(planet)
 const day=render(v)
 v.light=new T.Vector3(0,0,1).projectOnPlane(up).normalize().addScaledVector(up,.08)
 const late=render(v)
 assert.ok(late.sun.r/late.sun.b>day.sun.r/day.sun.b)
 v.light=up.clone().negate()
 assert.equal(render(v).sun.r,0)
})
