// Ice halos (halo.js): where the rings stand, by ice's refractive index, their
// colour, their edge, and the shader's twin.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setElevations} from '../elevate.js'
import {ICE,HALO,haloAngle,haloPhase,haloGLSL} from '../halo.js'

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
    assert.ok(airGLSL.includes('float ice=smoothstep(.92,1.05,h);')&&airGLSL.includes('source+=dC*(direct*(lit+ice*exp(-tau)*airHalo(muView))+ambient);'))
  }finally{setElevations([])}
  assert.ok(!(await import('../air.js?halo-off')).airGLSL.includes('airHalo'),'nothing with the switch off')
})
