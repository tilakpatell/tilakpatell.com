import test from 'node:test'
import assert from 'node:assert/strict'
import {LIGHTNING,lightningAt,lightningRate} from '../lightning.js'

test('no lightning in light rain or below freezing; six a minute in the heaviest warm rain',()=>{
  assert.equal(lightningRate(.5,20),0)
  assert.equal(lightningRate(.95,-3),0)
  assert.ok(lightningRate(.75,15)>0)
  assert.ok(Math.abs(lightningRate(.9,25)-6)<1e-9)
  assert.equal(lightningAt(10,7,0).flash,0)
})

test('flashes come at the storm’s rate at random moments, each two to five flickering strokes, the same for everyone',()=>{
  const rate=6,seed=4242,dt=.005,span=1200
  let flashes=0,was=false,gaps=[],last=-1,dark=0
  const starts=[]
  for(let t=0;t<span;t+=dt){
    const {flash}=lightningAt(t,seed,rate)
    const on=flash>.05
    if(on&&!was&&(last<0||t-last>.25)){flashes++;if(last>=0)gaps.push(t-last);last=t;starts.push(t)}
    was=on;if(!on)dark++
  }
  // (about rate × minutes, within the Poisson's spread)
  const expect=rate*span/60
  assert.ok(Math.abs(flashes-expect)<expect*.35,`${flashes} flashes for ${expect}`)
  // (not a metronome: the gaps between flashes vary widely)
  const mean=gaps.reduce((a,b)=>a+b)/gaps.length
  const sd=Math.sqrt(gaps.reduce((a,b)=>a+(b-mean)**2,0)/gaps.length)
  assert.ok(sd>.5*mean,`gaps ${mean.toFixed(1)} ± ${sd.toFixed(1)} s`)
  // (mostly dark: a flash is a fraction of a second)
  assert.ok(dark*dt>.95*span)
  // (a flash flickers: within its first half second the light falls and rises again)
  const s=starts[3]
  let rises=0,prev=0,falling=false
  for(let t=s;t<s+.5;t+=.002){const f=lightningAt(t,seed,rate).flash;if(f<prev-.02)falling=true;else if(falling&&f>prev+.02){rises++;falling=false}prev=f}
  assert.ok(rises>=1,'a second stroke')
  // (the same second, the same sky)
  assert.deepEqual(lightningAt(123.456,seed,rate),lightningAt(123.456,seed,rate))
})

test('thunder keeps the sound’s meaning: seconds since the flash plus the old offset, none long after',()=>{
  const seed=99,rate=6
  for(let t=0;t<300;t+=.37){
    const {flash,thunder}=lightningAt(t,seed,rate)
    if(flash>.05)assert.ok(thunder>=LIGHTNING.offset&&thunder<LIGHTNING.offset+1,`${t}: ${thunder}`)
    assert.ok(thunder===-1||thunder<LIGHTNING.look+LIGHTNING.offset+1)
  }
})
