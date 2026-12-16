import test from 'node:test'
import assert from 'node:assert/strict'
import {GLINT,SNOW_LOOK,glintCell} from '../snowlook.js'

test('the snow layer’s GLSL declares its two functions and nothing outside its own names',()=>{
  assert.match(SNOW_LOOK,/vec2 snlTilt\(vec2 p, vec2 wind, float foot, float level\)\{/)
  assert.match(SNOW_LOOK,/float snlGlint\(vec2 p, vec3 n, vec3 h, float foot\)\{/)
  // (every function it declares is prefixed snl, so the caller's program meets no clash)
  const declared=[...SNOW_LOOK.matchAll(/^\s*(?:float|vec2|vec3)\s+(\w+)\(/gm)].map(m=>m[1])
  assert.ok(declared.length>=4)
  for(const name of declared)assert.ok(name.startsWith('snl'),name)
  // (no texture: nothing for the layer to bind)
  assert.doesNotMatch(SNOW_LOOK,/sampler|texture/)
  // (balanced braces: a fragment the caller can paste whole)
  assert.equal(SNOW_LOOK.split('{').length,SNOW_LOOK.split('}').length)
  // (the rules' numbers are the GLSL's own)
  assert.ok(SNOW_LOOK.includes(`${GLINT.lobe}.0`))
  assert.ok(SNOW_LOOK.includes(String(GLINT.spread)))
})

test('a glint’s cell is never under three pixels, at any footprint, and its sizes blend without a jump',()=>{
  for(const foot of [1e-4,.001,.003,.01,.05,.3,1,4,20]){
    const {size,next,blend}=glintCell(foot)
    assert.ok(size>=2*GLINT.cell-1e-12)
    assert.equal(next,size*2)
    assert.ok(blend>=0&&blend<1)
    // (past the finest cell, a cell spans at least three pixels and fewer than six)
    if(foot*GLINT.pixels>2*GLINT.cell){
      assert.ok(size/foot>=GLINT.pixels-1e-9,`${foot}: ${size/foot}`)
      assert.ok(size/foot<2*GLINT.pixels+1e-9)
    }
  }
  // (just either side of a cell's doubling the blend runs out on one side and in on the other)
  const at=GLINT.cell*8/GLINT.pixels
  assert.ok(glintCell(at*.999).blend>.99)
  assert.ok(glintCell(at*1.001).blend<.01)
  assert.equal(glintCell(at*1.001).size,glintCell(at*.999).next)
})
