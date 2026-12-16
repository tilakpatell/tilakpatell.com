// The scanned stones (stones.js): every file the loader reads is packed, each stone stands on its foot at its
// half-width, its levels thin by distance, and its colour's mean divides out to the placement's own.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {STONE_SETS,STONE_LEVELS,stoneMapSize,stoneGain,stoneSet,stonesOf} from '../stones.js'

const root=new URL('../../../public/',import.meta.url)
const sets=Object.values(STONE_SETS).map(folder=>[folder,JSON.parse(readFileSync(new URL('.'+folder+'/index.json',root),'utf8'))])

test('Every stone has its levels and its colour, normal and roughness at each size the loader reads',()=>{
 for(const [STONES,info] of sets){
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
 }
})
test('A stone is a stone: its height to its half-width, fewer triangles further off',()=>{
 for(const [,info] of sets)for(const [slug,s] of Object.entries(info.stones)){
  assert.ok(s.height>.2&&s.height<3,`${slug} height ${s.height}`)
  assert.ok(s.triangles.near>s.triangles.mid&&s.triangles.mid>s.triangles.far&&s.triangles.far>=200,`${slug} ${JSON.stringify(s.triangles)}`)
 }
})
test('Its map wears the placement’s colour: the scan’s mean times the gain is one',()=>{
 for(const [,info] of sets)for(const [slug,s] of Object.entries(info.stones)){
  assert.ok(s.mean.every(c=>c>.02&&c<.8),`${slug} mean ${s.mean}`)
  stoneGain(s.mean).forEach((g,i)=>assert.ok(Math.abs(g*s.mean[i]-1)<1e-9,slug))
 }
 assert.equal(stoneMapSize([2048,1024],1),2048)
 assert.equal(stoneMapSize([2048,1024],.4),1024)
 assert.equal(stoneMapSize([1024],1),1024)
})
test('A world’s stones are the rock its ground would break into',()=>{
 assert.equal(stoneSet(0,'barren'),'basalt','an airless rock world')
 assert.equal(stoneSet(2,'desert'),'sandstone','a dry world')
 assert.equal(stoneSet(1,'grassland',.6),'sandstone','a desert on a wet world')
 assert.equal(stoneSet(1,'alpine',0),'granite','a wet world’s mountains')
 assert.equal(stoneSet(6,'ice'),'granite','an ice world')
 for(const k of [0,1,2,6])assert.ok(STONE_SETS[stoneSet(k,'')],'every kind has a packed set')
})
test('A world’s row may name its own stones, kept in their scanned colours or wearing its own',()=>{
 assert.deepEqual(stonesOf({k:2,cover:{stones:'gazorp-red',keepTint:true}},'desert'),{set:'gazorp-red',keepTint:true})
 assert.deepEqual(stonesOf({k:2,cover:{stones:'gazorp-red'}},'desert'),{set:'gazorp-red',keepTint:false})
 assert.deepEqual(stonesOf({k:2,cover:{stones:'no-such-set'}},'desert'),{set:'sandstone',keepTint:false},'an unpacked name falls back to the ground’s rock')
 assert.deepEqual(stonesOf({k:1},'alpine'),{set:'granite',keepTint:false})
})
