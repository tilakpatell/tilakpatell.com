import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3 as V} from 'three'
import {reachFlow} from '../lakes.js'
import {lookup} from '../expedition.js'
import {drainage,terrainHeight,inlandWater} from '../terrain.js'

const obj=lookup('u1:mw:0:2')
const {uBasins,uDownstream}=drainage(obj)
const drop=uBasins[3]-uDownstream[3]
const source=new V().fromArray(uBasins)
const outlet=new V().fromArray(uDownstream)
const projection=8.5/obj.r
const rad=Math.PI/180
function site(a,b){
  const eye=new V(Math.cos(b*rad)*Math.cos(a*rad),Math.sin(b*rad),Math.cos(b*rad)*Math.sin(a*rad))
  const lake=inlandWater({eye,obj})
  assert.ok(lake&&lake.edge<0)
  const elevation=terrainHeight(eye,obj.k,obj.seed,obj.r,false,obj.eq)
  assert.ok(Math.abs(elevation-lake.water*projection)<1e-8)
  const u=eye.dot(outlet)/projection
  return {...reachFlow(u,drop,lake.edge*8500),eye,u}
}
test('A glacial lake, steep reach and terminal pool occupy the same downward watershed',()=>{
  const lake=site(-44.0569127,-13.4770689)
  const rapids=site(-44.2438481,-14.0423482)
  const pool=site(-44.4357623,-14.4482430)
  assert.ok(Math.abs(source.dot(lake.eye)-1)<1e-5)
  assert.equal(lake.channel,0)
  assert.equal(pool.channel,0)
  assert.ok(rapids.grade>.02&&rapids.speed>4)
  assert.ok(rapids.speed>10*lake.speed&&rapids.speed>10*pool.speed)
})
test('Hydraulic grade matches the actual change in watershed height on a short reach',()=>{
  const {u,eye,grade}=site(-44.2438481,-14.0423482)
  const offset=1/(obj.r*1000)
  const height=k=>inlandWater({obj,eye:eye.clone().addScaledVector(outlet,k*offset).normalize()}).water*8500
  const slope=(height(-1)-height(1))*.5
  assert.ok(Math.abs(slope-grade)<.0001)
  assert.ok(reachFlow(u,drop,-100,1).speed>reachFlow(u,drop,-100,-1).speed)
  assert.ok(reachFlow(u,drop,-100).speed>reachFlow(u,drop,-3).speed)
})
test('Outlet velocity remains continuous where the bed grade or channel width changes',()=>{
  for(const point of [.69,1.21,1.30,13.18,13.49,14.03]){
    const before=reachFlow(point-1e-9,drop,-42)
    const after=reachFlow(point+1e-9,drop,-42)
    assert.ok(Math.abs(before.speed-after.speed)<.001)
    assert.ok(before.speed>0&&after.speed>0)
  }
})
