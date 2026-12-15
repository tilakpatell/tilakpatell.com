import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix3,Vector3} from 'three'
import {applyStorm,stormProfile,stormTypes} from '../storms.js'
test('Surface events have finite duration and bounded weather fields at different seeds and latitudes',()=>{
 for(const [kind,duration] of Object.entries(stormTypes)){
   for(const age of [-2,0,duration,duration+1,NaN])assert.equal(stormProfile({kind,age}),undefined)
   for(let i=1;i<320;i++){
     const age=i/320*duration
     const s=stormProfile({kind,age},{latitude:(i%3-1)*1.56,seed:i*112})
     if(!s)continue
     assert.ok([s.front,s.wind,s.bearing,s.cloud,s.visibility,s.flash,s.thunder].every(Number.isFinite))
     assert.ok(s.wind>=0&&s.wind<70&&s.visibility>0&&s.intensity<=1&&s.intensity>=0&&s.flash<=.78)
     assert.ok(s.power<=s.intensity&&s.squall<=1&&s.squall>=0)
   }
   assert.equal(stormProfile({kind,age:14},{altitude:21000}),undefined)
   assert.equal(stormProfile({kind,age:11,strength:0}),undefined)
 }
})
test('An advancing front reaches upwind sites first and a cyclone has two strong walls around its calm eye',()=>{
 for(const kind of ['dust','blizzard']){
   const front=stormProfile({kind,age:9})
   const before=stormProfile({kind,age:9},{z:front.front-250})
   const after=stormProfile({kind,age:9},{z:front.front+250})
   assert.ok(after.wind>before.wind&&after.visibility<before.visibility)
 }
 const phases=[18.5,29,39.5].map(age=>stormProfile({kind:'cyclone',age},{latitude:.5}))
 assert.ok(phases[0].wind>36&&phases[2].wind>36&&phases[1].wind<5)
 assert.ok(phases[1].squall===0)
 const left=stormProfile({kind:'cyclone',age:18.5},{latitude:-.5})
 assert.ok(Math.cos(left.bearing-phases[0].bearing)<-.6)
 assert.ok(stormProfile({kind:'cyclone',age:9.17}).flash>.35)
 assert.equal(stormProfile({kind:'cyclone',age:9.17},{reduced:true}).flash,0)
})
test('Wind heading remains attached to the storm as the camera pans; snow and rainfall affect local climate only',()=>{
 const c=()=>({temp:8,snow:0,precipitation:0,cloud:.1,wind:3,humidity:.22,desert:.4,biomeId:'alpine'})
 const v={obj:{r:6380,air:.01,seed:5},clouds:true,eye:new Vector3(1,0,0),view:new Matrix3(),local:new Matrix3(),climate:c(),clearance:.000001}
 const event={kind:'blizzard',age:21,origin:{a:0,b:0,heading:.52}}
 const first=applyStorm(v,event)
 assert.ok(v.climate.temp<0&&v.climate.precipitation>.7&&v.climate.snow>.7)
 assert.equal(v.climate.biomeId,'alpine')
 v.view.set(1,0,0,0,-1,0,0,0,-1)
 v.climate=c()
 const second=applyStorm(v,event)
 assert.deepEqual(first.windVector,second.windVector)
 v.climate=c()
 v.clouds=false
 assert.equal(applyStorm(v,event),undefined)
 assert.deepEqual(v.climate,c())
 v.clouds=true
 v.obj.pressure=0
 assert.equal(applyStorm(v,event),undefined)
 assert.deepEqual(v.climate,c())
 v.obj.pressure=.006
 v.obj.k=2
 const dust=applyStorm(v,{...event,kind:'dust'})
 assert.ok(dust.power>.95&&v.climate.temp<8&&v.climate.wind>12)
 assert.equal(v.climate.desert,.4)
 v.obj.air=0
 v.climate=c()
 assert.equal(applyStorm(v,event),undefined)
 assert.deepEqual(v.climate,c())
})
