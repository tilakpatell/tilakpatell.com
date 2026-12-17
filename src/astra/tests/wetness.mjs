import test from 'node:test'
import assert from 'node:assert/strict'
import {stepWetness} from '../wetness.js'

const run=(w,seconds,rain,o,dt=1)=>{for(let t=0;t<seconds;t+=dt)w=stepWetness(w,dt,rain,o);return w}

test('heavy rain wets dry ground over minutes, not at once',()=>{
  const after=(s)=>run(0,s,1,{temp:12})
  assert.ok(after(10)<.1,'not wet in ten seconds')
  assert.ok(after(300)>.8,'soaked in five minutes')
  assert.ok(after(300)<1)
  // (light rain wets less, and slower)
  assert.ok(run(0,300,.2,{temp:12})<after(300))
})

test('it dries over tens of minutes, faster in sun and wind, hardly when freezing',()=>{
  const dry=(o)=>run(1,1200,0,o)
  const calm=dry({temp:12})
  assert.ok(calm>.4&&calm<.75,`twenty minutes, still and grey: ${calm}`)
  assert.ok(dry({temp:12,sun:1})<calm)
  assert.ok(dry({temp:12,sun:1,wind:10})<dry({temp:12,sun:1}))
  assert.ok(dry({temp:-5})>.95)
})

test('a long frame never overshoots, and the step is exact: two halves equal the whole',()=>{
  const o={temp:12,sun:.5,wind:3}
  const whole=stepWetness(.3,60,.6,o),halves=stepWetness(stepWetness(.3,30,.6,o),30,.6,o)
  assert.ok(Math.abs(whole-halves)<1e-12)
  for(const w of [0,.5,1])for(const r of [0,.5,1]){const n=stepWetness(w,1e6,r,o);assert.ok(n>=0&&n<=1)}
  assert.equal(stepWetness(.4,0,1,o),.4)
})
