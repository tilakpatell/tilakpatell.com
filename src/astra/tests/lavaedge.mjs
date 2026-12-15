import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {lookup} from '../expedition.js'
import {volcanoSites,volcanoPoint,vcShore,vcDrain} from '../volcano.js'
import {ventView} from '../ventviews.js'
import {prepareVent} from '../lava.js'
import {eruptionModel,shorelineSites} from '../eruption.js'
import {terrainHeight} from '../terrain.js'

const o=lookup('u1:mw:0:0')
const radial=(a,b)=>new Vector3(Math.cos(a)*Math.cos(b),Math.sin(b),Math.sin(a)*Math.cos(b))
function pose(vent){
 const {a,b,h}=ventView(o,vent,'flow')
 const v={obj:o,eye:radial(a,b),clearance:h/o.r}
 prepareVent(v)
 return v
}
test('Small spatter sits on the curved, measured streambed and remains inside the molten channel',()=>{
 for(const vent of volcanoSites(o)){
  const v=pose(vent),model=eruptionModel(o,vent,true)
  const q=v.lavaContact
  assert.equal(q.site.id,vent.id)
  assert.ok(v.hotEdge(0,0,0)<0)
  const cells=shorelineSites(model,q)
  assert.ok(cells.length>0&&cells.length<84)
  assert.equal(cells,shorelineSites(model,q))
  for(const c of cells){
   const depth=-Math.min(vcShore(c.u,c.w,vent.style),
    Math.max(Math.abs(vcDrain(c.u,c.w,vent.style))-vent.width,c.w,-c.w-vent.run))*q.chart.z*1000
   assert.ok(depth>=1.15&&depth<=6.6)
   const {a,b}=volcanoPoint(o,vent,c.u,c.w)
   const n=radial(a,b)
   const surface=o.r*(1+terrainHeight(n,o.k,o.seed,o.r,!!o.map,o.eq||o.temp||0))
   const base=new Vector3(c.x,c.y,c.z).applyMatrix3(model.axes).add(model.origin)
   assert.ok(base.distanceTo(n.multiplyScalar(surface))<1e-8)
  }
 }
})
test('Stable source IDs survive a camera cell transition, and no bank work persists at altitude or on cold worlds',()=>{
 const vent=volcanoSites(o)[1],v=pose(vent),m=eruptionModel(o,vent,true)
 const q=v.lavaContact
 const a=shorelineSites(m,q)
 const norm=p=>Math.hypot(p.u-q.chart.x,p.w-q.chart.y)*q.chart.z*1000
 const match=a.filter(p=>norm(p)<60)
 assert.ok(match.length>2)
 q.chart.y+=9/(q.chart.z*1000)
 const b=shorelineSites(m,q)
 assert.notEqual(b,a)
 for(const c of match)assert.ok(b.some(d=>c.seed===d.seed&&c.x===d.x&&c.y===d.y&&c.z===d.z))
 v.clearance=1/o.r;prepareVent(v)
 assert.equal(v.lavaContact,null)
 assert.deepEqual(shorelineSites(m,v.lavaContact),[])
 v.obj={...o,eq:320,temp:320};v.clearance=.003/o.r;prepareVent(v)
 for(const k of ['lavaContact','hotEdge','lavaField','ambientVent','ventKm'])assert.equal(v[k],null)
})
