import test from 'node:test'
import assert from 'node:assert/strict'
import {currentAt,currentMap} from '../currents.js'
const earth={id:'s3',k:1,r:6371,seed:140,spin:.997,period:365.256,tilt:23.44}
const other={id:'u1:mw:0:2',seed:614,spin:1.068,tilt:21.4,temp:291,pressure:1.03}
const W=512,H=256,rad=Math.PI/180
function at(lon,lat){
 const a=lon*rad,b=lat*rad
 return {x:Math.cos(a)*Math.cos(b),y:Math.sin(b),z:Math.sin(a)*Math.cos(b)}
}
const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
test('Seed and month determinism, negative dates, cache reuse',()=>{
 const a=currentMap(earth,0)
 assert.equal(a,currentMap(earth,29.999))
 assert.deepEqual(a,currentMap({...earth},0))
 assert.notDeepEqual(a,currentMap(earth,-.001))
 assert.notDeepEqual(a,currentMap(earth,30))
 const n=at(12,40)
 assert.deepEqual(currentAt(earth,n,-30),currentAt(earth,n,-.0001))
 assert.notDeepEqual(currentAt(earth,n,0),currentAt({...earth,seed:23},n,0))
})
test('RGBA map matches local currents south to north at pixel centers',()=>{
 for(const o of [earth,other]){
  const day=212
  const start=performance.now(),d=currentMap(o,day)
  console.log(o.id,'512 × 256 construction',Math.round(performance.now()-start),'ms')
  assert.ok(d instanceof Uint8Array)
  assert.equal(d.length,W*H*4)
  for(let j=0;j<H;j+=5)for(let i=0;i<W;i+=7){
   const n=at(360*(i+.5)/W-180,180*(j+.5)/H-90)
   const v=currentAt(o,n,day),k=4*(j*W+i)
   close(d[k]*6/255-3,v.east,3.001/255)
   close(d[k+1]*6/255-3,v.north,3.001/255)
   close(d[k+2]*44/255-4,v.temp,22.001/255)
   close(d[k+3]/255,v.productivity,.501/255)
   assert.ok(v.speed<=3.000001&&v.speed>=0)
   assert.ok(v.bearing>=0&&v.bearing<360)
   close(v.east,v.speed*Math.sin(v.bearing*rad))
   close(v.north,v.speed*Math.cos(v.bearing*rad))
  }
 }
})
// Compare Cartesian tangent vectors, since bearings use longitude-dependent
// north/east bases and therefore have no unique value at a geographic pole.
function tangent(o,lon,lat){
 const {east,north,temp,productivity}=currentAt(o,at(lon,lat),60)
 const a=lon*rad,b=lat*rad
 return [-east*Math.sin(a)-north*Math.sin(b)*Math.cos(a),
  north*Math.cos(b),east*Math.cos(a)-north*Math.sin(b)*Math.sin(a),temp,productivity]
}
test('Continuous tangent vectors and scalar fields at the date line and poles',()=>{
 for(const o of [earth,other,{...other,spin:-1.4}]){
  for(let lat=-90;lat<=90;lat+=4){
   const a=tangent(o,180-1e-7,lat),b=tangent(o,-180+1e-7,lat)
   a.forEach((v,i)=>close(v,b[i],1e-5))
  }
  for(const pole of [-90,90])for(let lon=-180;lon<=180;lon+=20){
   const a=tangent(o,0,pole),b=tangent(o,lon,pole*.999999999)
   a.forEach((v,i)=>close(v,b[i],1e-5))
  }
 }
})
function zonal(lat,day,key,o=earth){
 let total=0
 for(let i=-180;i<180;i+=2)total+=currentAt(o,at(i,lat),day)[key]
 return total/180
}
test('Trade currents, eastward countercurrent, westerlies and hemispheric seasons',()=>{
 assert.ok(zonal(0,0,'east')<-.25)
 assert.ok(zonal(4,0,'east')>.05)
 assert.ok(zonal(-55,0,'east')>.25)
 assert.ok(zonal(0,0,'east',{...earth,spin:-1})>.25)
 assert.ok(zonal(45,180,'temp')>zonal(45,0,'temp')+2)
 assert.ok(zonal(-45,180,'temp')<zonal(-45,0,'temp')-2)
 assert.ok(zonal(0,0,'temp')>zonal(75,0,'temp')+16)
})
