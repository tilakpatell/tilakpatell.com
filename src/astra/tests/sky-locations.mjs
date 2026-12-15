import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3 as V} from 'three'
import {all, AU, LY, PC, milky, sun} from '../catalog.js'
import {galaxyProfile, skyField} from '../skyfield.js'
import {fieldPick, resident} from '../fieldstars.js'
import {lookup} from '../expedition.js'
import {optics} from '../darksites.js'

const g=all.get('x1')
const close=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<=tol,a+' differs from '+b)
const pc=f=>f.uSector.clone().multiplyScalar(40).add(f.uPc)
function view(x){
  const v={obj:{galaxy:g},pos:g.pos.clone().addScaledVector(new V(x,-10,15),PC),
    scale:{y:.4},h:2160,starPower:1}
  return {...v,skyField:skyField(v)}
}

test('The Solar survey fades with distance and local stars follow their galaxy',()=>{
  const at=d=>skyField({obj:sun,pos:new V(d*LY,0,0)})
  const near=at(0),mid=at(420),far=at(1300)
  assert.equal(near.surveyGain,1)
  assert.equal(near.uResidents.x,0)
  assert.ok(mid.surveyGain>0&&mid.surveyGain<1)
  assert.ok(mid.uDiscEye.w>0&&mid.uDiscEye.w<1)
  assert.equal(far.uDiscEye.w,1)
  assert.equal(far.surveyGain,0)
  assert.ok(far.uResidents.x>0)
  close(near.uSpace.determinant(),1,1e-6)
  assert.equal(galaxyProfile(milky).disk.w,0)
  assert.ok(galaxyProfile(all.get('x3')).disk.w>1)
  assert.notEqual(near.uCloudKey.z,view(0).skyField.uCloudKey.z)
  const outside=skyField({obj:{galaxy:g},pos:g.pos.clone().add(new V(g.r*2,0,0))})
  assert.equal(outside.uResidents.x,0)
  assert.equal(outside.uFade,0)
})

test('AU motion survives a remote galaxy origin and negative cell boundaries',()=>{
  const eye=x=>skyField({obj:{galaxy:g,pos:g.pos},pos:g.pos,cameraSystem:new V(x*AU,-40*PC-AU,0)})
  const a=eye(-1),b=eye(1)
  assert.deepEqual(a.uSector.toArray(),[-1,-2,0])
  assert.deepEqual(b.uSector.toArray(),[0,-2,0])
  close(pc(a).y,-40-AU/PC)
  close(pc(b).x-pc(a).x,2*AU/PC,1e-13)
  assert.ok(a.uDiscEye.x<0&&b.uDiscEye.x>0)
  assert.equal(a.surveyGain,0)
})

test('A visible star stays pickable across sector changes and hides inside its own system',()=>{
  const a=view(39.9999),b=view(40.0001)
  assert.equal(a.skyField.uSector.x+1,b.skyField.uSector.x)
  let id
  for(let i=0;i<80;i++){
    const s=resident('s1:x1:1:-1:0:'+i)
    if(fieldPick(a,s.pos.clone().sub(a.pos).normalize(),s.id)){id=s.id;break}
  }
  assert.ok(id)
  const star=lookup(id)
  for(const v of [a,b]){
    const ray=star.pos.clone().sub(v.pos).normalize()
    const hit=fieldPick(v,ray)
    assert.equal(hit.index,id)
    close(hit.distance,star.pos.distanceTo(v.pos)/LY,.001)
    assert.equal(fieldPick(v,ray,'s1:mw:0:0:0:0'),null)
    assert.equal(fieldPick({...v,starPower:0},ray,id),null)
    const inside={...v,obj:star.bodies[1],cameraSystem:v.pos.clone().sub(star.pos)}
    inside.skyField=skyField(inside)
    assert.ok(inside.skyField.uResidents.w>0)
    assert.equal(fieldPick(inside,ray,id),null)
  }
})

test('Field star, planet and moon addresses survive cache eviction and reject aliases',()=>{
  const star=lookup('s1:x1:1:-1:0:0'),moon=star.bodies.find(o=>o.primary)
  assert.ok(star.generated&&star.fieldStar&&moon)
  assert.equal(lookup(moon.primary.id),moon.primary)
  assert.equal(lookup(moon.id),moon)
  for(let i=1;i<18;i++)lookup('s1:x1:1:-1:0:'+i)
  const restored=lookup(moon.id)
  assert.notEqual(restored,moon)
  assert.equal(restored.name,moon.name)
  assert.equal(restored.primary.id,moon.primary.id)
  assert.equal(restored.star.id,star.id)
  assert.deepEqual(restored.star.pos,star.pos)
  for(const id of ['s1:mw:0:00:1:1','s1:mw:0:0:0:384','s1:x1:1:-1:0:-1',
    's1:x1:1:-1:0:0:999','s1:no-such-galaxy:0:0:0:1','s1:mw:9999999:0:0:1']){
    assert.equal(lookup(id),undefined)
  }
})

test('Black hole sites preserve host coordinates and Schwarzschild optical scaling',()=>{
  for(const kind of [3,4,5]){
    const o=lookup('lens:x1:'+kind)
    assert.equal(o.hostGalaxy,g)
    assert.equal(o.hole,kind)
    assert.equal(o.pos.equals(g.pos),kind!==3)
    close(o.rs/o.mass,2.95325)
    const inner=optics(o,0),near=optics(o,2*o.rs),far=optics(o,1e6*o.rs)
    assert.ok(inner.diameter<=180&&inner.diameter>near.diameter&&near.diameter>far.diameter)
    close(near.lapse,Math.SQRT1_2)
    close(far.diameter*Math.PI/180*1e6,3*Math.sqrt(3),3e-6)
    close(far.lightTime/o.rs,1/299792.458)
  }
  for(const id of ['lens:x1:03','lens:x1:6','lens:x1:4:0'])assert.equal(lookup(id),undefined)
})
