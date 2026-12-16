// The air's haze (aerosol.js): the measured column, where it lies, and the
// visibility that gives; the shader's twin and the flight's copies.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {setElevations} from '../elevate.js'
import {AEROSOL,aerosolColumn,aerosolHere,visibilityKm,aerosolGLSL} from '../aerosol.js'

test('A world\'s column is the measured one: 0.12 on an Earth, a clear day seeing 30 to 60 km',()=>{
  // the global mean mid-visible aerosol optical depth (MACv2), on a world of Earth's haze and gas
  assert.ok(Math.abs(aerosolColumn(.15,.122)-.12)<1e-12)
  // the cleanest air, a polar site's; Mars's dust between its storms
  assert.ok(Math.abs(aerosolColumn(0)-.03)<1e-12)
  assert.ok(aerosolColumn(.51)>.3&&aerosolColumn(.51)<.6,'Mars: '+aerosolColumn(.51))
  // thinner gas, less to hold it up: the column follows the gas
  assert.ok(Math.abs(aerosolColumn(.15,.122/4)-.06)<1e-12)
  // Koschmieder's visibility at the ground (Pelara: a 9.94 km scale height)
  const clear=visibilityKm(aerosolColumn(.15))
  assert.ok(clear>30&&clear<60,'a clear day: '+clear)
  // the old column (0.010 + 0.04 x haze) saw past 150 km: a South Pole's air on every world
  assert.ok(visibilityKm(.010+.04*.15)>150)
  for(let h=0;h<1;h+=.05)assert.ok(aerosolColumn(h+.05)>aerosolColumn(h))
})

test('Over snow the air is cleaner, and in damp air the haze swells',()=>{
  const c=aerosolColumn(.15)
  assert.equal(aerosolHere(c),c)
  // the polar sites' 0.02 to 0.08
  const polar=aerosolHere(c,{snow:1})
  assert.ok(polar>.02&&polar<.08,'over snow: '+polar)
  assert.ok(visibilityKm(polar)>70,'polar air sees far: '+visibilityKm(polar))
  // hygroscopic growth: 1.5 to 2 times at the most humid
  const damp=aerosolHere(c,{humid:1})/c
  assert.ok(damp>=1.5&&damp<=2,'damp: '+damp)
  const humid=visibilityKm(aerosolHere(c,{humid:1}))
  assert.ok(humid>15&&humid<35,'a humid day: '+humid)
  // clamped as the shader clamps
  assert.equal(aerosolHere(c,{snow:2,humid:-1}),aerosolHere(c,{snow:1,humid:0}))
})

test('The shader and the flight\'s copies hold the same column',async()=>{
  assert.equal(aerosolGLSL,`(${AEROSOL.base}+${AEROSOL.perHaze}*uCirrus.x)*(1.-${AEROSOL.snow}*clamp(uRegion.x,0.,1.))*(1.+${AEROSOL.humid}*clamp(uRegion.w,0.,1.))`)
  try{
    setElevations(['air'])
    const {airGLSL}=await import('../air.js?aerosol')
    assert.ok(airGLSL.includes(`float airMie() {return (${aerosolGLSL}+.05*uRegion.z+`))
  }finally{setElevations([])}
  // with the switch off the old text stays (the baseline, a9405ee)
  const off=(await import('../air.js?aerosol-off')).airGLSL
  assert.ok(off.includes('float airMie() {return (.010+.04*uCirrus.x+.023*uRegion.w+.05*uRegion.z+.052*uDesert)'))
  // the flight's dome, sky and closed-form air take the same column (they may not import Astra's modules first)
  for(const file of ['aerial.js','astraAir.js','skyLook.js']){
    const text=fs.readFileSync(new URL(`../../components/expanse/flight/${file}`,import.meta.url),'utf8')
    assert.ok(/\(\s*0?\.03 \+ 0?\.6 ?\*/.test(text),file)
    assert.ok(!/\.010? \+ 0?\.04 ?\*/.test(text),file+' keeps no old column')
  }
})
