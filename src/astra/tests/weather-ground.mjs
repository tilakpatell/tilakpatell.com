import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createWeather} from '../weather.js'
import {terrainPatch} from '../terrain.js'

const radius=6371000
const land={k:1,r:6371,g:9.81,air:.3,seed:42}
function frame(temp=12,alt=1){
  return {obj:land,clouds:true,eye:new T.Vector3(0,1+alt/radius,0),
    clearance:alt/radius,local:new T.Matrix3(),view:new T.Matrix3(),
    light:new T.Vector3(0,1,0),quality:1,shift:0,time:21,
    scale:new T.Vector2(.8,.45),climate:{temp,precipitation:1,wind:4}}
}
function capture(weather,v){
  let u
  weather.draw({domElement:{height:2160},render(scene){
    const {geometry,material}=scene.children[0]
    assert.ok(geometry.instanceCount>0)
    assert.ok(material.depthTest&&!material.depthWrite)
    u=material.uniforms
  }},v)
  return u
}

test('rain and snow share terrain depth and sampled surface relief',()=>{
  const weather=createWeather(T)
  for(const temp of [12,-6]){
    const v=frame(temp),patch=terrainPatch(v),u=capture(weather,v)
    assert.equal(u.snow.value,+(temp<0))
    assert.deepEqual(u.depthPlanes.value.toArray(),[.045,5500])
    assert.deepEqual(u.patchOffset.value.toArray(),[0,0,0,1])
    const {data,width,height}=u.relief.value.image
    assert.equal(width,height)
    assert.equal(u.relief.value.magFilter,T.LinearFilter)
    // At the north pole east is +Z and across is +X.
    const mid=(width-1)/2
    let range=0
    for(let j=-10;j<=10;j++)for(let i=-10;i<=10;i++){
      const relief=T.DataUtils.fromHalfFloat(data[(mid+j)*width+mid+i])
      const h=relief+.5*(i*u.ground.value.x+j*u.ground.value.y)
      assert.ok(Math.abs(h-patch.height(j*.5,0,i*.5))<.002)
      range=Math.max(range,Math.abs(relief))
    }
    assert.ok(range>.08)
  }
})

test('turning and walking reuse world samples until the observer approaches the tile edge',()=>{
  const weather=createWeather(T),v=frame()
  // Keep away from the pole where the east vector changes discontinuously.
  v.eye.x=.00005
  const u=capture(weather,v),tex=u.relief.value,version=tex.version
  assert.equal(u.patchOffset.value.w,1)
  const turned={...v,view:new T.Matrix3().set(-1,0,0,0,1,0,0,0,-1)}
  capture(weather,turned)
  assert.equal(tex.version,version)
  const walk=d=>({...turned,eye:v.eye.clone().add(new T.Vector3(d/radius,0,0))})
  const moved=walk(.6)
  capture(weather,moved)
  assert.equal(tex.version,version)
  const {x,y,z}=u.patchOffset.value
  assert.ok(Math.abs(y-.6)<.001&&Math.abs(x)<.001)
  const patch=terrainPatch(moved)
  const anchor=patch.up.clone().cross(new T.Vector3(0,0,1)).multiplyScalar(-y)
  assert.ok(Math.abs(z+anchor.dot(patch.slope)-patch.height(...anchor.toArray()))<1e-6)
  capture(weather,walk(2))
  assert.equal(tex.version,version+1)
  assert.equal(u.patchOffset.value.y,0)
})

test('water and high flight skip land contact, and disabled weather skips rendering',()=>{
  const weather=createWeather(T),v=frame()
  const u=capture(weather,v)
  assert.equal(u.patchOffset.value.w,1)
  capture(weather,{...v,climate:{...v.climate,water:true}})
  assert.equal(u.patchOffset.value.w,0)
  capture(weather,frame(-5,8))
  assert.equal(u.patchOffset.value.w,.5)
  capture(weather,frame(-5,11))
  assert.equal(u.patchOffset.value.w,0)
  assert.equal(capture(weather,{...v,clouds:false}),undefined)
  assert.equal(capture(weather,{...v,climate:{...v.climate,precipitation:0}}),undefined)
})

test('snow lying on the ground drifts in the wind though none falls, white and without dust devils',async()=>{
  // (behind the 'weather' elevation: its module read again with the switch on)
  globalThis.__ASTRA_ELEVATE__='weather'
  const {setElevations}=await import('../elevate.js')
  setElevations('weather')
  const lifted=await import('../weather.js?weather')
  setElevations([])
  delete globalThis.__ASTRA_ELEVATE__
  const weather=lifted.createWeather(T)
  const dry=(snow,wind,alt=1)=>{const v=frame(-12,alt);v.climate={temp:-12,precipitation:0,wind,snow};return v}
  // (a calm cold day: nothing in the air)
  let drawn=false
  weather.draw({domElement:{height:2160},render(){drawn=true}},dry(.9,2))
  assert.equal(drawn,false)
  // (a wind over snow: the saltation population, as snow)
  const u=capture(weather,dry(.9,14))
  assert.ok(u.sand.value>.9)
  assert.equal(u.frost.value,1)
  // (bare rock in the same wind lifts nothing; high over the snow, nothing either)
  drawn=false
  weather.draw({domElement:{height:2160},render(){drawn=true}},dry(0,14))
  assert.equal(drawn,false)
  drawn=false
  weather.draw({domElement:{height:2160},render(){drawn=true}},dry(.9,14,60))
  assert.equal(drawn,false)
})
