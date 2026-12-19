// Ice halos (halo.js): where the rings stand, by ice's refractive index, their
// colour, their edge, and the shader's twin.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setElevations} from '../elevate.js'
import {ICE,HALO,PLATES,haloAngle,haloPhase,haloGLSL,crystals,bravais,parhelion,iceReflect,platesPhase} from '../halo.js'

const deg=Math.PI/180

test('The rings stand where ice bends the light least: 22 and 46 degrees, red inside',()=>{
  const [r,g,b]=ICE.n.map(n=>haloAngle(n,60*deg)/deg)
  assert.ok(r>21.4&&r<21.8&&g>21.8&&g<22.1&&b>22.1&&b<22.5,`22: ${r} ${g} ${b}`)
  const [r46,g46,b46]=ICE.n.map(n=>haloAngle(n,90*deg)/deg)
  assert.ok(r46>44.8&&g46>45.6&&g46<46.3&&b46<47.4,`46: ${r46} ${g46} ${b46}`)
  // ice bends blue more than red: the ring is red inside
  assert.ok(r<g&&g<b&&r46<g46&&g46<b46)
  // the index rises toward blue (Warren's table)
  assert.ok(ICE.n[0]<ICE.n[1]&&ICE.n[1]<ICE.n[2])
})

test('No light inside the ring, its peak just past the edge, fading outward',()=>{
  const at=d=>haloPhase(d*deg)
  for(const k of [0,1,2]){
    const edge=haloAngle(ICE.n[k],60*deg)/deg
    assert.ok(at(edge-1)[k]<1e-9,'inside the ring')
    assert.ok(at(edge+.3)[k]>.4,'just past it, most of its 0.6 peak: '+at(edge+.3)[k])
    assert.ok(at(edge+2)[k]<at(edge+.5)[k]&&at(edge+6)[k]<.05,'fading outward')
  }
  // just inside the green edge, red already shines and blue not yet
  const g=haloAngle(ICE.n[1],60*deg)/deg,x=at(g-.15)
  assert.ok(x[0]>x[1]&&x[1]>x[2])
  // the 46 degree ring is the fainter
  const peak46=Math.max(...Array.from({length:200},(_,i)=>at(44+i*.02)[1]))
  assert.ok(peak46>.08&&peak46<.2,'46: '+peak46)
  // nothing near the sun or behind it
  assert.deepEqual(at(5).map(v=>v<1e-12),[true,true,true])
  assert.ok(at(120).every(v=>v<1e-6))
})

test('The shader holds the same rings, on the cirrus\'s first scattering alone',async()=>{
  for(const n of ICE.n)for(const {apex} of HALO.rings)assert.ok(haloGLSL.includes(String(haloAngle(n,apex))))
  try{
    setElevations(['air','clouds'])
    const {airGLSL}=await import('../air.js?halo')
    assert.ok(airGLSL.includes('vec3 airHalo(float muView)'))
    assert.ok(airGLSL.includes('float ice=smoothstep(.92,1.05,h);')&&airGLSL.includes('source+=dC*(direct*(lit+ice*exp(-tau)*airHalo(muView))+ambient+.25*airBolt(p,H));'))
  }finally{setElevations([])}
  assert.ok(!(await import('../air.js?halo-off')).airGLSL.includes('airHalo'),'nothing with the switch off')
})

// Diamond dust: the fog's crystals in deep cold, and what the level plates throw.
test('The fog is ice only in deep cold, plates from -10 to -22 C, columns colder',()=>{
  assert.deepEqual(crystals(-2),[0,0],'warm fog is droplets')
  assert.deepEqual(crystals(Number.NaN),[0,0],'no temperature, no crystals')
  const [tumble15,level15]=crystals(-15),[tumble30,level30]=crystals(-30)
  assert.ok(level15>.1&&tumble15>.1,'at -15 C plates fall level and others tumble: '+[tumble15,level15])
  assert.ok(level30===0&&tumble30>.99,'at -30 C columns, all of them tumbling: '+[tumble30,level30])
  for(const t of [-9,-12,-15,-20,-23,-30]){const [a,b]=crystals(t);assert.ok(a>=0&&b>=0&&a+b<=1+1e-12)}
})

