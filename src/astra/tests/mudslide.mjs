import assert from 'node:assert/strict'
import {Vector3 as V, Matrix3} from 'three'
import {frame,milky,rad,J2000,DAY,updateSolar} from '../catalog.js'
import {updateGenerated,systemFor} from '../generate.js'
import {terrainHeight,terrainPatch} from '../terrain.js'
import {climateAt} from '../climate.js'
import {drawMudslide,traceSlide} from '../mudslide.js'
const dayNumber=(Date.UTC(2026,4,17,15,21)-J2000)/DAY
updateSolar(dayNumber)
const host=updateGenerated(systemFor(milky,0),dayNumber),o=host.planets[2]
const a=-102.48*rad,b=-30.33*rad,heading=-1.07,alt=.014
const up=new V(Math.cos(a)*Math.cos(b),Math.sin(b),Math.sin(a)*Math.cos(b))
const z=terrainHeight(up,o.k,o.seed,o.r,false,o.eq||o.temp)
const eye=up.clone().multiplyScalar(1+z+alt/o.r)
const light=o.localPos.clone().normalize().negate()
const local=frame(o,dayNumber).transpose()
const east=new V(-Math.sin(a),0,Math.cos(a)),north=east.clone().cross(up)
const U=east.clone().multiplyScalar(Math.sin(heading)).addScaledVector(north,Math.cos(heading))
const R=east.clone().multiplyScalar(Math.cos(heading)).addScaledVector(north,-Math.sin(heading))
const basis=local.clone().transpose()
const dir=U.clone().multiplyScalar(Math.cos(.10)).addScaledVector(up,Math.sin(.10)).applyMatrix3(basis)
const r=R.clone().applyMatrix3(basis),s=r.clone().cross(dir)
const view=new Matrix3().set(r.x,s.x,dir.x,r.y,s.y,dir.y,r.z,s.z,dir.z)
const v={eye,obj:o,clearance:alt/o.r,light,local,dayNumber,w:1280,h:720,scale:{y:.4},view,event:{kind:'mudslide',duration:48,a,b,heading}}
v.climate=climateAt(v)
const patch=terrainPatch(v)
const path=traceSlide((x,z)=>patch.height(...U.clone().multiplyScalar(-z).addScaledVector(R,x)),o.g)
const {bed,arrival,front}=path
assert.ok(bed[0]-bed.at(-1)>70)
for(let i=1;i<arrival.length;i++){
 assert.ok(arrival[i]>arrival[i-1])
 assert.ok(Math.abs(i-front(arrival[i]))<1e-6)
}
assert.ok(arrival.at(-1)<44)
console.log('Drop m',bed[0]-bed.at(-1),'time at viewpoint',arrival[137],'final arrival',arrival.at(-1))
let count=0
function checkFront(mesh){
 const p=mesh.geometry.attributes.position
 let cols=1
 while(cols<p.count&&p.getZ(cols)===p.getZ(0))cols++
 const edge=[],delta=new V()
 let peak=0,gradient=0
 for(let i=Math.ceil(cols*.29);i<cols*.71;i++){
  let end=-Infinity,prev=0
  for(let k=i;k<p.count;k+=cols){
   const x=p.getX(k),z=p.getZ(k)
   const base=patch.height(...delta.copy(U).multiplyScalar(-z).addScaledVector(R,x))
   const depth=Math.max(0,p.getY(k)-base)
   if(depth>.09)end=z
   peak=Math.max(peak,depth)
   gradient=Math.max(gradient,Math.abs(depth-prev))
   prev=depth
  }
  if(Number.isFinite(end))edge.push(end)
 }
 const spread=Math.max(...edge)-Math.min(...edge)
 console.log('Peak m',peak,'max thickness step m',gradient,'front spread m',spread)
 assert.ok(peak>.9&&peak<1.95)
 assert.ok(gradient<.75)
 assert.ok(spread>4)
}
const gl={render(scene,cam){
 count++
 const mesh=scene.children.find(o=>o.isMesh&&!o.isInstancedMesh)
 assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
 assert.ok(mesh.geometry.attributes.normal.array.every(Number.isFinite))
 assert.ok(Math.abs(cam.quaternion.length()-1)<1e-6)
 const fwd=cam.getWorldDirection(new V())
 assert.ok(fwd.z<-.99)
 const stones=scene.children.filter(o=>o.isInstancedMesh)
 assert.ok(stones.every(o=>o.instanceMatrix.array.every(Number.isFinite)))
 if(v.event.age===16||v.event.age===18){
  assert.equal(stones.length,3)
  assert.ok(stones.every(o=>o.count>0))
  checkFront(mesh)
 }
}}
for(const age of [0,1,6,16,18,27,39,47.8,7,18]){
 v.event.age=age
 drawMudslide(gl,v)
}
assert.equal(count,10)
