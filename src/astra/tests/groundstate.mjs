import test from 'node:test'
import assert from 'node:assert/strict'
import {GROUND,groundStart,groundStep,groundOf,groundLook,groundEvaporation,groundMelt} from '../groundstate.js'

// An hour of weather: what falls (mm an hour, melted), the air's temperature (°C), the wind (m/s), the sun's
// height (its sine; 0 at night), the cloud (0..1) and the air's humidity (0..1).
const hour=(o={})=>({rain:0,snow:0,temp:12,wind:2,sun:0,cloud:.3,humid:.6,...o})
const hours=(n,o)=>Array.from({length:n},()=>hour(o))
const noon={sun:.85,cloud:0,temp:25,humid:.4}
const night={sun:0,cloud:.9,temp:10,humid:.9}

test('ground that no rain has reached stays dry, and has no puddle and no snow',()=>{
  const look=groundLook(groundOf(hours(48,noon)))
  assert.equal(look.wet,0);assert.equal(look.puddle,0);assert.equal(look.snow,0)
})

test('rain wets the ground at once and fills its hollows within hours',()=>{
  const s=groundOf(hours(2,{rain:5,cloud:1,humid:1}))
  const look=groundLook(s)
  assert.equal(look.wet,1)
  assert.ok(look.puddle>.5,`puddle ${look.puddle}`)
  // a drizzle wets the surface but leaves few puddles
  const drizzle=groundLook(groundOf(hours(2,{rain:.3,cloud:1,humid:1})))
  assert.ok(drizzle.wet>.5&&drizzle.puddle<.15,JSON.stringify(drizzle))
})

test('after the rain it dries: in a few hours under a high sun, slowly at night, sooner in wind',()=>{
  const rained=hours(3,{rain:6,cloud:1,humid:1})
  const day=groundLook(groundOf([...rained,...hours(6,noon)]))
  const dark=groundLook(groundOf([...rained,...hours(6,night)]))
  assert.ok(day.wet<.2,`day ${day.wet}`)
  assert.ok(dark.wet>.5,`night ${dark.wet}`)
  assert.ok(day.puddle<dark.puddle)
  const calm=groundLook(groundOf([...rained,...hours(6,{...night,wind:0})]))
  const windy=groundLook(groundOf([...rained,...hours(6,{...night,wind:12,humid:.6})]))
  assert.ok(windy.wet<calm.wet,`wind ${windy.wet} calm ${calm.wet}`)
  // a puddle outlasts the film round it
  const after=groundLook(groundOf([...rained,...hours(2,noon)]))
  assert.ok(after.puddle>0&&after.wet<=1)
})

test('evaporation is the sun’s and the air’s: none in saturated still air at night, most at a clear noon',()=>{
  assert.ok(groundEvaporation(hour({sun:0,humid:1,wind:0}))<1e-9)
  const e=groundEvaporation(hour(noon))
  // a clear summer noon evaporates about half a millimetre an hour from wet ground
  assert.ok(e>.3&&e<.9,`noon ${e}`)
  assert.ok(groundEvaporation(hour({...noon,cloud:1}))<.5*e)
  assert.ok(groundEvaporation(hour({...noon,temp:0}))<e)
})

test('snow lies when it falls below freezing, and hides the ground as it deepens',()=>{
  const dust=groundLook(groundOf(hours(1,{snow:.5,temp:-5})))
  const deep=groundLook(groundOf(hours(10,{snow:2,temp:-5})))
  assert.ok(dust.snow>0&&dust.snow<.3,`dust ${dust.snow}`)
  assert.ok(deep.snow>.8,`deep ${deep.snow}`)
  assert.ok(deep.fresh>.95,`fresh ${deep.fresh}`)
  // snow on wet ground: the rain before it is under the snow, not a puddle on it
  assert.ok(deep.puddle===0)
})

test('snow melts by warmth and sun, and its melt wets the ground; below freezing the sun barely touches it',()=>{
  const fell=hours(10,{snow:2,temp:-5})
  const thaw=groundOf([...fell,...hours(6,{temp:5,sun:.6,cloud:.2})])
  assert.ok(groundLook(thaw).snow<groundLook(groundOf(fell)).snow)
  assert.ok(groundLook(thaw).wet>.5,`melt wets ${groundLook(thaw).wet}`)
  const gone=groundLook(groundOf([...fell,...hours(72,{temp:6,sun:.5,cloud:.3})]))
  assert.ok(gone.snow<.05,`after three days ${gone.snow}`)
  const cold=groundOf([...fell,...hours(24,{temp:-10,sun:.6,cloud:0})])
  assert.ok(cold.swe>.95*groundOf(fell).swe,`cold ${cold.swe}`)
  // the degree-hour and the sun's part: a warmer hour melts more, and a sunny one more than an overcast one
  const pack=groundOf(fell)
  assert.ok(groundMelt(pack,hour({temp:8}))>groundMelt(pack,hour({temp:2})))
  assert.ok(groundMelt(pack,hour({temp:2,sun:.8,cloud:0}))>groundMelt(pack,hour({temp:2,sun:.8,cloud:1})))
  assert.equal(groundMelt(groundStart(),hour({temp:20,sun:1})),0)
})

test('old snow is greyer than new: its freshness falls over days and a new fall brings it back',()=>{
  const fell=hours(6,{snow:2,temp:-8})
  const old=groundLook(groundOf([...fell,...hours(96,{temp:-8,sun:.3})]))
  assert.ok(old.fresh<.5,`old ${old.fresh}`)
  const again=groundLook(groundOf([...fell,...hours(96,{temp:-8,sun:.3}),...hours(2,{snow:2,temp:-8})]))
  assert.ok(again.fresh>.9)
})

test('the budget holds its water: what fell is what is stored, soaked in, evaporated and melted off',()=>{
  const list=[...hours(3,{rain:6}),...hours(5,{snow:2,temp:-4}),...hours(30,{temp:4,sun:.5}),...hours(10,noon)]
  let s=groundStart()
  for(const h of list)s=groundStep(s,h)
  const fell=list.reduce((a,h)=>a+h.rain+h.snow,0)
  assert.ok(Math.abs(fell-(s.water+s.pool+s.swe+s.soaked+s.evaporated))<1e-9,JSON.stringify(s))
})

test('it is the same for everyone: the same hours give the same ground, and a state is never changed in place',()=>{
  const list=[...hours(3,{rain:4}),...hours(4,noon)]
  assert.deepEqual(groundOf(list),groundOf(list))
  const s=groundStart(),t=groundStep(s,hour({rain:3}))
  assert.deepEqual(s,groundStart());assert.notEqual(s,t)
  // a step of several hours is the same as that many steps of one, within a hundredth
  const one=groundOf(hours(4,{rain:2})),four=groundStep(groundStart(),hour({rain:2}),4)
  for(const k of ['water','pool'])assert.ok(Math.abs(one[k]-four[k])<.01*GROUND.pool+.01,k)
})

test('every look is a share from 0 to 1',()=>{
  for(const list of [hours(1),hours(40,{rain:20}),hours(200,{snow:9,temp:-20})]){
    const look=groundLook(groundOf(list))
    for(const v of Object.values(look))assert.ok(v>=0&&v<=1,JSON.stringify(look))
  }
})
