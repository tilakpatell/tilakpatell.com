import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3 as V} from 'three'
import {milky,frame,AU} from '../catalog.js'
import {systemFor,generatedById,updateGenerated} from '../generate.js'
import {climateAt} from '../climate.js'
import {radiativeTemperature,transport} from '../worlds.js'

const near=(x,y,tol=1e-9)=>assert.ok(Math.abs(x-y)<=tol*Math.max(1,Math.abs(y)),x+' ≠ '+y)
const visit=key=>generatedById('u1:mw:'+key)

test('Generated climates reconstruct by address and pressure balances over a scale height',()=>{
  const regimes=new Set()
  for(let i=0;i<320;i++){
    const s=systemFor(milky,i)
    for(const o of s.bodies.slice(1)){
      const w=o.world
      if(!regimes.has(w.regime))assert.deepEqual(visit(o.id.slice(6)).world,w)
      regimes.add(w.regime)
      near(o.atmosphericDensity*o.g*o.scaleHeight*1e3,o.pressure*1e5)
      for(const x of [o.cloud,w.haze,w.redistribution,...o.ray])assert.ok(x>=0&&x<=1)
      assert.ok(w.jet>=.5&&w.jet<=1.45)
      if(!o.air){
        assert.deepEqual(o.ray,[0,0,0])
        assert.equal(o.cloud,0)
        assert.equal(w.condensate,'None')
      }
      if(o.primary)assert.equal(w.stellarLock,false)
    }
  }
  assert.ok(regimes.size>=20)
  assert.equal(visit('0:2').seed,614)
  assert.equal(visit('0:2').cloud,.56)
})

test('Redistribution conserves the absorbed stellar budget and respects orbital distance',()=>{
  assert.equal(transport(0,310,.2),0)
  assert.ok(transport(1,310,1)>transport(.1,310,1))
  assert.ok(transport(1,310,1)>transport(1,820,1))
  for(const key of ['0:2:0','0:1','13:2','3:3','295:0']){
    const o=visit(key)
    let power=0
    // Midpoints in cos(incidence) sample equal spherical areas.
    for(let i=0;i<100;i++)power+=(radiativeTemperature(o,(i+.5)/50-1)-o.greenhouse)**4/100
    const ratio=(o.primary||o).axis*AU/o.localPos.length()
    near(power,o.eq**4*ratio**2+o.internalHeat**4)
  }
  const moon=visit('0:2:0'),eye=new V(1,0,0)
  const night=climateAt({obj:moon,eye,light:new V(-1,0,0)})
  const day=climateAt({obj:moon,eye,light:new V(1,0,0)})
  assert.ok(day.temp-night.temp>180&&night.temp>-273.15)
  assert.equal(day.wind+night.wind+day.precipitation+night.precipitation,0)
})

test('Synchronous ocean convection follows the star, without moving the regional biome',()=>{
  const o=visit('13:2'),c=o.world.substellar
  const day=climateAt({obj:o,eye:c,light:c})
  const night=climateAt({obj:o,eye:c,light:c.clone().negate()})
  assert.ok(day.temp>night.temp)
  assert.ok(day.cloud>=night.cloud)
  assert.equal(day.biomeId,night.biomeId)
  for(let j=0;j<30;j++){
    const d=j*o.period/30
    updateGenerated(o,d)
    const light=o.localPos.clone().negate().normalize().applyMatrix3(frame(o,d).transpose())
    assert.ok(light.dot(c)>.95)
  }
})

test('Cold methane, salt-contaminated ice and silicate clouds separate optically',()=>{
  const smog=visit('109:6:1'),ice=visit('0:3:0'),salt=visit('0:3:1')
  const giant=visit('295:0'),cold=visit('0:3')
  assert.match(smog.composition,/methane/i)
  assert.ok(smog.ray[0]>smog.ray[2]*3)
  assert.match(salt.chemistry,/salts/)
  assert.notEqual(salt.tint,ice.tint)
  assert.match(giant.world.condensate,/Silicates/)
  assert.match(cold.world.condensate,/Ammonia/)
  assert.notDeepEqual(giant.ray,cold.ray)
})
