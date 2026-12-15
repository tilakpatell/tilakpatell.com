import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {frame,earth,milky,solar,rad,J2000,DAY,updateSolar} from '../catalog.js'
import {updateGenerated,systemFor} from '../generate.js'
import {inlandWater,terrainHeight} from '../terrain.js'
import {climateAt} from '../climate.js'
import {biomeSites} from '../biomes.js'

const dayNumber=(Date.UTC(2026,4,17,15,21)-J2000)/DAY
updateSolar(dayNumber)
const host=updateGenerated(systemFor(milky,0),dayNumber),pelara=host.planets[2]
function view(obj,a,b,h=.002){
  a*=rad;b*=rad
  const eye=new Vector3(Math.cos(a)*Math.cos(b),Math.sin(b),Math.sin(a)*Math.cos(b))
  const z=terrainHeight(eye,obj.k,obj.seed,obj.r,!!obj.map,obj.eq||obj.temp)
  eye.multiplyScalar(1+z+h/obj.r)
  const light=(obj.localPos||obj.pos).clone().normalize().negate()
  return {obj,eye,light,local:frame(obj,dayNumber).transpose(),dayNumber,clearance:h/obj.r}
}
const required='rainforest temperate grassland savanna tundra taiga alpine coast wetland desert volcanic glacier salt fungal luminous mineral alien freshwater ocean'.split(' ')
const unusual=new Set(['fungal','luminous','alien','mineral'])
test('Every scenic ecosystem is naturally classified and sunlit at the preset epoch',()=>{
  assert.deepEqual(biomeSites.map(p=>p.biomeId).sort(),required.slice().sort())
  for(const p of biomeSites){
    const o=host.bodies.find(o=>o.id===p.id)
    const v=view(o,p.a,p.b,p.h),c=climateAt(v)
    assert.equal(c.biomeId,p.biomeId,p.biome+' classified as '+c.biome)
    assert.equal(c.biome,p.biome)
    const angle=Math.asin(v.eye.clone().normalize().dot(v.light.clone().applyMatrix3(v.local)))/rad
    assert.ok(angle>5,p.biome+' sun elevation '+angle)
    if(unusual.has(c.biomeId))assert.ok(c.cover>.45,p.biome+' sparse')
    if(c.biomeId==='freshwater')assert.ok(c.water&&inlandWater(v).edge<0)
    if(c.biomeId==='wetland')assert.ok(!c.water&&inlandWater(v).edge>0&&inlandWater(v).edge<.2)
    if(c.biomeId==='glacier')assert.ok(c.snow>.85&&c.temp<0)
    if(c.biomeId==='salt')assert.ok(c.slope<.02&&c.moisture<.18)
    for(const [da,db] of [[.0001,0],[-.0001,0],[0,.0001],[0,-.0001]]){
      assert.equal(climateAt(view(o,p.a+da,p.b+db)).biomeId,c.biomeId,p.biome+' local continuity')
    }
    assert.equal(climateAt({...v,dayNumber:dayNumber+1}).biomeId,c.biomeId)
  }
})
test('Regional diversity, bounded ecosystem fields and longitude wrapping',()=>{
  const ids=new Set()
  let land=0,rare=0
  for(let b=-81;b<=81;b+=3){
    assert.equal(climateAt(view(pelara,-180,b)).biomeId,climateAt(view(pelara,180,b)).biomeId)
    for(let a=-180;a<180;a+=3){
      const c=climateAt(view(pelara,a,b))
      assert.ok(required.includes(c.biomeId))
      ids.add(c.biomeId)
      if(!c.water)land++
      if(unusual.has(c.biomeId))rare++
      assert.ok(Number.isFinite(c.slope)&&c.slope>=0)
      for(const k of ['moisture','mineral','cover'])assert.ok(c[k]>=0&&c[k]<=1,k)
      if(c.water)assert.equal(c.cover,0)
    }
  }
  assert.ok(ids.size>=15&&rare>0&&rare<.1*land)
})
test('Fictional formations and alien life stay on generated worlds',()=>{
  for(let a=-170;a<=170;a+=7)for(let b=-80;b<=80;b+=10){
    const c=climateAt(view(earth,a,b),[42,88,39])
    assert.ok(!unusual.has(c.biomeId))
  }
  assert.equal(climateAt(view(earth,17,20),[219,164,111]).biomeId,'desert')
  assert.equal(climateAt({obj:solar[9]}).biomeId,'airless')
  assert.equal(climateAt(view(pelara,-63.955,3.33)).biomeId,'rainforest')
  const generated=new Set()
  for(let i=1;i<=40;i++){
    const system=updateGenerated(systemFor(milky,i),dayNumber)
    for(const o of system.planets.filter(o=>o.k===1)){
      for(let a=-173;a<180;a+=15)for(let b=-64;b<65;b+=12){
        generated.add(climateAt(view(o,a,b)).biomeId)
      }
    }
  }
  assert.ok(generated.size>=9&&[...generated].some(id=>unusual.has(id)))
})
