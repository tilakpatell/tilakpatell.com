import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {COVER,coverFrame} from '../weathercover.js'

test('the weather’s level frame turns onto the grove’s by a rotation, the same ground under the camera',()=>{
  for(const [eye,i] of [[[0,1,0],0],[[0,1,0],2],[[.3,.9,.2],0],[[-.5,.4,.75],2],[[.8,-.3,.5],1]]){
    const up=new T.Vector3(...eye).normalize()
    const {rot:[a,b,c,d],ex,ez}=coverFrame({up,i},new T.Vector3(...eye))
    // (orthonormal, no mirror: a pure turn in the ground's plane)
    assert.ok(Math.abs(a*a+b*b-1)<1e-9&&Math.abs(c*c+d*d-1)<1e-9,'unit rows')
    assert.ok(Math.abs(a*c+b*d)<1e-9,'orthogonal rows')
    assert.ok(Math.abs(Math.abs(a*d-b*c)-1)<1e-9,'a turn or a mirror of one')
    // (both frames' level axes lie on the ground's plane)
    assert.ok(Math.abs(ex.dot(up))<1e-9&&Math.abs(ez.dot(up))<1e-9)
  }
  // (the map covers the particles' nearer volumes: the 8 and 24 m cells and most of the 72 m one)
  assert.ok(COVER.half>=48)
})

test('takes the patch’s axis as terrainPatch gives it, a letter, and lays its axes as the grove does',()=>{
  // (terrainPatch's `i` is 'x' or 'z'; grove.js's prepare sets ex[i]=1: the cover's frame must be the grove's.
  // A number here threw "index is out of range: x" inside Astra's draw, and no hosted planet with woods came up)
  for(const [eye,i] of [[[0,1,0],'x'],[[0,1,0],'z'],[[.3,.9,.2],'x'],[[-.5,.4,.75],'z'],[[.8,-.3,.5],'x']]){
    const up=new T.Vector3(...eye).normalize()
    const {ex,ez}=coverFrame({up,i},new T.Vector3(...eye))
    const grove=new T.Vector3();grove[i]=1;grove.projectOnPlane(up).normalize()
    assert.ok(ex.distanceTo(grove)<1e-12,'the grove’s first axis')
    assert.ok(ez.distanceTo(up.clone().cross(grove).normalize())<1e-12,'and its second')
  }
})

test('the map is drawn where weather.js reads it: a point (x, z) at st = (.5 + x/2h, .5 - z/2h), its depth the height down from the top',async()=>{
  const {coverCamera}=await import('../weathercover.js')
  const cam=coverCamera(T)
  const h=COVER.half
  for(const [x,y,z] of [[0,0,0],[20,5,0],[0,12,-30],[-40,3,25],[55,-10,-55]]){
    const p=new T.Vector3(x,y,z).project(cam)
    // (a render target's texel (0, 0) is clip (-1, -1); its depth 0..1 from near to far, linear for an orthographic camera)
    const st=[(p.x+1)/2,(p.y+1)/2]
    assert.ok(Math.abs(st[0]-(.5+x/(2*h)))<1e-9,`s at ${x},${z}`)
    assert.ok(Math.abs(st[1]-(.5-z/(2*h)))<1e-9,`t at ${x},${z}`)
    const depth=(p.z+1)/2
    // (weather.js: the height over the ground is coverK.x - depth*coverK.y, coverK.x the top less the near plane)
    const top=COVER.above-.1,span=COVER.above+COVER.below
    assert.ok(Math.abs(top-depth*span-y)<1e-6,`height at ${x},${y},${z}: ${top-depth*span}`)
  }
})

test('the pass draws every scene given, the rocks’ with the grove’s, and casts nothing from a transparent or hidden mesh',async()=>{
  const {createWeatherCover}=await import('../weathercover.js')
  const cover=createWeatherCover(T,{size:8})
  const made=(transparent)=>{const m=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial({transparent}));return m}
  const grove=new T.Scene(),rocks=new T.Scene()
  const tree=made(false),stone=made(false),shadow=made(true)
  grove.add(tree);rocks.add(stone,shadow)
  const drawn=[]
  const gl={getRenderTarget:()=>null,setRenderTarget(){},clear(){},autoClear:true,
    render(scene){scene.traverse(o=>{if(o.isMesh&&o.visible)drawn.push(o)});assert.ok(scene.overrideMaterial,'depth only')}}
  const v={obj:{r:6371,k:1,seed:1},clearance:2/6371000,eye:new T.Vector3(0,1,0),clouds:true}
  const out=cover.update(gl,v,[grove,null,rocks])
  assert.ok(out&&out.map)
  assert.ok(drawn.includes(tree)&&drawn.includes(stone))
  assert.ok(!drawn.includes(shadow),'the contact shadow casts nothing')
  // (and is put back as it was, with the scenes' own materials)
  assert.equal(shadow.visible,true)
  assert.equal(grove.overrideMaterial,null)
  assert.equal(cover.update(gl,v,[null,null]),null)
})
