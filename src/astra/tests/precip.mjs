// What falls (precip.js): the forecast's extinction to the digit, the phase
// by temperature, Astra's own climate as a rate, and the shader's same lines.
import test from 'node:test'
import assert from 'node:assert/strict'
import {PRECIP,rainPerKm,snowPerKm,precipVisibility,snowShare,precipOf,precipFrame,precipUniform,precipGLSL} from '../precip.js'
import {rainExtinction,snowExtinction} from '../../lib/space/weatherPhysics.js'
import {setElevations} from '../elevate.js'

test('Rain and snow hide what the forecast says they hide',()=>{
  for(const mm of [.1,.5,1,2.5,7.6,20,50,120]){
    assert.ok(Math.abs(rainPerKm(mm)-1000*rainExtinction(mm))<1e-9,`rain at ${mm}`)
    assert.ok(Math.abs(snowPerKm(mm)-1000*snowExtinction(mm))<1e-9,`snow at ${mm}`)
  }
  assert.equal(rainPerKm(0),0);assert.equal(snowPerKm(0),0)
  // heavy rain leaves a few km, a cloudburst about one, heavy snow a quarter mile
  assert.ok(Math.abs(precipVisibility(7.6)-4.4)<.2)
  assert.ok(Math.abs(precipVisibility(50)-1.33)<.1)
  assert.ok(Math.abs(precipVisibility(2.5,1)-.4)<.02)
  assert.equal(precipVisibility(0),Infinity)
  for(let mm=.5;mm<100;mm+=.5)assert.ok(precipVisibility(mm+.5)<precipVisibility(mm)&&precipVisibility(mm,1)<precipVisibility(mm),'more falls, less is seen; snow hides more than rain')
})

test('What falls is snow at freezing, rain from two and a half degrees, sleet between',()=>{
  assert.equal(snowShare(-10),1);assert.equal(snowShare(0),1);assert.equal(snowShare(2.5),0);assert.equal(snowShare(20),0)
  assert.ok(snowShare(1.25)>.4&&snowShare(1.25)<.6)
  for(let c=-2;c<4;c+=.1)assert.ok(snowShare(c+.1)<=snowShare(c))
})

test('Astra\'s own climate rains by the forecast\'s rule: the top fifth of its potential, drizzle to a steady 7 mm an hour',()=>{
  const wet={k:1,air:.015,temp:288},dry={k:2,air:.01,temp:250},bare={k:0,air:0}
  assert.deepEqual(precipOf(wet,{precipitation:0,temp:18}),{rate:0,snow:0,far:PRECIP.far,farSnow:0})
  assert.equal(precipOf(wet,{precipitation:.8,temp:18}).rate,0)
  assert.ok(Math.abs(precipOf(wet,{precipitation:.9,temp:18}).rate-2.05)<1e-9)
  assert.ok(Math.abs(precipOf(wet,{precipitation:1,temp:18}).rate-7.3)<1e-9)
  assert.ok(Math.abs(precipOf(wet,{precipitation:1,temp:18},.5).rate-3.65)<1e-9,'the place fades with a weight')
  assert.equal(precipOf(wet,{precipitation:.95,temp:-4}).snow,1)
  assert.equal(precipOf(dry,{precipitation:.9,temp:-40}).far,0,'no storm cells rain on a dry world')
  assert.deepEqual(precipOf(bare,null),{rate:0,snow:0,far:0,farSnow:0})
  assert.equal(precipOf({k:1,air:.02,temp:250},{precipitation:.2,temp:-20}).farSnow,1,'a frozen wet world snows everywhere')
  // (forecast.js's own line: rate = 0.3 + 7 ramp(0.8, 1, p)^2 above 0.8, times its column's depth and before its cells)
})

test('A forecast becomes the frame\'s precip: its rate, and the share that falls frozen',()=>{
  assert.deepEqual(precipFrame(null),{rate:0,snow:0})
  assert.deepEqual(precipFrame({precip:{rate:0,rain:1}}),{rate:0,snow:0})
  assert.deepEqual(precipFrame({precip:{rate:4,rain:1,snow:0,sleet:0,freezing:0,hail:0}}),{rate:4,snow:0})
  assert.deepEqual(precipFrame({precip:{rate:2,rain:0,snow:1,sleet:0,freezing:0,hail:0}}),{rate:2,snow:1})
  assert.deepEqual(precipFrame({precip:{rate:2,rain:0,snow:0,sleet:1,freezing:0,hail:0}}),{rate:2,snow:.5})
  assert.deepEqual(precipFrame({precip:{rate:3,rain:.5,snow:.5,sleet:0,freezing:0,hail:0}}),{rate:3,snow:.5})
})

test('A host\'s forecast rules the frame; with the clouds off nothing falls',()=>{
  const wet={k:1,air:.015,temp:288},set=(...a)=>a,into={set}
  assert.deepEqual(precipUniform({clouds:true},wet,{precipitation:1,temp:18},1,into).map(x=>+x.toFixed(6)),[7.3,0,PRECIP.far,0])
  assert.deepEqual(precipUniform({clouds:true,precip:{rate:3,snow:1,far:0,farSnow:1}},wet,{precipitation:1,temp:18},1,into),[3,1,0,1])
  assert.deepEqual(precipUniform({clouds:true,precip:precipFrame({precip:{rate:3,rain:1}})},wet,{precipitation:0,temp:18},1,into),[3,0,PRECIP.far,0],'what the host leaves out is Astra\'s')
  assert.deepEqual(precipUniform({clouds:false},wet,{precipitation:1,temp:18},1,into),[0,0,0,0])
})

test('The shader marches the same numbers, and only behind the switch',async()=>{
  assert.ok(precipGLSL.includes(`${PRECIP.rainA}*pow(r,${PRECIP.rainB})`)&&precipGLSL.includes(`${PRECIP.snowA}*pow(s,${PRECIP.snowB})`))
  assert.ok(precipGLSL.includes('smoothstep(18.,45.,km)')&&precipGLSL.includes('mix(7.,1.2,snow)'))
  const off=(await import('../air.js?precip-off')).airGLSL
  assert.ok(!off.includes('uPrecip'),'off, the air is the baseline text')
  try{
    setElevations(['air','clouds'])
    const {airGLSL}=await import('../air.js?precip-on')
    assert.ok(airGLSL.includes(precipGLSL)&&airGLSL.includes('precipAt(p,h,footprint)'))
  }finally{setElevations([])}
})
