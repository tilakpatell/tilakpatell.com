import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Matrix3,Vector2,Vector3 as V} from 'three'
import {milky,J2000,DAY,frame,rad} from '../catalog.js'
import {systemFor,updateGenerated} from '../generate.js'
import {climateAt} from '../climate.js'
import {iceMotion,iceShape,iceField,createIcebergs} from '../icebergs.js'

const {sin,cos}=Math
const day=(Date.UTC(2026,4,17,15,21)-J2000)/DAY
const obj=updateGenerated(systemFor(milky,0),day).planets[2]
const n=(a,b)=>new V(cos(a*rad)*cos(b*rad),sin(b*rad),sin(a*rad)*cos(b*rad))
const site=n(-48,-58),R=obj.r*1000

test('Calved ice has a cut edge below the water plane, finite ridges and a bounded triangle count',()=>{
 const crowns=new Set()
 for(let i=0;i<16;i++){
  const g=iceShape(i)
  g.computeBoundingBox()
  assert.ok(g.boundingBox.min.y<-.8&&g.boundingBox.max.y>.33)
  assert.ok(g.index.count/3<7400)
  assert.ok(g.index.array.every(k=>k<g.attributes.position.count))
  assert.ok(Object.values(g.attributes).every(a=>a.array.every(Number.isFinite)))
  crowns.add(g.boundingBox.max.y)
  assert.deepEqual(g.attributes.position.array,iceShape(i).attributes.position.array)
 }
 assert.ok(crowns.size>12)
})

test('The passage is stable as the observer moves and warm regions are clear',()=>{
 const field=iceField(obj,site)
 assert.ok(field.length>30&&field.some(p=>p.h>40))
 const aligned=p=>[p.i,p.phase,...p.n].join('/')
 const ids=new Set(iceField(obj,site.clone().addScaledVector(n(42,0),130/R).normalize()).map(aligned))
 for(const p of field)if(site.distanceTo(p.n)*R<1000)assert.ok(ids.has(aligned(p)))
 assert.equal(iceField(obj,n(10,1)).length,0)
 assert.equal(iceField({...obj,k:2},site).length,0)
 const a=iceMotion(4,33,1),b=iceMotion(4,33,2)
 assert.notDeepEqual(a,b)
 assert.ok(a.every((x,i)=>Math.abs(x-b[i])<.16))
})

test('Wet, daylit passage projects correctly with the surface camera and only draws in open water',()=>{
 const local=frame(obj,day).transpose(),global=local.clone().transpose()
 const up=site.clone().applyMatrix3(global),east=n(42,0).applyMatrix3(global)
 const north=east.clone().cross(up).negate()
 const right=east.clone().multiplyScalar(cos(1.12)).addScaledVector(north,-sin(1.12))
 const dir=north.clone().multiplyScalar(cos(1.12)).addScaledVector(east,sin(1.12)).addScaledVector(up,.025).normalize()
 const view=new Matrix3().fromArray([...right,...right.clone().cross(dir),...dir])
 const v={obj,local,view,eye:site.clone().multiplyScalar(1+13/R),dayNumber:day,
   time:0,light:obj.localPos.clone().normalize().negate(),scale:new Vector2(.75,.43)}
 v.climate=climateAt(v)
 assert.equal(v.climate.biomeId,'ocean')
 assert.ok(v.climate.temp<2&&v.climate.cloud<.3)
 let draws=0
 const draw=createIcebergs(),gl={render(scene){
  draws++
  let tris=0
  for(const mesh of scene.children){
   if(!mesh.visible)continue
   assert.ok(mesh.count>0&&mesh.count<=mesh.instanceMatrix.count)
   assert.ok(mesh.instanceMatrix.array.every(Number.isFinite))
   tris+=mesh.count*mesh.geometry.index.count/3
  }
  assert.ok(tris<420000)
  const mesh=scene.children[1]
  const center=new V().fromArray(mesh.instanceMatrix.array,12).applyMatrix3(mesh.material.uniforms.toCamera.value)
  assert.ok(center.x< -20&&center.x> -41&&center.z>135&&center.z<150)
 }}
 draw(gl,v)
 draw(gl,{...v,climate:{water:false}})
 draw(gl,{...v,climate:{water:true,biomeId:'freshwater'}})
 assert.equal(draws,1)
})
