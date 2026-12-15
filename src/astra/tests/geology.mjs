import test from 'node:test'
import assert from 'node:assert/strict'
import {supportsPlates,geologyAt,plateLines,createQuake,sampleQuake} from '../geology.js'
const earth={k:1,r:6371,id:'s3',seed:140},ice={k:6,r:1560.8,id:'s13',seed:3234}
const rad=Math.PI/180
const at=(lon,lat)=>({x:Math.cos(lat*rad)*Math.cos(lon*rad),y:Math.sin(lat*rad),z:Math.cos(lat*rad)*Math.sin(lon*rad)})
const sep=(a,b)=>2*Math.asin(Math.min(1,Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)/2))
const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
const types=['Convergent','Divergent','Transform']
test('Only solid surfaces have illustrative plates',()=>{
 for(const k of [0,1,2,5,6])assert.ok(supportsPlates({...earth,k}))
 for(const o of [null,{...earth,gal:true},{...earth,qso:true},...([3,4,7].map(k=>({...earth,k})))]){
  assert.equal(supportsPlates(o),false)
  assert.equal(geologyAt(o,at(0,0)),null)
  assert.equal(createQuake(o,at(0,0)),null)
  assert.deepEqual(plateLines(o),[])
 }
})
test('Seeded plate cells, signed convergence and nearest boundary distances',()=>{
 const same={...earth},changed={...earth,seed:earth.seed+1}
 assert.notDeepEqual(geologyAt(earth,at(0,0)),geologyAt(changed,at(0,0)))
 for(const o of [earth,ice])for(let lon=-180;lon<=180;lon+=15)for(let lat=-90;lat<=90;lat+=10){
  const n=at(lon,lat),g=geologyAt(o,n)
  if(o===earth)assert.deepEqual(g,geologyAt(same,n))
  assert.ok(g.plate>0&&g.neighbor>0&&g.plate!==g.neighbor)
  assert.ok(g.activity>=0&&g.activity<=1)
  close(g.rate,Math.hypot(g.convergence,g.shear))
  assert.ok(types.includes(g.type))
  if(g.type==='Convergent')assert.ok(g.convergence>=0)
  if(g.type==='Divergent')assert.ok(g.convergence<0)
  const boundary=at(g.lon,g.lat)
  close(g.distance,o.r*sep(n,boundary))
  close(geologyAt(o,boundary).distance,0)
 }
})
test('Exact map edges join at triple points and split at the date line',()=>{
 for(const cols of [256,512]){
  const lines=plateLines(earth,cols),junctions=new Map(),seen=new Set()
  assert.equal(lines,plateLines(earth,cols))
  for(const [x,y,u,v,type] of lines){
   seen.add(type)
   assert.ok(Math.abs(x-u)<=180)
   const a=at(x,y),b=at(u,v)
   assert.ok(sep(a,b)<=Math.PI*2/cols+1e-9)
   for(const [lon,lat] of [[x,y],[u,v]]){
    assert.ok(Math.abs(lon)<=180&&Math.abs(lat)<=90)
    close(geologyAt(earth,at(lon,lat)).distance,0)
    const key=[lon===180?-180:lon,lat].join(',')
    junctions.set(key,(junctions.get(key)||0)+1)
   }
  }
  assert.equal(seen.size,3)
  assert.ok([...junctions.values()].includes(3))
  assert.ok([...junctions.values()].every(k=>k===2||k===3))
 }
})
test('A local event on a boundary shares its epicenter and source mechanism',()=>{
 const edge=geologyAt(earth,at(42,-13)),n=at(edge.lon,edge.lat)
 const e=createQuake(earth,n)
 close(e.range,0)
 close(e.depth,e.distance)
 assert.equal(e.type,edge.type)
})
test('Seeded source, separate P and S arrivals, smooth finite decay and attenuation',()=>{
 for(const o of [earth,ice])for(const n of [at(0,0),at(180,89.99),at(-179.999,0)]){
  const e=createQuake(o,n,31)
  assert.deepEqual(e,createQuake({...o},n,31))
  assert.notDeepEqual(e,createQuake(o,n,32))
  close(e.range,sep(n,at(e.lon,e.lat))*o.r)
  close(e.distance,Math.hypot(e.range,e.depth))
  close(e.p,e.distance/(o===ice?3.85:6.1))
  close(e.s,e.distance/(o===ice?1.94:3.55))
  assert.ok(0<e.p&&e.p<e.s&&e.s<e.duration)
  for(const [t,phase] of [[0,'Waiting'],[e.p,'P wave'],[e.s,'S wave'],[e.s+3,'Coda'],[e.duration,'Quiet']])
   assert.equal(sampleQuake(e,t).phase,phase)
  for(const t of [0,e.p,e.duration-1e-5,e.duration,e.duration+1])close(sampleQuake(e,t).strength,0)
  const peak=sampleQuake(e,e.s+.4).strength
  assert.ok(peak>.05&&peak>sampleQuake({...e,distance:120},e.s+.4).strength)
  assert.ok(peak>sampleQuake({...e,magnitude:e.magnitude-1},e.s+.4).strength)
  for(let t=0;t<=e.duration+.1;t+=1/60){
   const f=sampleQuake(e,t)
   assert.ok(f.strength>=0&&f.strength<=1)
   for(const a of [f.pitch,f.roll,f.yaw])assert.ok(Math.abs(a)<.012)
   assert.equal(f.done,t>=e.duration)
  }
 }
})
