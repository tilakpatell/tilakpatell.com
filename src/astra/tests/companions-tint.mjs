import test from 'node:test'
import assert from 'node:assert/strict'
import {bodyTint} from '../companions.js'

const giant={tint:0xc6d6df},other={tint:0x8aacc6}

test('A named world sees its parent giant in its own colour, and nothing else',()=>{
 const moon={primary:giant,parentTint:0xa44211}
 assert.equal(bodyTint(giant,moon),0xa44211)
 assert.equal(bodyTint(other,moon),0x8aacc6)
})

test('Every world that names no parent colour keeps the catalogue colour',()=>{
 assert.equal(bodyTint(giant,{primary:giant}),0xc6d6df)
 assert.equal(bodyTint(giant,null),0xc6d6df)
 assert.equal(bodyTint({i:3},{primary:giant}),0x519dc1)
 assert.equal(bodyTint({},{}),0xaaa698)
})
