import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3 as V} from 'three'
import {terrainPatch,terrainHeight} from '../terrain.js'
import {localEvents,eruptionSite} from '../events.js'
import {lookup} from '../expedition.js'
import {makeNav,startDate} from '../nav.js'

const world=address=>lookup('u1:mw:'+address)
const solids=['0:0','0:1','0:2','0:6','0:2:0','0:5:0','13:2'].map(world)
const ground=(o,n)=>terrainHeight(n,o.k,o.seed,o.r,!!o.map,o.eq||o.temp||0)
function site(obj,up,metres) {
  const clearance=metres/(obj.r*1000)
  return {obj,clearance,eye:up.clone().multiplyScalar(1+ground(obj,up)+clearance)}
}

test('A vertical approach crossing an eye-coordinate tile keeps the same terrain sample on every solid class',()=>{
  assert.deepEqual([...new Set(solids.map(o=>o.k))].sort(),[0,1,2,6])
  for(const o of solids){
    const cell=2**Math.floor(Math.log2(1000*o.r))
    // Choose a point 1.25 chart units below an 8192-cell boundary.
    // At this longitude the former camera-relative origin would change
    // the tile between 90 m and 1 m, even without any lateral motion.
    const target=Math.floor(cell*.24/8192)*8192
    const up=z=>new V(Math.sqrt(.96-z*z),.2,z)
    let a=.03,b=.5
    for(let i=0;i<48;i++){
      const z=(a+b)/2,n=up(z)
      if(z*(1+ground(o,n))*cell < target-1.25)a=z
      else b=z
    }
    const views=[90,35,20,10,5,2,1].map(h=>site(o,up(a),h))
    assert.ok(views[0].eye.z*cell>target && views.at(-1).eye.z*cell<target,o.name)
    const ref=terrainPatch(views[0])
    for(const v of views){
      const p=terrainPatch(v)
      assert.ok(Math.hypot(p.u-ref.u,p.v-ref.v)<1e-4,o.name+' moved its terrain origin')
      assert.ok(p.slope.distanceTo(ref.slope)<1e-7,o.name+' changed its slope')
      // At longer range the smallest gravel is filtered out. The fine
      // surface and the contact datum coincide once those details resolve.
      if(v.clearance*o.r<=.01)assert.ok(Math.abs(p.height(0,0,0))<1e-8,o.name+' lost its contact datum')
      assert.ok(Math.abs((v.eye.length()-1-v.clearance-p.ground)*o.r*1000)<1e-6)
    }
  }
})

test('A probe 23 m away stays put while crossing the prime meridian',()=>{
  for(const o of solids){
    const pair=[-1,1].map(sign=>terrainPatch(site(o,new V(1,.2,sign*1e-11).normalize(),4)))
    const jump=Math.abs(pair[0].height(0,0,23)-pair[1].height(0,0,23))
    assert.ok(jump<.01,o.name+' moved its terrain by '+jump+' m')
  }
})

test('Terrain under a fixed probe survives a switch of the tangent projection',()=>{
  // Stand astride each pair of dominant axes. The last three components
  // give a probe direction that stays tangent at the crossing.
  for(const o of solids){
    for(const [point,probe] of [
      [[1,.2,1],[-17,0,17]],
      [[1,1,.2],[17,-17,0]],
      [[.2,1,1],[0,17,-17]],
      [[1,.2,-1],[17,0,17]]
    ]){
      const pair=[-1,1].map(sign=>{
        const up=new V(...point).addScaledVector(new V(...probe),sign*1e-12).normalize()
        return terrainPatch(site(o,up,4))
      })
      assert.notEqual(pair[0].i+pair[0].j,pair[1].i+pair[1].j)
      const jump=Math.abs(pair[0].height(...probe)-pair[1].height(...probe))
      assert.ok(jump<.01,o.name+' moved its terrain by '+jump+' m at '+point)
    }
  }
})

test('Guided landings retain the selected ground track and survive a loading hold',()=>{
  const previous={document:globalThis.document,innerWidth:globalThis.innerWidth,innerHeight:globalThis.innerHeight,window:globalThis.window}
  Object.assign(globalThis,{document:{hidden:false},innerWidth:1440,innerHeight:900,window:{addEventListener(){}}})
  try{
    for(const o of solids){
      const s={o,date:startDate,rate:1,speed:1,fov:43,offset:0}
      const app={state:s,view:{texture(){}},canvas:{addEventListener(){}},sound:{chime(){}}}
      const nav=app.nav=makeNav(app)
      nav.reset(o,{a:-160.2*Math.PI/180,b:-28.2*Math.PI/180,h:.51*o.r})
      const start=nav.tick(0)
      const surface=start.eye.clone().normalize()
      app.flight.launch()
      app.flight.land()
      for(let i=0;i<60;i++)assert.ok(nav.tick(0).eye.distanceTo(start.eye)<1e-10)
      for(let i=0;i<520 && !s.pilot.contact;i++){
        const old=s.h,v=nav.tick(1/30)
        assert.ok(s.h<=old+1e-8 && s.h>=.001)
        const error=v.eye.clone().normalize().distanceTo(surface)*o.r*1000
        assert.ok(error<.001,o.name+' drifted '+error+' m')
        if(s.h<.5)assert.ok(Math.abs((v.eye.length()-1-v.clearance-terrainPatch(v).ground)*o.r*1000)<1e-5)
      }
      assert.equal(s.pilot.contact?.crash,false,o.name)
      assert.ok(Math.abs(s.h-.001)<1e-8)
    }
  }finally{
    for(const [key,value] of Object.entries(previous)){
      if(value===undefined)delete globalThis[key]
      else globalThis[key]=value
    }
  }
})

test('Available field events respect solid surfaces, atmosphere, temperature and open water',()=>{
  const warm={temp:29,water:true,biomeId:'ocean',desert:0}
  const pelara=world('0:2'),moon=world('0:2:0'),gas=world('0:3'),lava=world('0:0')
  assert.deepEqual(localEvents(gas,warm,.1),[])
  assert.deepEqual(localEvents(moon,warm,.1),['quake'])
  assert.ok(localEvents(lava,warm,50).includes('eruption'))
  assert.ok(eruptionSite(lava)?.vent)
  const options=(c,h=.1)=>localEvents(pelara,{...warm,...c},h)
  assert.ok(options({}).includes('cyclone'))
  assert.ok(!options({biomeId:'freshwater'}).includes('cyclone'))
  assert.ok(options({temp:-12}).includes('blizzard'))
  assert.ok(!options({temp:-12}).includes('rain'))
  assert.ok(!options({},5).includes('cyclone'))
})
