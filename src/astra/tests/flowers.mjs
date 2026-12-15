import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {flowerGeometry} from '../flowers.js'
import {ecoCover} from '../ecology.js'
import {createGrove} from '../grove.js'
import {frame,milky,rad,J2000,DAY} from '../catalog.js'
import {systemFor,updateGenerated} from '../generate.js'
import {terrainHeight,terrainPatch,forestCover} from '../terrain.js'
import {biomeSites} from '../biomes.js'
import {climateAt} from '../climate.js'

const dayNumber=(Date.UTC(2026,4,17,15,21)-J2000)/DAY
const home=updateGenerated(systemFor(milky,0),dayNumber).planets[2]
const context=new Proxy({}, {get:()=>()=>{}})
globalThis.document={createElement(){return {getContext:()=>context}}}
const grove=createGrove(()=>new T.Texture())
delete globalThis.document
const gl={clear(){},setRenderTarget(){},render(scene,cam){if(cam.isPerspectiveCamera)this.scene=scene}}
function site(id,meters=1.6){
 const {a:lon,b:lat}=biomeSites.find(s=>s.biomeId===id)
 const a=lon*rad,b=lat*rad,eye=new T.Vector3(Math.cos(a)*Math.cos(b),Math.sin(b),Math.sin(a)*Math.cos(b))
 const clearance=meters/(home.r*1000)
 eye.multiplyScalar(1+terrainHeight(eye,1,home.seed,home.r,false,home.eq||home.temp)+clearance)
 const v={obj:home,eye,clearance,local:frame(home,dayNumber).transpose(),dayNumber,
   light:home.localPos.clone().normalize().negate(),view:new T.Matrix3(),scale:new T.Vector2(.8,.44),
   quality:1,day:1,time:1,exposure:1,w:1280,h:720}
 v.climate=climateAt(v)
 v.forest=ecoCover(v.climate,Math.max(v.climate.jungle,forestCover(v)))
 return v
}
function plants(v){
 grove.prepare(gl,v)
 grove.draw(gl)
 return gl.scene.children.filter(m=>m.visible&&m.isInstancedMesh&&m.geometry.name.startsWith('Flora'))
}
test('Modeled petal and leaf surfaces are indexed, deterministic, varied and rooted below the ground',()=>{
 for(const name of ['heliconia','bromeliad','maranta','aloe','agave','coneflower','golden','lupine','trillium','oxeye','poppy','campion','iris']){
  const g=flowerGeometry(name)
  assert.ok(g.index.count>260&&g.index.count<2800,name)
  for(const a of Object.values(g.attributes)){
   assert.equal(a.count,g.attributes.position.count)
   assert.ok(a.array.every(Number.isFinite))
  }
  g.computeBoundingBox()
  assert.ok(g.boundingBox.min.y<0&&g.boundingBox.max.y>.1)
  assert.ok(g.index.array.every(i=>i<g.attributes.position.count))
  assert.deepEqual(g.attributes.position.array,flowerGeometry(name).attributes.position.array)
  assert.notDeepEqual(g.attributes.position.array,flowerGeometry(name,1).attributes.position.array)
 }
})
test('Scenic colonies follow individual terrain probes and stay within a bounded geometry budget',()=>{
 const native={grassland:'coneflower',rainforest:'heliconia',temperate:'trillium',savanna:'golden',wetland:'iris',
   taiga:'lupine',alpine:'campion',tundra:'campion',desert:'aloe'}
 for(const [id,name] of Object.entries(native)){
  const v=site(id),list=plants(v)
  assert.ok(v.forest>.043&&list.some(m=>m.geometry.name.endsWith(name)),id)
  const {up,i,height}=terrainPatch(v)
  const ex=new T.Vector3()
  ex[i]=1;ex.projectOnPlane(up).normalize()
  const ez=up.clone().cross(ex)
  let triangles=0
  for(const m of list){
   assert.ok(m.count>0&&m.count<m.instanceMatrix.count)
   assert.ok(m.instanceMatrix.array.every(Number.isFinite))
   triangles+=m.count*m.geometry.index.count/3
   for(let k=0;k<m.count;k++){
    const p=new T.Vector3().fromArray(m.instanceMatrix.array,k*16+12)
    const offset=ex.clone().multiplyScalar(p.x).addScaledVector(ez,p.z)
    const buried=height(offset.x,offset.y,offset.z)-p.y
    assert.ok(buried>0&&buried<.04,id+' '+buried)
   }
  }
  assert.ok(triangles<195000&&list.length<=8,id)
 }
})
test('Dry worlds, closed snow cover, the sea and aerial views exclude wildflowers',()=>{
 assert.equal(ecoCover({biomeId:'desert',cover:0}),0)
 for(const id of ['ocean','freshwater','glacier','salt','mineral'])assert.equal(plants(site(id)).length,0)
 assert.equal(plants(site('grassland',53)).length,0)
 const frozen=site('grassland')
 frozen.climate.snow=1
 assert.equal(plants(frozen).length,0)
 const barren=site('desert')
 barren.obj={...home,k:2,id:'dry-rock'}
 assert.equal(plants(barren).length,0)
})
test('Colony identities remain stable across a chart wrap, wind and quality changes',()=>{
 const obj={id:'wrapped',seed:73,k:1,r:6371,map:'earth'}
 function roots(z){
  const v=site('grassland')
  v.obj=obj;v.clearance=.0016/obj.r;v.forest=.91
  v.eye.set(1+v.clearance,0,z/(1000*obj.r))
  v.climate.wind=z<0?2:26;v.quality=z<0?.2:1
  const ids=new Set()
  for(const m of plants(v))for(let k=0;k<m.count;k++){
   const p=new T.Vector3().fromArray(m.instanceMatrix.array,k*16+12)
   if(Math.hypot(p.x,p.z)<12)ids.add(m.id+'/'+(p.x+z).toFixed(2)+'/'+p.z.toFixed(2))
  }
  return ids
 }
 const first=roots(-.08),next=roots(.08)
 assert.ok(first.size>55)
 assert.ok([...first].filter(id=>next.has(id)).length>.94*first.size)
})
