import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3 as V} from 'three'
import {all,milky,AU,LY,frame} from '../catalog.js'
import {generatedCenter,generatedStar,systemFor,generatedById,generatedOrbit,updateGenerated} from '../generate.js'

const far={...milky,id:'gNGC 9999',r:42000*LY,pos:new V(5e8*LY,4e7*LY,3e8*LY),hub:'SBc',seed:62}
const near=(x,y,tol=1e-11)=>assert.ok(Math.abs(x-y)<=tol*Math.max(1,Math.abs(y)),x+' ≠ '+y)
const snapshot=o=>[o.id,o.name,o.kind,o.r,o.m,o.seed,o.spin,o.period,o.temp,o.pos.toArray(),o.localPos.toArray()]

test('Reconstruction at distant addresses is independent of visit order and leaves the catalog unchanged',()=>{
  const indices=[0,1,157,2**32+157,9876543210123,Number.MAX_SAFE_INTEGER]
  const galaxies=[milky,far]
  all.set(far.id,far)
  try {
    const size=all.size, positions=new Set()
    for(const g of galaxies)for(const i of indices){
      const host=systemFor(g,i)
      assert.deepEqual(host.pos,generatedCenter(g,i))
      assert.deepEqual(snapshot(host),snapshot(generatedStar(g,i)))
      assert.ok(host.pos.distanceTo(g.pos)<g.r)
      positions.add(host.pos.toArray().join(' '))
      systemFor(milky,301)
      assert.deepEqual(host.bodies.map(snapshot),systemFor(g,i).bodies.map(snapshot))
      for(const o of host.bodies)assert.deepEqual(snapshot(o),snapshot(generatedById(o.id)))
    }
    assert.equal(positions.size,indices.length*galaxies.length)
    assert.equal(all.size,size)
  }finally{all.delete(far.id)}
  for(const id of [null,false,'','u1:mw:08','u1:mw:1:-1','u1:mw:5e6','u1:s2:2','u2:mw:1','u1:mw:1:99','u1:mw:9007199254740992'])
    assert.equal(generatedById(id),undefined)
})

test('Opening system contains a temperate planet, its moon and a ringed giant with an ice moon',()=>{
  const host=systemFor(milky,0)
  const [lava,,home,gas]=host.planets
  assert.ok(lava.eq>1100&&lava.k===2)
  assert.ok(home.temp>273&&home.temp<310&&home.k===1&&home.moons.length)
  assert.ok(gas.rings&&gas.k===3&&gas.moons[0].k===6)
  assert.equal(home.moons[0].primary,home)
})

test('Kepler periods, apsides, axial tilt and host-relative motion survive galactic offsets',()=>{
  for(let i=0;i<120;i++){
    const s=systemFor(far,i)
    const day=-3276.124
    updateGenerated(s,day)
    for(const o of s.bodies.slice(1)){
      const center=o.primary||s
      const d=generatedOrbit(o,day)
      near(d.distanceTo(generatedOrbit(o,day+o.period))/d.length(),0,1e-9)
      near(o.localPos.distanceTo(d.clone().add(center.localPos))/d.length(),0,1e-9)
      near(generatedOrbit(o,day,0).length(),o.axis*AU*(1-o.e))
      near(generatedOrbit(o,day,Math.PI).length(),o.axis*AU*(1+o.e))
      near(o.period,2*Math.PI*Math.sqrt((o.axis*AU)**3/(398600.4418*(center.m+o.m)))/86400)
      const normal=new V().crossVectors(o.periDir,o.quadDir)
      near(normal.dot(o.pole),Math.cos(o.tilt*Math.PI/180))
      if(o.locked){
        const start=generatedOrbit(o,0).normalize().applyMatrix3(frame(o,0).transpose())
        const q=generatedOrbit(o,o.period/4).normalize().applyMatrix3(frame(o,o.period/4).transpose())
        assert.ok(start.dot(q)>.90)
      }
    }
  }
})

test('Stability and climate invariants across a 10000-system sample',()=>{
  const kinds=new Set()
  let satellites=0
  for(let i=0;i<10000;i++){
    const s=systemFor(milky,i)
    assert.ok(s.planets.length>=3)
    assert.equal(new Set(s.bodies.map(o=>o.name)).size,s.bodies.length)
    const checkSpacing=(orbits,parent,k)=>{
      for(let j=1;j<orbits.length;j++){
        const outer=orbits[j],inner=orbits[j-1]
        const hill=.5*(outer.axis+inner.axis)*Math.cbrt((inner.m+outer.m)/(3*parent.m))
        const gap=outer.axis*(1-outer.e)-inner.axis*(1+inner.e)
        assert.ok(gap>=(k-1e-9)*hill,outer.id)
      }
    }
    checkSpacing(s.planets,s,8)
    for(const p of s.planets)checkSpacing(p.moons,p,7)
    for(const o of s.bodies.slice(1)){
      kinds.add(o.k)
      const center=o.primary||s
      for(const val of [o.m,o.r,o.g,o.spin,o.axis,o.period,o.temp,o.eq,o.escape,o.density])assert.ok(val>0&&isFinite(val),o.id)
      assert.ok(o.axis*AU*(1-o.e)>2.44*o.r*Math.cbrt(center.m/o.m),o.id)
      if(o.primary){
        satellites++
        assert.ok(o.axis*(1+o.e)<.4*o.primary.hill,o.id)
        assert.equal(o.period,o.spin)
      }
      if(o.rings)assert.ok(o.hill*AU*.39>2.6*o.r)
      if(o.k===6)assert.ok(o.temp<273,o.id)
      if(o.k===1)assert.ok(o.temp>250&&o.temp<348,o.id)
      near(o.g,398600.4418*1000*o.m/(o.r*o.r))
      near(o.eq,278.33*((1-o.albedo)*s.luminosity/(o.primary||o).axis**2)**.25)
    }
  }
  assert.equal(kinds.size,7)
  assert.ok(satellites>10000)
})
