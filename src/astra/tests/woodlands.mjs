import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createGrove,hasWoodland} from '../grove.js'
import {climateAt} from '../climate.js'
import {earth} from '../catalog.js'
import {terrainHeight} from '../terrain.js'

// Skip rasterizing the atlas. Use the production tessellation, terrain,
// projection, LOD selection and instance buffers unchanged.
const context=new Proxy({}, {get:()=>()=>{}})
globalThis.document={createElement(){return {getContext:()=>context}}}
const grove=createGrove(()=>new T.Texture())
delete globalThis.document
const gl={clear(){},setRenderTarget(){},render(scene,cam){
 if(cam.isPerspectiveCamera){this.scene=scene;this.camera=cam}
}}
const pelara={id:'u1:mw:0:2',seed:614,k:1,r:6371*1.04}
const north=new T.Vector3(0,1,0)
const a=-160.2*Math.PI/180,b=-28.2*Math.PI/180
const site=new T.Vector3(Math.cos(a)*Math.cos(b),Math.sin(b),Math.sin(a)*Math.cos(b))
function inspect(up=site,alt=540,quality=1,obj=pelara,biomeId='temperate',extra={}){
 const clearance=alt/(obj.r*1000)
 const h=terrainHeight(up,1,obj.seed,obj.r,!!obj.map)
 const v={obj,eye:up.clone().multiplyScalar(1+h+clearance),light:north,clearance,
   view:new T.Matrix3(),local:new T.Matrix3(),scale:new T.Vector2(.72,.42),w:720,h:450,
   forest:.91,climate:{biomeId,humidity:.6},quality,day:1,time:1,exposure:1,...extra}
 grove.prepare(gl,v)
 grove.draw(gl)
 const group=gl.scene.children.find(m=>m.isGroup)
 return {group,near:gl.scene.children.filter(m=>m.isInstancedMesh&&m.visible)}
}
test('canopy extends beyond 4 km within the shared terrain depth interval',()=>{
 const {group}=inspect()
 assert.equal(gl.camera.near,.045);assert.equal(gl.camera.far,5500)
 let count=0,far=0
 for(const mesh of group.children){
   assert.ok(mesh.count>0&&mesh.count<=mesh.instanceMatrix.count)
   assert.ok(mesh.instanceMatrix.array.every(Number.isFinite))
   assert.ok(mesh.instanceColor.array.every(Number.isFinite))
   assert.ok(mesh.frustumCulled&&mesh.boundingSphere.radius>0)
   count+=mesh.count
   for(let i=0;i<mesh.count;i++){
     let p=new T.Vector3().fromArray(mesh.instanceMatrix.array,16*i+12).applyMatrix4(group.matrix)
     const d=p.distanceTo(gl.camera.position)
     const edge=mesh.instanceColor.getZ(i)
     assert.ok(edge<=5120)
     if(d>4000&&d<edge)far++
   }
 }
 assert.ok(count>1000&&count<90000)
 assert.ok(far>100)
})
test('descent and automatic quality changes preserve planted cells and mesh identity',()=>{
 const {group}=inspect()
 const buffers=group.children.map(m=>[m.id,m.instanceMatrix.version])
 for(const [alt,quality] of [[1100,.15],[320,.84],[126,.3],[2,1],[2,.15]]){
   const next=inspect(site,alt,quality)
   assert.deepEqual(next.group.children.map(m=>[m.id,m.instanceMatrix.version]),buffers)
 }
 const instances=q=>inspect(site,2,q).near.map(m=>[m.id,m.count,m.instanceMatrix.version])
 assert.deepEqual(instances(.12),instances(1))
})
test('travel recycles boundary tiles and suppresses stands on open grassland',()=>{
 const all=inspect().group.children
 const ids=new Map(all.map(m=>[m.id,m.instanceMatrix.version]))
 const shifted=site.clone().addScaledVector(north,.0001).normalize()
 const moved=inspect(shifted).group.children
 const retained=moved.filter(m=>m.instanceMatrix.version===ids.get(m.id))
 assert.ok(retained.length>.5*ids.size&&retained.length<ids.size)
 assert.equal(inspect(shifted,12,1,pelara,'grassland').group.visible,false)
})
test('nearby trees remain anchored across the local terrain chart seam',()=>{
 const earth={id:'earth',seed:73,k:1,r:6371,map:'earth'}
 function roots(z){
   const up=new T.Vector3(1,0,z/(1000*earth.r)).normalize()
   const {near}=inspect(up,2,1,earth)
   const out=new Set()
   for(const m of near)for(let i=0;i<m.count;i++){
     const {x,z:w}=new T.Vector3().fromArray(m.instanceMatrix.array,16*i+12)
     if(Math.hypot(x,w)>24)out.add((x+z).toFixed(2)+','+w.toFixed(2))
   }
   return out
 }
 const before=roots(-.13),after=roots(.13)
 assert.ok(before.size>120)
 assert.ok([...before].filter(x=>after.has(x)).length>.97*before.size)
})
test('crown stature, star colour and slant extinction vary between hosts',()=>{
 function light(temp,g,ray){
   const world={...pelara,id:'host'+temp,star:{temp},air:.018,ray,g}
   const {group}=inspect(site,520,.3,world)
   const sunlight=gl.scene.children.find(m=>m.isDirectionalLight).color
   return [group.material.userData.climate.value.w,sunlight.b/sunlight.r]
 }
 const cool=light(3300,16,[.052,.122,.296])
 const hot=light(7300,4,[.052,.122,.296])
 const haze=light(7300,4,[.052,.122,.48])
 assert.ok(cool[0]<1&&hot[0]>1)
 assert.ok(cool[1]<hot[1]&&haze[1]<hot[1])
})
test('mapped rainforest and maritime conifers survive the sea-level fallback and cold coastal bias',()=>{
 function climate(a,b,cover){
   const eye=new T.Vector3().setFromSphericalCoords(1,(90-b)*Math.PI/180,(90-a)*Math.PI/180)
   return climateAt({eye,obj:earth,earthCover:()=>cover})
 }
 const amazon=climate(-63,-4,.87),hoh=climate(-123.933,47.86,.93)
 assert.equal(amazon.biomeId,'rainforest')
 assert.ok(amazon.jungle>.8&&amazon.wood>.8&&!amazon.water)
 assert.equal(hoh.biomeId,'temperate')
 assert.ok(hoh.maritime>.7&&hoh.moisture>.75&&!hoh.water)
 const gulf=climate(-125,47.86,-1)
 assert.equal(gulf.biomeId,'ocean')
 assert.ok(gulf.water&&gulf.wood===0&&gulf.cover===0)
})
test('a mapped shore supports distant stands from the ocean, with every root on land',()=>{
 const eye=new T.Vector3(1,0,0),obj={...earth}
 const probe={eye,obj,clearance:.002/obj.r,earthCover:()=>-1}
 assert.equal(hasWoodland(probe),false)
 probe.earthCover=n=>n.z>1/obj.r?.94:-1
 assert.equal(hasWoodland(probe),true)
 const {group,near}=inspect(eye,2,1,obj,'ocean',{earthCover:probe.earthCover,forest:0,climate:{biomeId:'ocean',water:true}})
 assert.ok(group.visible&&group.children.length>0)
 assert.equal(near.length,0)
 let count=0
 for(const m of group.children)for(let i=0;i<m.count;i++){
  const p=new T.Vector3().fromArray(m.instanceMatrix.array,16*i+12).applyMatrix4(group.matrix)
  assert.ok(p.x>999)
  count++
 }
 assert.ok(count>100)
})
test('near trees, flowers and ground cover respect the shore at each individual root',()=>{
 const climate={biomeId:'temperate',cover:1,wood:.9,moisture:.78,humidity:.85}
 const eye=new T.Vector3(1,0,0)
 const {near}=inspect(eye,2,1,{...earth,id:'mapped-coast'},'temperate',{earthCover:n=>n.z>=0?.9:-1,climate})
 const flora=near.filter(m=>m.geometry.name.startsWith('Flora'))
 assert.ok(flora.length>0)
 let count=0
 for(const m of near)for(let i=0;i<m.count;i++){
   assert.ok(m.instanceMatrix.array[16*i+12]>=0,m.geometry.name)
   count++
 }
 assert.ok(count>2200)
})
