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
