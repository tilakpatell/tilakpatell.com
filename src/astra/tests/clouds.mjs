// The clouds elevation: off unless asked for; on, the air and cloud march
// leaves the planet program for its own pass (cloudpass.js), which costs the
// planet program no sampler unit and three uniforms.
import test from 'node:test'
import assert from 'node:assert/strict'
import {elevated,setElevations} from '../elevate.js'

const names=text=>[...text.matchAll(/uniform\s+(?:highp\s+)?\w+\s+([^;]+);/g)].flatMap(m=>m[1].split(',').map(n=>n.trim().replace(/\[.*$/,'')))
const units=text=>[...text.matchAll(/uniform\s+(?:highp\s+)?sampler\w+\s+([^;]+);/g)].flatMap(m=>m[1].split(',')).length

test('The clouds elevation is off unless asked for, and then moves the march out of the planet program',async()=>{
  assert.equal(elevated('clouds'),false)
  const off=(await import('../shader.js')).mainFrag
  assert.ok(!off.includes('airDepth')&&!off.includes('uCloudTaps'))
  try{
    // Shader text is chosen when a module loads; each variant is its own import.
    // shader.js's variants read the air text already loaded, so the air's own
    // uniforms are compared on air.js's text.
    setElevations(['air'])
    const airOnly=(await import('../air.js?clouds-air-only')).airGLSL
    const air=(await import('../shader.js?clouds-air-only')).mainFrag
    setElevations(['air','clouds'])
    const {airGLSL}=await import('../air.js?clouds-on')
    const main=(await import('../shader.js?clouds-on')).mainFrag
    assert.ok(airGLSL.includes('float cloudBody(float d)')&&airGLSL.includes('uniform int uCloudTaps'))
    // The planet program leaves the scene before the air, with the ground's distance in alpha.
    assert.ok(main.includes('frag=vec4(col,airDepth);'))
    const body=main.slice(main.indexOf('void main(){'))
    assert.ok(!body.includes('col=applyAir('),'the planet program must not march the air itself')
    assert.ok(units(main)<=16&&units(main)===units(air),'no sampler unit is added')
    const added=names(airGLSL).filter(n=>!names(airOnly).includes(n))
    assert.equal(units(airGLSL),units(airOnly))
    // the frame's count, the sun taps, what falls (precip.js) and the ground's fog (fog.js): no texture among them
    assert.deepEqual(added.sort(),['uAirFrame','uCloudTaps','uFog','uPrecip'])
  }finally{setElevations([])}
})

test('The cloud body is liquid cloud at its core and nothing at its fringe',async()=>{
  // cloudBody(d) = 160 d smoothstep(.12,.24,d) per scale height: about 20 per km
  // at the core on an 8 km scale height; zero under d = .12.
  const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
  const body=d=>160*d*smooth(.12,.24,d)
  assert.equal(body(.1),0)
  assert.ok(Math.abs(body(1)/8-20)<1e-9)
  for(let d=0;d<1;d+=.01)assert.ok(body(d+.01)>=body(d),'never thins as the weather thickens')
  try{
    setElevations(['air','clouds'])
    const {airGLSL}=await import('../air.js?clouds-body')
    assert.ok(airGLSL.includes('const float cloudK=160.;')&&airGLSL.includes('return cloudK*d*smoothstep(.12,.24,d);'))
  }finally{setElevations([])}
})

test('Under the cloud the sun reaches the air through it: shafts in its gaps, a shaded haze under a deck',async()=>{
  try{
    setElevations(['air','clouds'])
    const {airGLSL}=await import('../air.js?shafts')
    // one function for the cloud along the sun, read once a sample and shared with the fog
    assert.ok(airGLSL.includes('float airCloudOver(vec3 p,float h,float mu,float footprint,vec3 sunDir,float H)'))
    assert.ok(airGLSL.includes('vec3 shafted=cloudOver<0.?direct:direct*exp(-cloudOver);'))
    assert.ok(airGLSL.includes('vec3 source=spectral*(shafted*(phaseR*dR+phaseM*dS)+airPsi(r,mu)*(dR+dS));'))
    assert.ok(airGLSL.includes('float cloud=cloudOver>=0.?cloudOver:airCloudOver(p,h,mu,footprint,sunDir,H);'))
    // only under the cloud's tops, only in the body of the march, never in the clear-air fallback
    assert.ok(airGLSL.includes('if(uCloud>0.&&!airClear&&h<.5&&i>=nFront&&i<nFront+nBody) cloudOver=airCloudOver('))
    setElevations(['air'])
    const {airGLSL:air}=await import('../air.js?shafts-air-only')
    assert.ok(!air.includes('airCloudOver')&&air.includes('vec3 source=spectral*(direct*(phaseR*dR+phaseM*dS)+airPsi(r,mu)*(dR+dS));'),'without clouds the air is as it was')
  }finally{setElevations([])}
})
