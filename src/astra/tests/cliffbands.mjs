import test from 'node:test'
import assert from 'node:assert/strict'
import {BANDS,bedAt,bandsAt,dipOf,cliffBandsGLSL} from '../cliffbands.js'

const range=(a,b,n)=>Array.from({length:n},(_,i)=>a+(b-a)*i/(n-1))

test('the beds are layers of the height alone: a face anywhere at one height is in one bed',()=>{
  const seed=17
  for(const z of [-40,0,3.3,120,987.6]){
    const a=bedAt(z,seed),b=bedAt(z,seed)
    assert.deepEqual(a,b)
    // a bed's top and bottom hold its height, and its thickness is theirs
    assert.ok(a.bottom<=z&&z<a.top,JSON.stringify(a))
    assert.ok(Math.abs(a.top-a.bottom-a.thickness)<1e-9)
  }
  // a different world has other beds
  assert.notDeepEqual(range(0,200,50).map(z=>bedAt(z,1).index),range(0,200,50).map(z=>bedAt(z,2).index))
})

test('beds are from a few decimetres to a few metres thick, and the rock alternates hard and soft',()=>{
  const beds=new Map()
  for(const z of range(0,2000,40000)){const b=bedAt(z,5);beds.set(b.index,b)}
  const t=[...beds.values()].map(b=>b.thickness)
  assert.ok(Math.min(...t)>=BANDS.thin-1e-9,`thinnest ${Math.min(...t)}`)
  assert.ok(Math.max(...t)<=BANDS.unit+1e-9,`thickest ${Math.max(...t)}`)
  const hard=[...beds.values()].filter(b=>b.hard>.5).length/beds.size
  assert.ok(hard>.3&&hard<.7,`hard share ${hard}`)
})

test('the bands keep the rock’s own mean: over many beds the tone averages one, and no bed is black or white',()=>{
  let sum=0,n=0,lo=9,hi=0
  for(const z of range(0,3000,30000)){const {tone}=bandsAt(z,0,9,.001);sum+=tone;n++;lo=Math.min(lo,tone);hi=Math.max(hi,tone)}
  assert.ok(Math.abs(sum/n-1)<.04,`mean ${sum/n}`)
  assert.ok(lo>.6&&hi<1.4,`${lo} to ${hi}`)
})

test('hard beds stand out as ledges and soft ones are cut back: the face leans out at a hard bed’s foot',()=>{
  let ledge=0,recess=0
  for(const z of range(0,500,20000)){
    const b=bedAt(z,3),{lean}=bandsAt(z,0,3,.001)
    if(b.hard>.5)ledge+=lean;else recess+=lean
  }
  assert.ok(ledge>recess,`${ledge} ${recess}`)
})

test('a bed narrower than the pixel fades to the mean, so far cliffs do not shimmer with bands',()=>{
  const z=range(0,400,4000)
  const spread=foot=>{const t=z.map(x=>bandsAt(x,0,4,foot).tone);return Math.max(...t)-Math.min(...t)}
  assert.ok(spread(.01)>.2)
  assert.ok(spread(40)<.02,`at 40 m a pixel ${spread(40)}`)
  for(const x of z){const {tone,lean}=bandsAt(x,0,4,1e4);assert.ok(Math.abs(tone-1)<1e-6&&Math.abs(lean)<1e-6)}
})

test('the beds dip: along the dip the same height crosses beds, along the strike it does not',()=>{
  for(const seed of [1,8,23]){
    const d=dipOf(seed),slope=Math.hypot(d[0],d[1])
    // two to eight degrees
    assert.ok(slope>Math.tan(2*Math.PI/180)-1e-9&&slope<Math.tan(8*Math.PI/180)+1e-9,`${seed}: ${slope}`)
    const at=bandsAt(50,0,seed,.001,[0,0]).bed
    // across 400 m along the dip the bed is another; along the strike it is the same
    assert.notEqual(bandsAt(50,0,seed,.001,[400*d[0]/slope,400*d[1]/slope]).bed,at)
    assert.equal(bandsAt(50,0,seed,.001,[-400*d[1]/slope,400*d[0]/slope]).bed,at)
  }
})

test('the GLSL is the same rules: its numbers are these, its names are its own, and it reads no texture',()=>{
  for(const k of ['unit','contrast','ledge'])assert.ok(cliffBandsGLSL.includes(String(BANDS[k])),k)
  const declared=[...cliffBandsGLSL.matchAll(/^\s*(?:float|vec2|vec3|vec4|void)\s+(\w+)\(/gm)].map(m=>m[1])
  assert.ok(declared.includes('cbBands'))
  for(const name of declared)assert.ok(name.startsWith('cb'),name)
  assert.doesNotMatch(cliffBandsGLSL,/sampler|texture/)
  // (no name GLSL ES 3.0 keeps for itself: `patch` is one, and a shader that uses it does not compile)
  assert.doesNotMatch(cliffBandsGLSL.replace(/\/\/.*$/gm,''),/\b(patch|sample|filter|input|output|common|partition|active|resource|subroutine|noperspective|superp)\b/)
  assert.equal(cliffBandsGLSL.split('{').length,cliffBandsGLSL.split('}').length)
})