test('The sundogs stand at 22 degrees off a sun on the horizon, further as it climbs, none past 60.75',()=>{
  const n=ICE.n[1],far=e=>{const D=parhelion(n,e*deg);return Math.acos(Math.sin(e*deg)**2+Math.cos(e*deg)**2*Math.cos(D))/deg}
  // Bravais's index is ice's on the horizon and grows with the sun
  assert.ok(Math.abs(bravais(n,0)-n)<1e-12&&bravais(n,.3)>bravais(n,.1))
  assert.ok(Math.abs(far(0)-haloAngle(n,60*deg)/deg)<1e-9,'on the 22 degree ring at sunrise')
  // as measured from photographs (Greenler; Tape): 22, about 23, 28 and 45 degrees off a sun at 0, 20, 40 and 60
  assert.ok(far(20)>22.8&&far(20)<23.6&&far(40)>27.2&&far(40)<28.4&&far(60)>44&&far(60)<46,[far(20),far(40),far(60)].join(' '))
  assert.ok(Number.isNaN(parhelion(n,61*deg))&&parhelion(n,60.5*deg)>0)
  // red inside, at the sun's own height, and nothing inside them
  const e=8*deg,D=[0,1,2].map(k=>parhelion(ICE.n[k],e))
  const at=(a,ev=e)=>platesPhase(e,ev,a)
  const x=at(D[1]-.1*deg)
  assert.ok(x[0]>x[1]&&x[1]>x[2],'red inside: '+x)
  assert.ok(at(D[1]+.4*deg)[1]>1&&at(D[1]-2*deg)[1]<1e-6,'bright just past the edge, dark inside it')
  assert.ok(at(D[1]+.4*deg,e+8*deg)[1]<.02*at(D[1]+.4*deg)[1],'a spot at the sun\'s height, not a ring')
})

test('The pillar is the sun in the level faces: over a low sun, under a high one',()=>{
  // Fresnel's reflectance of ice: 1.8 % face on, most of it at a graze
  assert.ok(Math.abs(iceReflect(1)-((ICE.n[1]-1)/(ICE.n[1]+1))**2)<1e-12&&iceReflect(.05)>.6)
  const up=(e,ev)=>platesPhase(e*deg,ev*deg,0)[1]
  // a sun 1 degree up: light over it and under it, from the faces' wobble
  assert.ok(up(1,3)>10&&up(1,-5)>10,'a pillar through a sun on the horizon: '+[up(1,3),up(1,-5)])
  // a sun 15 degrees up: nothing over it, the subsun as far under the horizon (seen from above the dust)
  assert.ok(up(15,18)<1e-3&&up(15,-15)>20,'the subsun: '+[up(15,18),up(15,-15)])
  // narrow as the sun's own disc on the horizon, wider as it climbs (the faces' wobble sideways)
  assert.ok(platesPhase(1*deg,-1*deg,1.5*deg)[1]<1e-3*up(1,-1),'gone a degree and a half round from a sun on the horizon')
  assert.ok(platesPhase(15*deg,-15*deg,1*deg)[1]>.5*up(15,-15),'a degree wide under a sun 15 degrees up')
  // nothing with the sun down
  assert.deepEqual(platesPhase(-.01,0,0),[0,0,0])
})

test('The shader holds the same plates, in the fog\'s first scattering',async()=>{
  for(const k of ['sides','tilt','sun'])assert.ok(haloGLSL.includes(String(PLATES[k]))||haloGLSL.includes(String(4*PLATES.tilt)),k)
  assert.ok(haloGLSL.includes('uniform vec2 uFogIce;')&&haloGLSL.includes('vec3 airPlates(vec3 up,vec3 rd,vec3 sunDir)'))
  try{
    setElevations(['air','clouds'])
    const {airGLSL}=await import('../air.js?plates')
    assert.ok(airGLSL.includes('crystal=uFogIce.x*airHalo(muView);')&&airGLSL.includes('crystal+=uFogIce.y*airPlates(p/r,rd,sunDir);'))
    assert.ok(airGLSL.includes('*(phase+crystal)+.5*many.x)'))
  }finally{setElevations([])}
})
