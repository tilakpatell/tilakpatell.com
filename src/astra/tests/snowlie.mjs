import test from 'node:test'
import assert from 'node:assert/strict'
import {SNOW_LIE,snowLies,snowLieGLSL} from '../snowlie.js'

// snowLies(pack, steep, crest, sunward, patch): pack is the budget's snow (groundstate.js's groundLook.snow), the
// rest is the pixel's own: its slope, crest (groundfields.js), how far it faces the sun (-1..1), a ground-anchored
// noise in 0..1
test('no snow in the budget lies nowhere; a deep pack lies on every gentle slope',()=>{
  for(const patch of [0,.3,.7,1]){
    assert.equal(snowLies(0,.1,0,0,patch),0)
    assert.ok(snowLies(1,.1,0,0,patch)>.95,`${patch}`)
  }
})

test('it slides off steep faces and is scoured from crests, and fills the hollows first',()=>{
  // (a patch where level ground is at its edge, so either way shows)
  const flat=snowLies(.6,.1,0,0,.9)
  assert.ok(flat>.1&&flat<.95,`${flat}`)
  assert.ok(snowLies(.6,1.3,0,0,.9)<.05)
  assert.ok(snowLies(.6,.1,.8,0,.9)<flat)
  assert.ok(snowLies(.6,.1,-.8,0,.9)>flat)
})

test('as the pack thins, the slopes facing the sun go bare first',()=>{
  const thin=.35
  let sunny=0,shaded=0
  for(let i=0;i<100;i++){const p=(i+.5)/100;sunny+=snowLies(thin,.35,0,.9,p);shaded+=snowLies(thin,.35,0,-.9,p)}
  assert.ok(sunny<.7*shaded,`${sunny} ${shaded}`)
})

test('a thinning pack lies in patches, not a thinner sheet: most pixels are nearly all snow or nearly none',()=>{
  let edge=0
  for(let i=0;i<1000;i++){const s=snowLies(.4,.15,0,0,(i+.5)/1000);if(s>.15&&s<.85)edge++}
  assert.ok(edge<300,`${edge} of 1000 between`)
  // and the share that lies grows with the pack
  const share=pack=>{let s=0;for(let i=0;i<200;i++)s+=snowLies(pack,.15,0,0,(i+.5)/200);return s/200}
  for(const [a,b] of [[.1,.3],[.3,.5],[.5,.8]])assert.ok(share(a)<share(b))
})

test('the GLSL is these rules: its numbers, its own names, no texture, and it calls groundfields’ trSnowDepth',()=>{
  for(const v of Object.values(SNOW_LIE))assert.ok(snowLieGLSL.includes(String(v)),String(v))
  assert.match(snowLieGLSL,/float slSnowLies\(float pack,float steep,float crest,float sunward,float noise\)\{/)
  assert.match(snowLieGLSL,/trSnowDepth\(/)
  assert.doesNotMatch(snowLieGLSL,/sampler|texture/)
  // (no name GLSL ES 3.0 keeps for itself: `patch` is one, and a shader that uses it does not compile)
  assert.doesNotMatch(snowLieGLSL.replace(/\/\/.*$/gm,''),/\b(patch|sample|filter|input|output|common|partition|active|resource|subroutine|noperspective|superp)\b/)
  assert.equal(snowLieGLSL.split('{').length,snowLieGLSL.split('}').length)
})
