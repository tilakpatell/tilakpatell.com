import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {seaState,oceanModes,swellPhase,waveFields} from '../ocean.js'
import {windWaveHeight,coastalFetch,marineConditions} from '../seas.js'

const world={id:'u1:mw:0:2',k:1,seed:614,r:6626,g:10.06,pressure:1.03,temp:291,spin:1.068,tilt:21.4}
const close=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`)

test('Deep-water dispersion scales with local gravity, both wave bands are spatially periodic',()=>{
 const state=seaState(world,5)
 for(const period of [24,240]){
  const modes=s=>oceanModes(period,period===24,s)
  const a=modes(state),weak=modes({...state,g:state.g*.25})
  assert.deepEqual(a,modes(state))
  assert.notDeepEqual(a,modes({...state,seed:111}))
  for(let i=0;i<a.length;i+=4){
   const [x,y,omega,energy]=a.slice(i,i+4)
   assert.ok(Number.isInteger(x)&&Number.isInteger(y)&&energy>0)
   close(omega,Math.sqrt(2*Math.PI*Math.hypot(x,y)*state.g/period),1e-6)
   close(weak[i+2],omega*.5)
  }
 }
})

test('Aerial wave phase stays fixed to a world-space point across a camera rebase and advances at phase velocity',()=>{
 const state=seaState(world,6)
 const X=-5_793_482.31,Y=3_861_720.25,t=157.21
 const a=swellPhase(state,X,Y,t),b=swellPhase(state,X+2587.1,Y-915.9,t)
 close(Math.sin(a.x+2587.1*a.z-915.9*a.w),Math.sin(b.x))
 close(Math.cos(a.y+1.62*(2587.1*(.96*a.z-.28*a.w)-915.9*(.28*a.z+.96*a.w))),Math.cos(b.y))
 const omega=Math.sqrt(state.g*Math.hypot(a.z,a.w))
 close(Math.sin(a.x-omega),Math.sin(swellPhase(state,X,Y,t+1).x))
})

test('Wind seas respect the duration, fetch and fully developed limits',()=>{
 const height=(fetch,time)=>windWaveHeight(10,fetch,time,10)
 close(height(1e8,1e8),2.433)
 close(height(1000,1e8),.16)
 close(height(1e8,100),.000851*100**(5/7))
 assert.equal(windWaveHeight(0,3000,500),0)
 assert.ok(height(70000,10)<height(70000,50000))
 const offshore=seaState(world,16),lake=seaState(world,16,0,0,{fresh:true,reach:850})
 assert.ok(lake.significant<offshore.significant*.22)
 assert.ok(lake.waveLength<offshore.waveLength)
})

test('A coastal barrier shortens upwind fetch while a rising tide raises the local breaking limit',()=>{
 const n=new Vector3(1,0,0),east=new Vector3(0,0,1),R=world.r*1000
 const terrain=p=>(p.z*R<-3400?28:-.41)/R
 const blocked=coastalFetch(world,n,east,terrain)
 const open=coastalFetch(world,n,east.clone().negate(),terrain)
 assert.ok(blocked.reach>2000&&blocked.reach<7000&&open.reach>300000)
 close(blocked.depth,.41)
 const flood=coastalFetch(world,n,east,terrain,.95)
 close(flood.depth,1.36)
 const high=seaState(world,44,0,0,flood)
 const low=seaState(world,44,0,0,blocked)
 close(low.significant,.78*.41)
 close(high.significant,.78*1.36)
 assert.ok(high.strength>low.strength)
})

test('Directional spectrum rotates energy continuously while preserving every mode and phase velocity',()=>{
 const sample=a=>oceanModes(240,false,seaState(world,17,0,0,{windHeading:a}))
 const base=sample(0)
 for(let a=-Math.PI;a<=Math.PI;a+=.22){
  const m=sample(a),nearby=sample(a+.00001)
  let x=0,y=0,e=0
  for(let i=0;i<m.length;i+=4){
   assert.deepEqual(m.subarray(i,i+3),base.subarray(i,i+3))
   close(m[i+3],nearby[i+3],.00001)
   const weight=m[i+3]**2/Math.hypot(m[i],m[i+1])
   x+=weight*m[i];y+=weight*m[i+1];e+=m[i+3]**2
  }
  close(e,.371**2*2)
  assert.ok(Math.cos(Math.atan2(y,x)-a)>.87)
 }
})

test('Storm waves persist through the calm eye in natural forecasts and accelerated playback',()=>{
 const n=new Vector3(1,0,0),v={obj:world,dayNumber:36,clearance:0,climate:{wind:3},windVector:new Vector3(0,0,3)}
 const sea=()=>marineConditions(v,n,'z','y',new Vector3())
 const ordinary=sea()
 v.forecast={storm:{peakWind:52},strength:.92,eye:1,eyewall:0}
 const eye=sea()
 assert.ok(eye.significant>ordinary.significant*2)
 assert.equal(eye.roughness,ordinary.roughness)
 delete v.forecast
 v.storm={kind:'cyclone',peakWind:52,intensity:.92,eye:1,eyewall:0}
 close(sea().significant,eye.significant)
 v.storm.eye=0;v.storm.eyewall=1;v.climate.wind=45
 assert.ok(sea().breaking>eye.breaking)
 assert.ok(sea().significant>eye.significant)
})

test('Wind and cyclones steepen the sea, with bounded energy and persistent crest foam',()=>{
 const calm=seaState(world,2),breeze=seaState(world,8),cyclone=seaState(world,44,1,1)
 assert.ok(calm.strength<breeze.strength&&breeze.strength<cyclone.strength&&cyclone.strength<=2.74)
 assert.ok(calm.breaking<breeze.breaking&&breeze.breaking<cyclone.breaking&&cyclone.breaking===1)
 const draws=[]
 let target
 const mock={
  extensions:{has:()=>true},getRenderTarget:()=>target,setRenderTarget:t=>target=t,
  render(scene){
   const u=scene.children[0].material.uniforms
   assert.notEqual(target.texture,u.uPrevious.value)
   draws.push([u.uShort.value,u.uPhase.value,u.uPersistence.value,u.uPrevious.value])
  }
 }
 const ocean=waveFields(mock)
 const v={obj:world,eye:new Vector3(.33,.2,.4),dayNumber:230,time:0,clearance:.00001,clouds:true,climate:{wind:7,water:true}}
 const first={...ocean.draw(v)}
 assert.equal(draws.length,2)
 assert.equal(draws[0][2],0)
 ocean.draw(v)
 assert.equal(draws.length,2)
 v.time=.27
 const next={...ocean.draw(v)}
 assert.equal(draws.length,4)
 assert.equal(draws[2][3],first.uSwell)
 assert.equal(draws[3][3],first.uChop)
 assert.notEqual(next.uSwell,first.uSwell)
 assert.ok(draws[2][2]<1&&draws[2][2]>draws[3][2]&&draws[3][2]>0)
 v.clearance=.4;v.time++
 ocean.draw(v)
 assert.equal(draws.length,4)
 v.clearance=.00001;v.obj={...world,id:'other'}
 ocean.draw(v)
 assert.equal(draws[4][2],0)
})

test('With sea-optics the sea reflects the same air the ground is lit by, and with it off the baseline text',async()=>{
 const {setElevations}=await import('../elevate.js')
 const {terrainGLSL}=await import('../terrain.js')
 const off=(await import('../ocean.js')).waterGLSL
 setElevations(['sea-optics'])
 try{
  const on=(await import('../ocean.js?sea-optics')).waterGLSL
  // (terrain.js's skyDiffuse is the ground's skylight, its column at 2.76)
  assert.ok(terrainGLSL.includes('skyDiffuse=.023+.39*(1.-exp(-uRay*2.76));'))
  assert.ok(on.includes('vec3 airy=.023+.39*(1.-exp(-uRay*path));'))
  assert.ok(!off.includes('airy'))
  // the old tint's level is kept, only its colour comes from the air
  assert.ok(on.includes('sky=airy*(dot(sky,vec3(.2126,.7152,.0722))/max(dot(airy,vec3(.2126,.7152,.0722)),1.e-6));'))
 }finally{setElevations([])}
})

test('With sea-optics the dusk glow is dimmed once, low sky takes the sun’s colour, and a clear sea shows its bed by depth',async()=>{
 const {setElevations}=await import('../elevate.js')
 const off=(await import('../ocean.js')).waterGLSL
 setElevations(['sea-optics'])
 try{
  const on=(await import('../ocean.js?sea-dusk')).waterGLSL
  // the glow is added after the hour's dimming of the scattered sky, not before it
  const dim=on.indexOf('sky*=light*(.15+.85*sqrt(max(0.,mu)))'),glow=on.indexOf('sky+=glow*')
  assert.ok(dim>0&&glow>dim)
  assert.ok(!on.includes('sky+=sun*(.052+.28*pow(forward,12.))*(1.-elev);'))
  assert.ok(off.includes('sky+=sun*(.052+.28*pow(forward,12.))*(1.-elev);'))
  assert.ok(on.includes('airy*=mix(vec3(1.),sun/sunLum,1.-cSky);'))
  // two-way Beer-Lambert to the bed, clear (Jerlov I) to coastal (type 3)
  assert.ok(on.includes('vec3 through=exp(-2.*kd*max(depth,0.));'))
  assert.ok(on.includes('mix(vec3(.46,.11,.10),vec3(.36,.062,.024),clear)'))
  assert.ok(on.includes('body=body*(1.-through)+sand*through*caustic;'))
  assert.ok(!off.includes('vec3 through='))
 }finally{setElevations([])}
})

test('Clear tropical water shows a pale bed at ten metres where green coastal water has lost it',()=>{
 // the same constants as the shader's kd, two ways through the water
 const through=(kd,d)=>kd.map(k=>Math.exp(-2*k*d))
 const tropical=through([.36,.062,.024],10),coastal=through([.46,.11,.10],10)
 assert.ok(tropical[2]>.6&&tropical[1]>.25&&tropical[0]<.001)   // blue and green reach the sand: turquoise
 assert.ok(coastal[2]<.15&&coastal[1]<.15)                      // the bed is gone in ten metres
 assert.ok(through([.36,.062,.024],40)[1]<.01)                    // past forty metres even clear water is deep blue
})
