import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {earth,DAY,J2000,rad} from '../catalog.js'
import {startDate} from '../nav.js'
import {lookup} from '../expedition.js'
import {terrainHeight} from '../terrain.js'
import {stormTracks,weatherAt} from '../circulation.js'
const home=lookup('u1:mw:0:2'),day=(startDate-J2000)/DAY
const radial=(a,b)=>new Vector3(Math.cos(b)*Math.cos(a),Math.sin(b),Math.cos(b)*Math.sin(a))

test('Warm ocean storms are stable across time jumps, with visible motion and independent tracks',()=>{
 for(const o of [home,earth,lookup('u1:mw:13:2')]){
   const tracks=stormTracks(o,day)
   assert.ok(tracks.length>0&&tracks.length<=3)
   const soon=stormTracks(o,day+.01)
   assert.ok(tracks[0].normal.distanceTo(soon[0].normal)>1e-5)
   stormTracks(o,day-55);stormTracks(o,day+35)
   assert.deepEqual(stormTracks(o,day),tracks)
   for(let d=day-33;d<day+33;d+=.85){
    for(const s of stormTracks(o,d)){
      assert.ok(s.intensity>0&&s.intensity<=1)
      assert.ok(Math.abs(s.b)>5*rad&&Math.abs(s.b)<31*rad)
      assert.ok(Math.abs(s.normal.length()-1)<1e-10)
      assert.ok(terrainHeight(s.normal,o.k,o.seed,o.r,!!o.map,o.eq||o.temp,0,true)<=0)
    }
   }
 }
})
test('The calm eye, wet eyewall and rotating rainbands occupy the same body-fixed storm',()=>{
 const tracks=stormTracks(home,day)
 assert.equal(tracks.length,3)
 const s=tracks[0]
 const offset=f=>radial(s.a+f*s.radius/home.r/Math.cos(s.b),s.b)
 const sample=f=>weatherAt(home,day,offset(f),tracks,0)
 const eye=sample(0),wall=sample(.076)
 assert.ok(eye.wind<6&&eye.precipitation<.05&&eye.eye>.99)
 assert.ok(wall.wind>50&&wall.eyewall>.99&&wall.precipitation>.95)
 assert.ok(Math.cos(wall.heading)>.8)
 assert.equal(sample(1.5).storm,null)
 const rain=[]
 for(let t=0;t<90;t+=3)rain.push(weatherAt(home,day,offset(.34),tracks,t).rainband)
 assert.ok(Math.max(...rain)>.92&&Math.min(...rain)<.05)
})
test('Cold, airless, gaseous and dry planets do not generate tropical cyclones',()=>{
 for(const o of [{...home,temp:237},{...home,air:0},lookup('u1:mw:0:3'),lookup('u1:mw:0:0')])
  assert.deepEqual(stormTracks(o,day),[])
})
test('A moving weather front is continuous across the date line',()=>{
 const nearEdge=s=>radial((180-s*1e-7)*rad,47*rad)
 const a=weatherAt(home,day,nearEdge(1),[]),b=weatherAt(home,day,nearEdge(-1),[])
 assert.ok(Math.abs(a.front-b.front)<1e-6)
 assert.ok(Math.abs(a.front-weatherAt(home,day+1,nearEdge(1),[]).front)>.001)
})

test('The weather reads the sea where the river network stands, and never builds the network to read it',async()=>{
 // (drainage cuts land down to the sea's level, never below it, so a land-or-sea ask needs no network; a weather
 // read that built one paid 2.5 s a wet world for a 24 MiB table, 2026-12-16)
 const {setElevations,elevations}=await import('../elevate.js')
 const {drainageHeld,baseGround}=await import('../terrain.js')
 const was=elevations()
 setElevations(['drainage'])
 try{
  const held=drainageHeld()
  const o=home
  const tracks=stormTracks(o,day)
  for(let i=0;i<40;i++)weatherAt(o,day,radial(i*.37,Math.sin(i)*1.2),tracks)
  assert.equal(drainageHeld(),held,'a river network was built for the weather')
  // the ground it reads is the ground without the network's valleys: the same with drainage off
  setElevations([])
  const n=radial(.3,.2),off=terrainHeight(n,1,o.seed,o.r,false,o.eq||o.temp||0,0,true)
  setElevations(['drainage'])
  assert.equal(baseGround(n,1,o.seed,o.r,false,o.eq||o.temp||0),off)
 }finally{setElevations(was)}
})

