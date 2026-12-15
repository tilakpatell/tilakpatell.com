import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {frame,milky,rad,J2000,DAY,updateSolar} from '../catalog.js'
import {systemFor,updateGenerated} from '../generate.js'
import {startDate} from '../nav.js'
import {terrainHeight,terrainPatch,inlandWater} from '../terrain.js'
import {climateAt} from '../climate.js'
import {biomeSites} from '../biomes.js'
import {marshSites,marshAt,marshHeight,marshOffset,marshFrame} from '../marsh.js'

const dayNumber=(startDate-J2000)/DAY
updateSolar(dayNumber)
const o=updateGenerated(systemFor(milky,0),dayNumber).planets[2]
const radius=o.r*1000
const local=frame(o,dayNumber).transpose(),light=o.localPos.clone().normalize().negate()
const sun=light.clone().applyMatrix3(local)
const near=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b} within ${tol}`)
function direction(site){
 const a=site.a*rad,b=site.b*rad
 return new Vector3(Math.cos(a)*Math.cos(b),Math.sin(b),Math.sin(a)*Math.cos(b))
}
function offset(site,x,y){
 const f=marshFrame(site.type)
 return new Vector3(...f.across).multiplyScalar(x).addScaledVector(new Vector3(...f.along),y)
}
const height=n=>radius*terrainHeight(n,o.k,o.seed,o.r,false,o.eq||o.temp)

test('Both floodplains lie in naturally wet, warm, sunlit lowlands away from existing riverbeds',()=>{
 assert.deepEqual(marshSites.map(s=>s.type).sort(),['glades','swamp'])
 for(const site of marshSites){
   const n=direction(site),q=marshAt(o,n)
   const eye=n.clone().multiplyScalar(1+(q.level+site.h*1000)/radius)
   const v={obj:o,eye,local,light,dayNumber,clearance:site.h/o.r}
   assert.equal(q.type,site.type)
   assert.ok(q.weight>.99&&q.water&&q.depth>.1&&q.depth<1)
   assert.ok(site.h>0&&Number.isFinite(site.look)&&Number.isFinite(site.heading))
   assert.ok(n.dot(sun)>Math.sin(15*rad))
   assert.equal(inlandWater(v),null)
   const c=climateAt(v)
   assert.equal(c.biomeId,'wetland')
   assert.ok(c.moisture>.6&&c.temp>15)
   near(height(n),q.level)
   near(marshAt(o,eye).depth,q.depth)
   const patch=terrainPatch(v)
   near(patch.height(0,0,0),0)
   near(patch.ground*radius,q.level)
   near(patch.slope.length(),0)
 }
})

test('Plant probes and terrain collision agree on sloughs, shallow margins, peat ridges and tree islands',()=>{
 for(const site of marshSites){
   const base=direction(site),origin=marshAt(o,base)
   let deep=0,shallow=0,bank=0,island=0
   for(let x=-55;x<=55;x+=2)for(let y=-51;y<=55;y+=2){
     const offsetM=offset(site,x,y)
     const n=base.clone().addScaledVector(offsetM,1/radius).normalize()
     const q=marshAt(o,n)
     const elevation=marshOffset(o,base,offsetM.x,offsetM.y,offsetM.z)
     near(elevation,q.elevation,1e-6)
     near(q.depth,Math.max(0,-elevation),1e-6)
     near(height(n),origin.level+Math.max(0,elevation),1e-6)
     assert.equal(q.water,q.elevation<0)
     assert.ok(q.elevation>-1&&q.elevation<2)
     if(q.elevation<-.28)deep++
     else if(q.water)shallow++
     else if(q.elevation<.35)bank++
     else island++
   }
   assert.ok(deep>100&&shallow>100&&bank>100&&island>20)
 }
})

test('The margins are dry before blending back into untouched terrain',()=>{
 for(const site of marshSites){
   let blended=0
   for(let a=0;a<Math.PI*2;a+=Math.PI/10){
    for(let d=600;d<=5400;d+=70){
     const p=offset(site,d*Math.sin(a),d*Math.cos(a))
     const n=direction(site).addScaledVector(p,1/radius).normalize()
     const q=marshAt(o,n),datum=.015
     const h=marshHeight(n.x,n.y,n.z,datum,o.seed,o.r)
     if(!q){assert.equal(h,datum);continue}
     if(q.weight===1)continue
     assert.ok(!q.water&&q.weight>0&&q.weight<1)
     near(h,datum*(1-q.weight)+(q.level+q.elevation)*q.weight/8500)
     blended++
    }
   }
   assert.ok(blended>40)
 }
})

test('Wetland shaping leaves existing scenic locations and unrelated planets untouched',()=>{
 const n=direction(marshSites[0])
 for(const other of [{...o,k:2},{...o,map:'earth'},{...o,r:6400},{...o,seed:615}]){
   assert.equal(marshAt(other,n),null)
   assert.ok(Number.isNaN(marshOffset(other,n,0,0,0)))
 }
 for(const location of biomeSites){
   const p=direction(location)
   assert.equal(marshAt(o,p),null)
   assert.equal(marshHeight(p.x,p.y,p.z,.37,o.seed,o.r),.37)
 }
})
