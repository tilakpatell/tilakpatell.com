import test from 'node:test'
import assert from 'node:assert/strict'
import {solar,DAY,J2000,orbit,frame} from '../catalog.js'
import {giantTracks,giantView,giantUniforms,giantWeatherAt} from '../giant.js'

const generated={k:3,seed:32531451,r:72031,temp:163,spin:.43,world:{jet:1.12,haze:.19}}
const jupiter=solar[5],saturn=solar[6],uranus=solar[7],neptune=solar[8]
test('Local wind is slow at the centre, reaches peak speed on the rim and dies away',()=>{
 for(const obj of [jupiter,saturn,neptune,generated]){
  const tracks=giantTracks(obj),t=tracks[0]
  const x=t.normal.clone().set(-Math.sin(t.a),0,Math.cos(t.a))
  const along=km=>t.normal.clone().multiplyScalar(Math.sqrt(1-(km/obj.r)**2)).addScaledVector(x,km/obj.r)
  const rim=t.mode===3?1.45*t.eyeRadius:.8*t.radius
  const v={obj,eye:along(rim)}
  giantUniforms(v)
  assert.ok(giantWeatherAt(obj,tracks,t.normal).wind<1e-6)
  assert.ok(Math.abs(v.giantWeather.wind-t.wind)<1e-6)
  assert.ok(Number.isFinite(v.giantWeather.bearing))
  assert.equal(giantWeatherAt(obj,[t],along(1.81*t.radius)),null)
 }
})
test('Cloud atlas anchors stay fixed as atmospheric flows turn',()=>{
 for(const o of [jupiter,saturn,uranus,neptune]){
  const first=giantTracks(o,0),later=giantTracks(o,4314)
  assert.ok(first.length>=2&&first.length<=4)
  for(const [i,t] of first.entries()){
   assert.ok(Math.abs(t.normal.length()-1)<1e-12)
   assert.deepEqual(t.normal,later[i].normal)
   assert.notEqual(t.phase,later[i].phase)
   assert.ok(t.wind>0&&t.radius>t.eyeRadius)
  }
 }
 const red=giantTracks(jupiter)[0]
 assert.equal(red.name,'Great Red Spot')
 assert.ok(red.b<0&&red.radius>6371)
 const hex=giantTracks(saturn)[0]
 assert.equal(hex.b,Math.PI/2)
 assert.equal(hex.eyeRadius,1000)
 assert.equal(hex.radius,15000)
 assert.equal(hex.wind,150)
})
test('Procedural atmospheres reproduce cells and drift, respecting climate and planet class',()=>{
 const t=giantTracks(generated,28411)
 assert.deepEqual(t,giantTracks({...generated},28411))
 assert.notDeepEqual(t[0].normal,giantTracks({...generated,seed:9},28411)[0].normal)
 assert.notDeepEqual(t[0].normal,giantTracks(generated,2811)[0].normal)
 assert.equal(giantTracks({...generated,k:4})[0].mode,4)
 assert.ok(giantTracks({...generated,temp:1800})[0].wind>t[0].wind)
 assert.equal(giantTracks(solar[3]).length,0)
})
test('UI tracks match GPU cells and all three views stay above the cloud deck',()=>{
 for(const obj of [jupiter,saturn,uranus,neptune,generated]){
  const v={obj,skyTime:93879.5}
  const {uGiantCells:c,uGiantDynamics:d}=giantUniforms(v)
  assert.equal(c.length,16)
  assert.equal(d.length,16)
  for(const [i,t] of v.giantTracks.entries()){
   assert.deepEqual(Array.from(c.slice(i*4,i*4+4)),[...t.normal.toArray(),t.radius/obj.r].map(Math.fround))
   assert.deepEqual(Array.from(d.slice(i*4,i*4+4)),[t.ratio,t.phase,t.intensity,t.mode].map(Math.fround))
   const views=['orbit','eye','wall'].map(level=>giantView(obj,t,level))
   assert.ok(views[0].h>views[1].h&&views[1].h>views[2].h)
   for(const loc of views){
    assert.ok(loc.h>obj.r*.0005)
    assert.ok(Math.abs(loc.a)<=Math.PI&&Math.abs(loc.b)<Math.PI/2)
    assert.ok(Number.isFinite(loc.look))
   }
  }
 }
 const v={obj:solar[3]}
 assert.ok(giantUniforms(v).uGiantCells.every(x=>x===0))
 assert.deepEqual(v.giantTracks,[])
})
test('Reference UTC dates place Solar System field sites on their day sides',()=>{
 const start=Date.UTC(2026,4,17,15,21)
 for(const [o,date] of [[jupiter,start],[saturn,Date.UTC(2017,4,25)],
                       [uranus,start],[neptune,Date.UTC(2026,4,17,22,24)]]){
  const days=(date-J2000)/DAY
  const localSun=orbit(o.i,days).normalize().negate().applyMatrix3(frame(o,days).transpose())
  assert.ok(localSun.dot(giantTracks(o)[0].normal)>.32)
 }
})
