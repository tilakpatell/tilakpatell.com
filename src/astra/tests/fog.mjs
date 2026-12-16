// Fog on the ground (fog.js): when a place has it, how far one sees through
// it, and the layer's share of a step of the march.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setElevations} from '../elevate.js'
import {FOG,fogAmount,fogPerKm,fogDepth,fogVisibility,fogMean,fogProfile,fogOf,fogUniform,fogGLSL} from '../fog.js'

test('Fog forms in damp, still air that has cooled, and burns off with the day',()=>{
  const dawn={humidity:.9,wind:1,temp:8,sun:.02}
  assert.ok(fogAmount(dawn)>.95,'a damp, still dawn: '+fogAmount(dawn))
  assert.equal(fogAmount({...dawn,humidity:.4}),0,'dry air has none')
  assert.equal(fogAmount({...dawn,wind:8}),0,'a wind mixes it away')
  assert.ok(Math.abs(fogAmount({...dawn,sun:.7})-FOG.stays)<1e-9,'by midday a saturated place keeps a mist')
  // deep cold makes ice fog in air half as damp
  assert.ok(fogAmount({humidity:.5,wind:1,temp:-30,sun:.02})>.55)
  assert.equal(fogAmount({humidity:.5,wind:1,temp:5,sun:.02}),0)
  // never falls as the air dampens or stills, never rises as the sun climbs
  for(let x=0;x<1;x+=.05){
    assert.ok(fogAmount({...dawn,humidity:x+.05})>=fogAmount({...dawn,humidity:x}))
    assert.ok(fogAmount({...dawn,wind:10*x+.5})<=fogAmount({...dawn,wind:10*x}))
    assert.ok(fogAmount({...dawn,sun:x+.05})<=fogAmount({...dawn,sun:x}))
    const a=fogAmount({humidity:x,wind:3*x,temp:20-60*x,sun:x-.3})
    assert.ok(a>=0&&a<=1)
  }
})

test('Fog hides by a measured extinction: mist to a dense fog, tens to 200 m deep',()=>{
  assert.equal(fogPerKm(.04),0)
  assert.equal(fogVisibility(0),Infinity)
  // mist is 1 to 5 km of visibility, fog under 1 km, a dense fog about 200 m
  assert.ok(fogVisibility(.2)>1&&fogVisibility(.2)<5,'a light amount is mist: '+fogVisibility(.2))
  assert.ok(fogVisibility(.6)<1,'most of the way is fog: '+fogVisibility(.6))
  assert.ok(Math.abs(fogVisibility(1)-.1956)<.001,'the densest: '+fogVisibility(1))
  for(let a=FOG.least;a<1;a+=.05)assert.ok(fogPerKm(a+.05)>fogPerKm(a))
  assert.equal(fogDepth(0),40);assert.equal(fogDepth(1),200)
})

test('A step of the march takes its exact share of the layer, however thin the layer is beside the step',()=>{
  // the mean of the profile between two heights, against a fine sum
  const sum=(a,b)=>{let s=0;const n=20000;for(let i=0;i<n;i++)s+=fogProfile(a+(b-a)*(i+.5)/n);return s/n}
  for(const [a,b] of [[0,1],[-2,3],[3,-2],[.2,40],[-5,-1],[0,0],[2,2],[-1e-5,1e-5],[60,-.5]])
    assert.ok(Math.abs(fogMean(a,b)-sum(a,b))<1e-4,`${a} to ${b}: ${fogMean(a,b)} against ${sum(a,b)}`)
  // a step from far above the layer to its base holds the whole layer: depth x the base's extinction
  assert.ok(Math.abs(fogMean(0,500)*500-1)<1e-9)
  // within [0, 1], and no more than the denser end
  for(let a=-3;a<8;a+=.37)for(let b=-3;b<8;b+=.41){const m=fogMean(a,b);assert.ok(m>=0&&m<=1+1e-12&&m<=fogProfile(Math.min(a,b))+1e-12)}
})

test('Astra fills the fog from a world\'s own climate, and a host\'s forecast is taken over it',()=>{
  const wet={k:1,air:.015,r:6400},climate={humidity:.9,wind:1,temp:6}
  assert.ok(fogOf(wet,climate,.02).perKm>15)
  assert.equal(fogOf({k:2,air:.015},climate,.02).perKm,0,'a world without water has none')
  assert.equal(fogOf({k:1,air:0},climate,.02).perKm,0,'nor one without air')
  assert.equal(fogOf(wet,climate,.02,0).perKm,0,'nor a place seen from far above')
  const into={set:(...a)=>a}
  // day .52 is a sun just on the horizon; an 8 km scale height, ground 1.2 km up
  const own=fogUniform({day:.52},wet,climate,1,8,1.2,into)
  assert.ok(own[0]>100&&Math.abs(own[1]-.15)<1e-12&&own[2]>=40&&own[2]<=200&&own[3]>.9)
  const told=fogUniform({day:.52,fog:{perKm:2,depth:80,cover:.5}},wet,climate,1,8,1.2,into)
  assert.deepEqual(told,[16,.15,100,.5])
  assert.equal(fogUniform({day:.52,clouds:false},wet,climate,1,8,1.2,into)[0],0,'a clear sky asked for has no fog')
})

test('The shader holds the same lines',async()=>{
  assert.ok(fogGLSL.includes('uniform vec4 uFog;')&&fogGLSL.includes('(fogWhole(b)-fogWhole(a))/(b-a)'))
  assert.ok(fogGLSL.includes(`smoothstep(${FOG.reach[0]}.,${FOG.reach[1]}.,`))
  try{
    setElevations(['air','clouds'])
    const {airGLSL}=await import('../air.js?fog')
    assert.ok(airGLSL.includes('float dF=uFog.x*bank*fogMean(za,zb);'))
    // the ground under fog is shaded by it
    assert.ok(airGLSL.includes('tau+=uFog.x*fogBank(p,2.)*(z<0.?1.-z:exp(-z))/uFog.z*slant;'))
  }finally{setElevations([])}
  const off=(await import('../air.js')).airGLSL
  assert.ok(!off.includes('uFog'),'nothing of it with the switch off')
})
