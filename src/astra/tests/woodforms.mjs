import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {buildTree,createGrove} from '../grove.js'
import {marshForm,treeForms,woodlandSpecies,foldedSpray} from '../woodland.js'
import {deadwoodModel,createDeadwood} from '../deadwood.js'
import {marshSites,marshAt} from '../marsh.js'
import {terrainHeight} from '../terrain.js'
import {createJungle} from '../jungle.js'
const V=T.Vector3
function check(g){
 const n=g.attributes.position.count
 assert.ok(n>0)
 for(const attr of Object.values(g.attributes)){
  assert.equal(attr.count,n)
  assert.ok(attr.array.every(Number.isFinite))
 }
 assert.ok(g.index.array.every(i=>i<n))
 assert.equal(g.index.count%3,0)
}
test('Eighteen forms keep their crown height across the mesh swap',()=>{
 assert.ok(new Set(treeForms.map(t=>t.name)).size>=18)
 for(const [i,form] of treeForms.entries()){
  const near=buildTree(i,true),far=buildTree(i,false)
  for(const g of [...near,...far])check(g)
  assert.equal(near[1].attributes.position.count%7,0)
  assert.equal(far[1].attributes.position.count%4,0)
  assert.ok(Math.abs(near[1].boundingBox.max.y-far[1].boundingBox.max.y)<1)
  if(form.shape==='swamp')assert.ok(near[2].name.includes('moss'))
  assert.ok(near.reduce((n,g)=>n+g.index.count/3,0)<9000)
  assert.ok(far.reduce((n,g)=>n+g.index.count/3,0)<1200)
 }
 assert.equal(treeForms[woodlandSpecies('coast',.3,.65,0,.2,.3,.4)].shape,'windswept')
 assert.equal(treeForms[woodlandSpecies('taiga',.9,.65,.9,.2,.3,.4)].name,'Alpine fir')
})
test('Near leaf sprays have a raised spine and nonplanar tips, with distinct understory species',()=>{
 const points=[],indices=[]
 foldedSpray(p=>points.push(p)-1,indices,new V(),new V(1,0,0),new V(0,0,1),1,[1,1,1])
 assert.equal(indices.length,18)
 assert.ok(points[3].y>Math.max(points[2].y,points[4].y))
 assert.ok(points[5].y<points[3].y)
 const {undergrowth,taro,ginger}=createJungle(T)
 const plants=[undergrowth,taro,ginger]
 assert.equal(new Set(plants.map(g=>g.attributes.position.count)).size,3)
 for(const g of plants){
  check(g)
  assert.ok(g.boundingBox.min.y<0&&g.boundingBox.max.y>.5)
  assert.ok(g.index.count/3<900)
 }
})
test('Logs sample both supports and reject spans over ravines',()=>{
 for(const name of ['snag','log','stump'])for(let i=0;i<2;i++){
  for(const geom of deadwoodModel(name,i))check(geom)
 }
 const meshes=[]
 const spawn=createDeadwood((geometry,key,n)=>{
  const obj=new T.InstancedMesh(geometry,new T.MeshBasicMaterial(),n)
  obj.count=0;meshes.push(obj);return obj
 },(a,b,k)=>k===13841?.058:k===612?0:.28)
 const ground=x=>.18*x
 const place=height=>spawn(0,0,0,0,0,4,(x,z,b)=>new V(x,height(x)-b,z),8,false,1,1)
 assert.ok(place(ground))
 const log=meshes.find(m=>m.geometry.name==='log bark')
 assert.equal(log.count,1)
 const m=new T.Matrix4()
 log.getMatrixAt(0,m)
 const r=new V().setFromMatrixColumn(m,0).length()/.88
 for(const [i,scale] of [[0,.67],[1,.49]]){
  const p=new V(0,i,0).applyMatrix4(m)
  assert.ok(Math.abs(p.y-ground(p.x)-scale*r)<.001)
 }
 assert.ok(place(x=>ground(x)-(x>1&&x<4?6:0)))
 assert.equal(log.count,1)
})
test('Submerged sites grow a cypress strand or sparse sawgrass tree islands',()=>{
 const ctx=new Proxy({},{get:()=>()=>{}})
 globalThis.document={createElement(){return {getContext:()=>ctx}}}
 const grove=createGrove(()=>new T.Texture())
 delete globalThis.document
 const gl={setRenderTarget(){},clear(){},render(){}}
 const obj={id:'u1:mw:0:2',seed:614,k:1,r:6371*1.04}
 assert.equal(marshForm('glades',-.55,.8,.64,.1),null)
 assert.equal(marshForm('swamp',NaN,.7,.5,.01),null)
 const count={}
 for(const site of marshSites){
  const a=site.a*Math.PI/180,b=site.b*Math.PI/180
  const n=new V(Math.cos(a)*Math.cos(b),Math.sin(b),Math.sin(a)*Math.cos(b))
  const marsh=marshAt(obj,n)
  const clearance=site.h/obj.r
  const ground=terrainHeight(n,1,obj.seed,obj.r,false)
  const v={obj,marsh,eye:n.clone().multiplyScalar(1+ground+clearance),light:n,clearance,
    view:new T.Matrix3(),local:new T.Matrix3(),scale:new T.Vector2(.72,.42),w:720,h:450,
    forest:.064,climate:{biomeId:'wetland',water:true,humidity:.87},quality:1,day:1,time:1,exposure:1}
  assert.ok(marsh.water)
  grove.prepare(gl,v)
  const group=grove.scene.children.find(m=>m.isGroup)
  assert.ok(group.visible&&group.children.length)
  assert.equal(group.material.userData.rainforest.value.w,site.type==='glades'?-2:-1)
  const close=grove.scene.children.filter(m=>m.visible&&m.isInstancedMesh)
  assert.ok(close.some(m=>m.geometry.name.includes('Spanish moss')))
  count[site.type]=0
  for(const m of close.filter(m=>m.geometry.name.includes(' bark')))for(let i=0;i<m.count;i++){
   const p=new V().fromArray(m.instanceMatrix.array,16*i+12)
   if(Math.hypot(p.x,p.z)<81)count[site.type]++
  }
 }
 assert.ok(count.glades>0&&count.swamp>count.glades*4)
})
