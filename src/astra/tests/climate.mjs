import {Vector3 as V} from 'three'
import test from 'node:test'
import assert from 'node:assert/strict'
import {frame,solar,milky,rad,J2000,DAY} from '../catalog.js'
import {updateGenerated,systemFor} from '../generate.js'
import {climateAt} from '../climate.js'
const host=systemFor(milky,0),planet=host.planets[2]
const day=(Date.UTC(2026,4,17,15,21)-J2000)/DAY
function read(a,b,d=day){
 a*=rad;b*=rad
 updateGenerated(host,d)
 const eye=new V(Math.cos(b)*Math.cos(a),Math.sin(b),Math.cos(b)*Math.sin(a))
 return climateAt({obj:planet,eye,light:planet.localPos.clone().normalize().negate(),local:frame(planet,d).transpose(),dayNumber:d})
}
test('rainforest, storm, snow and dunes respond to local conditions',()=>{
 const rain=read(-63.955,3.33),snow=read(-61.13,10.17),desert=read(-146.4,-27.18)
 assert.ok(rain.jungle>.8&&rain.precipitation>.85&&rain.temp>18)
 assert.ok(snow.snow>.85&&snow.precipitation>.6&&snow.temp<0)
 assert.ok(desert.desert>.85&&desert.temp>27&&desert.humidity<.25)
 assert.equal(read(-160.2,-28.2).biome,'Temperate forest')
 assert.ok(climateAt({obj:solar[9]}).precipitation===0)
})
test('seasons, climate ranges and continuity across the date line',()=>{
 for(let b=-80;b<=80;b+=10){
  const l=read(-180,b),r=read(180,b)
  assert.ok(Math.abs(l.temp-r.temp)<.00001)
  for(let a=-180;a<180;a+=10){
   const c=read(a,b)
   for(const k of ['snow','precipitation','humidity','jungle','desert','cloud'])assert.ok(c[k]>=0&&c[k]<=1)
   assert.ok(Number.isFinite(c.temp)&&Number.isFinite(c.wind)&&c.wind>=0)
  }
 }
 const times=Array.from({length:15},(_,i)=>read(-63.955,3.33,day+i*planet.period/15))
 assert.ok(Math.max(...times.map(x=>x.temp))-Math.min(...times.map(x=>x.temp))>1)
})
