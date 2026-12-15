import test from 'node:test'
import assert from 'node:assert/strict'
import {lookup} from '../expedition.js'
import {terrainHeight} from '../terrain.js'
import {nearestVolcano,volcanoSites,volcanoPoint,volcanoCenterline,vcDrain,vcShore,vcRift} from '../volcano.js'

const vey=lookup('u1:mw:0:0')
const {cos,sin,abs,PI,hypot}=Math
const at=(a,b)=>({x:cos(a)*cos(b),y:sin(b),z:sin(a)*cos(b)})
const height=(o,n)=>o.r*terrainHeight(n,o.k,o.seed,o.r,false,o.eq||o.temp)

test('Vey preserves its caldera, basin elevation and active site address',()=>{
 const vent=nearestVolcano(vey)
 assert.equal(vent.id,'u1:mw:0:0@0:0')
 assert.equal(vent.a,150*PI/180)
 assert.equal(vent.b,0)
 assert.equal(vent.main,true)
 assert.ok(abs(height(vey,vent.normal)-5.57)<1e-9)
 const H=10/vey.r
 for(const offset of [-.09,-.04,.01,.06,.09]){
   assert.ok(abs(height(vey,at(vent.a+offset*H,0))-5.57)<1e-8)
 }
 // On average the crater rim rises above the lake and then tapers
 // towards the apron. The breached outlet is confined to one side.
 const profile=r=>Array.from({length:48},(_,j)=>{
   const angle=2*PI*j/48
   return height(vey,at(vent.a+H*r*cos(angle),H*r*sin(angle)))
 })
 const mean=a=>a.reduce((x,y)=>x+y,0)/a.length
 assert.ok(mean(profile(.33))>5.57)
 assert.ok(mean(profile(.8))>mean(profile(1.45)))
 assert.ok(mean(profile(1.45))>mean(profile(2.2)))
})

test('Nearest vent, relief and event coordinates agree across seeds and scales',()=>{
 const types=new Set()
 for(const [r,seed] of [[vey.r,vey.seed],[150,3],[8800,987.125],[12000,0]]){
   const o={k:2,r,seed,eq:1250,id:'test'}
   for(let j=-14;j<=14;j++)for(let i=-12;i<12;i++){
     const normal=at(i*PI/12,j*PI/28)
     const site=nearestVolcano(o,normal)
     types.add(site.type)
     assert.ok(site.scale>=.43&&site.scale<=1)
     assert.ok(abs(hypot(...Object.values(site.normal))-1)<1e-12)
     assert.equal(nearestVolcano(o,site.normal).id,site.id)
     assert.ok(abs(height(o,site.normal)-site.elevationKm)<1e-8)
     const {x,y,z}=site.normal
     const distance=2*r*Math.asin(hypot(normal.x-x,normal.y-y,normal.z-z)/2)
     assert.ok(abs(distance-site.distanceKm)<1e-7)
   }
   const meridian=[-1,1].map(q=>nearestVolcano(o,at(q*PI,.42)))
   assert.equal(meridian[0].id,meridian[1].id)
 }
 assert.deepEqual([...types].sort(),['Caldera','Fissure','Scoria cone','Shield volcano','Stratovolcano'])
})

function localHeight(o,v,x,y){
 const {a,b}=volcanoPoint(o,v,x,y)
 return height(o,at(a,b))/(Math.min(10,o.r*.024)*v.scale)
}

test('All five vent families are addressable even on small worlds and poleward of the last row',()=>{
 for(let i=0;i<36;i++){
   const o={...vey,r:i%2?145:8650,seed:i*123.8125}
   const sites=volcanoSites(o,at(i*.61,(i%3-1)*PI/2))
   assert.deepEqual(sites.map(v=>v.family),[0,1,2,3,4])
   for(const v of sites){
     assert.equal(nearestVolcano(o,v.normal).id,v.id)
     assert.ok(abs(height(o,v.normal)-v.elevationKm)<1e-8)
     const start=localHeight(o,v,0,0)
     let last=start
     for(let j=1;j<=48;j++){
       const y=-v.run*j/48,x=volcanoCenterline(y,v.style)
       assert.ok(abs(vcDrain(x,y,v.style))<1e-12)
       const h=localHeight(o,v,x,y)
       assert.ok(h<=last+1e-8,v.id+' '+v.type+' flow climbed uphill')
       last=h
     }
     assert.ok(last<start-.015)
   }
 }
})

test('Fissure floor is level and the four summit profiles have distinct relief',()=>{
 const [shield,scoria,rift,caldera,strato]=volcanoSites(vey)
 const h=(v,x,y=0)=>localHeight(vey,v,x,y)
 for(let i=-44;i<=44;i++){
   const x=i*.01,y=vcRift(x)
   assert.ok(vcShore(x,y,rift.style)<0)
   assert.ok(abs(h(rift,x,y)-h(rift,0))<1e-9)
   assert.ok(h(rift,x,y+.033)>h(rift,0))
 }
 assert.ok(abs(h(caldera,.31)-h(caldera,0))<1e-10)
 assert.ok(h(caldera,.73)>h(caldera,0)+.08)
 assert.ok(h(strato,.31)>h(strato,0)+.025)
 const slope=(v,x,y)=>(h(v,x)-h(v,y))/(y-x)
 assert.ok(slope(scoria,.045,.102)>.39)
 assert.ok(slope(strato,.4,1.4)>.25)
 assert.ok(slope(shield,.4,1.4)<.12)
})

test('Cold, gaseous and malformed worlds cannot start a lava eruption',()=>{
 for(const o of [null,{k:1,eq:1400,r:1000},{k:2,eq:900,r:1000},{k:2,temp:1100,r:800},{k:4,temp:1500,r:30000}]){
   assert.equal(nearestVolcano(o),null)
   assert.deepEqual(volcanoSites(o),[])
 }
 assert.equal(nearestVolcano(vey,{x:0,y:0,z:0}),null)
 assert.equal(nearestVolcano(vey,{x:NaN,y:0,z:0}),null)
})
