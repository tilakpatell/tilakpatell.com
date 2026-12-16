// The scanned stones (stones.js): every file the loader reads is packed, each stone stands on its foot at its
// half-width, its levels thin by distance, and its colour's mean divides out to the placement's own.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {STONES,STONE_LEVELS,stoneMapSize,stoneGain} from '../stones.js'

const root=new URL('../../../public/',import.meta.url)
const info=JSON.parse(readFileSync(new URL('.'+STONES+'/index.json',root),'utf8'))

test('Every stone has its levels and its colour, normal and roughness at each size the loader reads',()=>{
 assert.ok(info.author&&info.licence,'the set is credited')
 assert.ok(Object.keys(info.stones).length>=3,'a set is several stones')
 for(const [slug,s] of Object.entries(info.stones)){
  for(const level of STONE_LEVELS)assert.ok(existsSync(new URL(`.${STONES}/${slug}.${level}.glb`,root)),`${slug} ${level}`)
  for(const q of [1,.4])for(const [key,suffix] of [['_c',''],['_n','_n'],['_r','_r']]){
   if(!s.maps[key])continue
   assert.ok(existsSync(new URL(`.${STONES}/maps/${slug}${suffix}.${stoneMapSize(s.maps[key],q)}.webp`,root)),`${slug}${suffix} at quality ${q}`)
  }
  assert.ok(s.maps._c&&s.maps._n,`${slug} has its colour and its normal`)
 }
})
test('A stone is a stone: its height to its half-width, fewer triangles further off',()=>{
 for(const [slug,s] of Object.entries(info.stones)){
  assert.ok(s.height>.2&&s.height<3,`${slug} height ${s.height}`)
  assert.ok(s.triangles.near>s.triangles.mid&&s.triangles.mid>s.triangles.far&&s.triangles.far>=200,`${slug} ${JSON.stringify(s.triangles)}`)
 }
})
test('Its map wears the placement’s colour: the scan’s mean times the gain is one',()=>{
 for(const [slug,s] of Object.entries(info.stones)){
  assert.ok(s.mean.every(c=>c>.02&&c<.8),`${slug} mean ${s.mean}`)
  stoneGain(s.mean).forEach((g,i)=>assert.ok(Math.abs(g*s.mean[i]-1)<1e-9,slug))
 }
 assert.equal(stoneMapSize([2048,1024],1),2048)
 assert.equal(stoneMapSize([2048,1024],.4),1024)
 assert.equal(stoneMapSize([1024],1),1024)
})
