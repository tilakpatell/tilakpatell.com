// The plants elevation's sward: how far each level draws it, and the share of
// ground a ring of tufts covers.
import test from 'node:test'
import assert from 'node:assert/strict'
import {swardLevel,swardCover} from '../grove.js'

test('Every level draws blades only as far as they resolve; weaker levels nearer and thinner',()=>{
 const [low,mid,high]=[.22,.5,1].map(swardLevel)
 assert.ok(low.reach>=20&&low.density>0)
 assert.ok(mid.reach>low.reach&&high.reach>mid.reach&&high.reach<=30)
 assert.ok(high.density>=mid.density&&mid.density>=low.density)
})
test('Cover is the tufts\' area over the ring\'s, never past whole',()=>{
 assert.equal(swardCover([],4,6),0)
 assert.ok(Math.abs(swardCover([[5,0,1]],4,6)-1/20)<1e-12)
 assert.equal(swardCover([[5,0,1]],6,8),0)
 assert.equal(swardCover(Array.from({length:99},()=>[5,0,1]),4,6),1)
})
