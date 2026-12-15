import assert from 'node:assert/strict'
import test from 'node:test'
import {Vector3} from 'three'
import {climateAt} from '../climate.js'
import {terrainHeight} from '../terrain.js'
import {weatherClock,tracksUniforms} from '../meteorology.js'
import {milky,frame,J2000,DAY,rad} from '../catalog.js'
import {systemFor,updateGenerated} from '../generate.js'

const system=systemFor(milky,0),obj=system.planets[2]
const day=(Date.UTC(2026,4,17,15,21)-J2000)/DAY
updateGenerated(system,day)
const a=-147.84*rad,b=-61.84*rad
const n=new Vector3(Math.cos(b)*Math.cos(a),Math.sin(b),Math.cos(b)*Math.sin(a))
const site={
  obj,dayNumber:day,clearance:.33/obj.r,
  light:obj.localPos.clone().normalize().negate(),local:frame(obj,day).transpose()
}
function advance(s,seconds,days=0){
  const v={...site,time:seconds,dayNumber:day+days}
  weatherClock(s,v)
  return tracksUniforms(v).uIceDays
}

test('Glacial site stays cold and grounded when viewed from the air or at walking height',()=>{
  let height=terrainHeight(n,1,obj.seed,obj.r,false,obj.eq)*obj.r
  assert.ok(height>5)
  for(const km of [.002,.105,.330,7.5]){
    const c=climateAt({...site,eye:n.clone().multiplyScalar(1+(height+km)/obj.r)})
    assert.equal(c.biomeId,'glacier')
    assert.equal(c.water,false)
    assert.ok(c.temp<0&&c.snow>.8)
  }
})

test('Ice time lapse advances continuously without changing the astronomical date or the ground',()=>{
  const s={motion:'Cinematic',rate:1}
  const z0=terrainHeight(n,1,obj.seed,obj.r,false,obj.eq)
  const initial=advance(s,0),cinematic=advance(s,1)
  s.motion='Time lapse'
  const fast=advance(s,2)
  assert.ok(cinematic>initial)
  assert.ok(fast-cinematic>10*(cinematic-initial))
  const s2={motion:'Time lapse',rate:1}
  advance(s2,0)
  for(let i=1;i<=120;i++)advance(s2,i/120)
  assert.ok(Math.abs(advance(s2,1)-initial-(fast-cinematic))<1e-8)
  assert.equal(z0,terrainHeight(n,1,obj.seed,obj.r,false,obj.eq))
})

test('Ice clock honors pause, real speed, reduced motion and date changes',()=>{
  for(const s of [{motion:'Time lapse',rate:0},{motion:'Real time',rate:1},{motion:'Cinematic',rate:1,reduced:true}]){
    const initial=advance(s,0)
    assert.equal(initial,advance(s,60))
    assert.equal(initial+10,advance(s,61,10))
  }
})
