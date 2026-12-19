import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3 as V} from 'three'
import {terrainPatch,terrainHeight} from '../terrain.js'
import {lookup} from '../expedition.js'
import {elevations,setElevations} from '../elevate.js'

// Elevation 'true-ground': the near ground is the world's own ground, wherever the eye is: a point's
// drawn height (terrainPatch's height, the CPU twin of the shader's near
// march) lands on terrainHeight at that point, not on a plane through the
// eye's foot. The plane moved hills by 10 to 21 m as they were passed
// (docs/superpowers/evidence/terrain-from-the-air/README.md). Within 15 cm: a
// few centimetres remain on steep rock, where the crater atlases' 8-bit
// facets make the ground's own height step.
const solids=['0:0','0:1','0:2','0:6','0:2:0','0:5:0','13:2'].map(a=>lookup('u1:mw:'+a))
const ground=(o,n)=>terrainHeight(n,o.k,o.seed,o.r,!!o.map,o.eq||o.temp||0)
// each test turns the switch on for itself and puts the list back
function withTrueGround(body){
  const before=elevations()
  setElevations([...before,'true-ground'])
  try{body()}finally{setElevations(before)}
}
function site(o,up,metres){
  const clearance=metres/(o.r*1000)
  return {obj:o,clearance,eye:up.clone().multiplyScalar(1+ground(o,up)+clearance)}
}

test('Near ground drawn on the world, not on the plane through the eye',()=>withTrueGround(()=>{
  assert.deepEqual([...new Set(solids.map(o=>o.k))].sort(),[0,1,2,6])
  for(const o of solids){
    const R=o.r*1000
    let worst=0,plane=0,checked=0
    for(let k=0;k<12;k++){
      const up=new V(Math.sin(k*1.7+.3),Math.cos(k*2.3)*.6,Math.cos(k*1.7+.3)).normalize()
      if(o.k===1&&ground(o,up)*R<2)continue
      // 300 m up: the near patch's own detail is faded out on every kind, so the drawn ground is the base alone
      const p=terrainPatch(site(o,up,300))
      const tx=up.clone().cross(Math.abs(up.y)>.8?new V(1,0,0):new V(0,1,0)).normalize(),ty=up.clone().cross(tx)
      const foot=up.clone().multiplyScalar(R*(1+p.ground))
      for(const d of [60,240,500,900])for(let a=0;a<4;a++){
        const off=tx.clone().multiplyScalar(Math.cos(a*1.57+.4)*d).addScaledVector(ty,Math.sin(a*1.57+.4)*d)
        const h=p.height(off.x,off.y,off.z)
        const X=foot.clone().add(off).addScaledVector(up,h)
        const err=X.length()-R*(1+ground(o,X.clone().normalize()))
        worst=Math.max(worst,Math.abs(err))
        plane=Math.max(plane,Math.abs(off.dot(p.slope)-.5*d*d/R-(X.length()-R*(1+p.ground))))
        checked++
      }
    }
    assert.ok(checked>=24,o.name)
    assert.ok(worst<.15,`${o.name}: the drawn ground is ${worst.toFixed(3)} m off the world's`)
    // and the plane it replaces would have been metres off on the same points
    assert.ok(plane>1,`${o.name}: the plane was only ${plane.toFixed(2)} m off`)
  }
}))

test('A fixed point keeps its height as the eye passes it and climbs',()=>withTrueGround(()=>{
  for(const o of solids){
    const R=o.r*1000
    const up=new V(.3,.5,.8).normalize()
    const tx=up.clone().cross(new V(0,1,0)).normalize()
    const target=up.clone().multiplyScalar(R).addScaledVector(tx,400).normalize()
    const truth=R*(1+ground(o,target))
    let worst=0
    for(const [along,metres] of [[-600,300],[-200,300],[0,300],[300,300],[0,360],[0,500]]){
      const eyeUp=up.clone().multiplyScalar(R).addScaledVector(tx,along).normalize()
      const p=terrainPatch(site(o,eyeUp,metres))
      const foot=eyeUp.clone().multiplyScalar(R*(1+p.ground))
      // the target's tangent offset from this eye's foot
      const T=target.clone().multiplyScalar(truth)
      const off=T.clone().sub(foot);off.addScaledVector(eyeUp,-off.dot(eyeUp))
      const X=foot.clone().add(off).addScaledVector(eyeUp,p.height(off.x,off.y,off.z))
      worst=Math.max(worst,Math.abs(X.length()-R*(1+ground(o,X.clone().normalize()))))
    }
    assert.ok(worst<.15,`${o.name}: a point 400 m off moved ${worst.toFixed(3)} m`)
  }
}))

test('With the switch off the near ground is the plane it always was',()=>{
  const o=solids[0],R=o.r*1000
  const up=new V(.3,.5,.8).normalize()
  const p=terrainPatch(site(o,up,300))
  const tx=up.clone().cross(new V(0,1,0)).normalize().multiplyScalar(500)
  assert.ok(Math.abs(p.height(tx.x,tx.y,tx.z)-(tx.dot(p.slope)-.5*500*500/R))<1e-9)
})
