// The cloud's many-times-scattered light (cloudlight.js): nothing made or
// lost, a deep deck white on top and grey beneath, a thin veil neither.
import test from 'node:test'
import assert from 'node:assert/strict'
import {CLOUD_BETA,cloudAlbedo,cloudStreams,cloudLightGLSL} from '../cloudlight.js'
import {setElevations} from '../elevate.js'

test('What enters a cloud leaves it: onward less back is the same at every depth',()=>{
  for(const whole of [.2,1,4,10,30,100,400]){
    const through=1/(1+CLOUD_BETA*whole)
    for(let i=0;i<=20;i++){
      const tauSun=whole*i/20,s=cloudStreams(tauSun,whole-tauSun)
      assert.ok(s.back>=0&&s.onward>=0&&s.back<=1&&s.onward+s.beam<=1+1e-12)
      // where the two-stream's onward light is not all beam (the clamp is not in force)
      if(s.onward>0)assert.ok(Math.abs(s.onward+s.beam-s.back-through)<1e-12,`flux at ${tauSun} of ${whole}`)
    }
    // the top sends back the albedo; the base passes the rest
    assert.ok(Math.abs(cloudStreams(0,whole).back-cloudAlbedo(whole))<1e-12)
    assert.equal(cloudStreams(whole,0).back,0)
    assert.ok(Math.abs(cloudAlbedo(whole)+through-1)<1e-12)
  }
})

test('A deep deck is white on top and grey beneath; a veil sends little back',()=>{
  // measured cloud albedos: thin stratus near 0.4, thick stratocumulus 0.6 to 0.7, deep convection 0.8 and more
  assert.ok(Math.abs(cloudAlbedo(10)-.43)<.01)
  assert.ok(Math.abs(cloudAlbedo(30)-.69)<.01)
  assert.ok(Math.abs(cloudAlbedo(100)-.88)<.01)
  assert.ok(cloudAlbedo(.5)<.04)
  for(let t=0;t<200;t+=.5)assert.ok(cloudAlbedo(t+.5)>cloudAlbedo(t),'a thicker cloud is never darker on top')
  // under a storm 100 deep the base has an eighth of the sun, under a deck of 30 a third
  const base=whole=>{const s=cloudStreams(whole,0);return s.onward+s.beam}
  assert.ok(Math.abs(base(30)-.31)<.01&&Math.abs(base(100)-.12)<.01)
  // deeper into the cloud less comes back and less goes on
  let last=cloudStreams(0,60)
  for(let t=1;t<=60;t++){const s=cloudStreams(t,60-t);assert.ok(s.back<last.back&&s.onward+s.beam<last.onward+last.beam);last=s}
})

test('The shader marches the same two streams',async()=>{
  assert.ok(cloudLightGLSL.includes(`const float cloudBeta=${CLOUD_BETA.toFixed(3)};`))
  assert.ok(cloudLightGLSL.includes('return vec2(cloudBeta*tauBelow/whole,max(0.,(1.+cloudBeta*tauBelow)/whole-exp(-tauSun)));'))
  try{
    setElevations(['air','clouds'])
    const {airGLSL}=await import('../air.js?cloudlight-on')
    assert.ok(airGLSL.includes(cloudLightGLSL)&&airGLSL.includes('cloudStreams(tau,under)'))
  }finally{setElevations([])}
  const off=(await import('../air.js?cloudlight-off')).airGLSL
  assert.ok(!off.includes('cloudStreams'),'off, the air is the baseline text')
})
