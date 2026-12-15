import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {mountainRange} from '../ranges.js'
import {terrainHeight} from '../terrain.js'
import {nearestVolcano,volcanoCenterline,volcanoPoint} from '../volcano.js'
import {sitesFor,ventView} from '../ventviews.js'
import {prepareVent,ventSurface} from '../lava.js'

const {PI,sin,cos,abs,min,max}=Math
const at=(a,b)=>new Vector3(cos(a)*cos(b),sin(b),sin(a)*cos(b))
const point=(o,site,x,y)=>{
 const {a,b}=volcanoPoint(o,site,x,y)
 return at(a,b)
}
const near=(x,y,tol=1e-9)=>assert.ok(Number.isFinite(x)&&abs(x-y)<tol,`${x} vs ${y} within ${tol}`)
const worlds=[
 {id:'small',k:2,r:150,seed:3,eq:1200},
 {id:'vey',k:2,r:5606.48,seed:265.8203125,eq:1320},
 {id:'large',k:2,r:11900,seed:987.125,temp:1500}
]

test('Folded ranges add reproducible ridges and cuts to a flat plateau without clipping high peaks',()=>{
 // Smooth, bounded inputs isolate the range profile from the terrain atlas.
 const noise=(x,y,z)=>.46*sin(x+z)+.32*cos(y-.63*x)+.22*sin(y+x-z)
 const smooth=(a,b,x)=>{const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
 const range=(x,z,amount,h=.47)=>mountainRange(x,63,z,.001,h,3.13,amount,noise,smooth)
 let ridge=-Infinity,cut=Infinity,peak=-Infinity
 for(let i=-20;i<=20;i++)for(let j=-20;j<=20;j++){
   const x=i*.53,z=j*.67,h=range(x,z,1)
   near(range(x,z,0),.47)
   assert.equal(h,range(x,z,1))
   near(range(x+1e-9,z-1e-9,1),h,1e-6)
   const high=range(x,z,1,.91)
   assert.ok(Number.isFinite(h)&&h>0&&h<1.1)
   assert.ok(Number.isFinite(high)&&high>0&&high<1.1)
   ridge=max(ridge,h);cut=min(cut,h);peak=max(peak,high)
 }
 assert.ok(ridge>.60&&cut<.42&&peak>.94)
})

// Dry samples exclude river carving. The final regional flag returns the
// unmodified province height to isolate the relief added by the range pass.
const H=o=>min(.024,(o.k===1?8.5:o.k===2?10:6)/o.r)
const height=(o,n,regional=false)=>
 terrainHeight(n,o.k,o.seed,o.r,false,o.eq||o.temp||0,0,true,regional)/H(o)
const solids=[
 ...worlds,
 {k:1,r:6626,seed:614,temp:291},
 {k:1,r:318,seed:87.5,temp:273},
 {k:6,r:1740,seed:11.5,temp:105},
 {k:0,r:7800,seed:856.25,temp:193}
]

test('Generated surfaces retain regional lowlands and add bounded relief in high country',()=>{
 for(const o of solids){
   let changed=0,unchanged=0,lo=0,hi=0
   for(let i=0;i<640;i++){
     const n=at(i*2.399963229728653,Math.asin((i+.5)/320-1))
     const h=height(o,n),base=height(o,n,true)
     assert.ok(Number.isFinite(h)&&h>=-1-1e-10&&h<=1.1+1e-10)
     if(o.k===1)assert.ok(h>=0)
     assert.equal(h,height(o,n))
     near(height(o,n.clone().multiplyScalar(1.043)),h,1e-7)
     const delta=h-base
     if(abs(delta)<1e-8)unchanged++
     if(abs(delta)>.0001)changed++
     lo=min(lo,delta);hi=max(hi,delta)
   }
   assert.ok(unchanged>50&&changed>5&&hi-lo>.01,`kind ${o.k} at ${o.r} km lost relief`)
 }
})

test('Longitude wrap, the equator, tangent chart changes and both poles are continuous',()=>{
 const eps=1e-10
 for(const o of solids){
   const same=(p,q)=>near(height(o,p),height(o,q),.00001)
   for(let i=-12;i<=12;i++){
     const a=PI*i/12,b=PI*i/24
     same(at(-PI+eps,b),at(PI-eps,b))
     same(at(a,-eps),at(a,eps))
     same(at(PI/4-eps,b),at(PI/4+eps,b))
     for(const sign of [-1,1]){
       same(at(a,sign*(PI/2-eps)),at(a+PI,sign*(PI/2-eps)))
     }
   }
 }
})

test('Vent charts invert surface coordinates and correctly project metre-scale tangent offsets',()=>{
 for(const o of worlds)for(const n of [at(PI-.001,.92),at(-PI+.001,-1.03)]){
   const vents=sitesFor(o,n)
   assert.equal(vents.length,5)
   for(const vent of vents){
     for(const [x,y] of [[0,0],[.27,-.38],[-.45,.16]]){
       const p=point(o,vent,x,y),surface=ventSurface(o,p)
       assert.equal(surface.site.id,vent.id)
       const {X,Y,chart}=surface
       near(chart.x,x);near(chart.y,y)
       near(chart.z,min(10,.024*o.r)*vent.scale)
       near(chart.w,vent.style)
       near(X.dot(p),0);near(Y.dot(p),0)
       // Compare analytic projection against the full spherical inverse.
       for(const axis of [new Vector3(1,0,0),new Vector3(0,1,0),new Vector3(0,0,1)]){
         const offset=axis.projectOnPlane(p).multiplyScalar(.4)
         const displaced=p.clone().addScaledVector(offset,1/(1000*o.r)).normalize()
         const shifted=ventSurface(o,displaced).chart
         near((shifted.x-chart.x)*chart.z*1000,offset.dot(X),1e-5)
         near((shifted.y-chart.y)*chart.z*1000,offset.dot(Y),1e-5)
       }
     }
   }
 }
})

test('Approach cameras retain their selected vent across family, scale and viewing mode',()=>{
 for(const o of worlds)for(const vent of sitesFor(o,at(PI,.65))){
   for(const mode of ['approach','summit','rim','flow']){
     const view=ventView(o,vent,mode)
     assert.deepEqual(view,ventView(o,vent,mode))
     const {a,b,h,look,heading}=view
     assert.ok([a,b,h,look,heading].every(Number.isFinite))
     assert.ok(h>0&&abs(b)<=PI/2&&abs(look)<PI/2)
     const eye=at(a,b)
     assert.equal(nearestVolcano(o,eye).id,vent.id)
     const surface=ventSurface(o,eye)
     if(!surface&&mode==='approach')continue
     assert.equal(surface.site.id,vent.id)
     const inverse=point(o,vent,surface.chart.x,surface.chart.y)
     near(eye.distanceTo(inverse),0)
     assert.ok(Number.isFinite(height(o,eye)))
   }
 }
})

test('Local lava lighting follows the pool and outflow, decays on cold rock and clears on departure',()=>{
 for(const o of worlds)for(const vent of sitesFor(o,at(2.61,0))){
   const v={obj:o,clearance:.003/o.r,eye:point(o,vent,0,0)}
   const uniforms=prepareVent(v)
   assert.equal(v.ambientVent.id,vent.id)
   assert.ok(uniforms.uVentChart.z>0)
   assert.ok(v.hotEdge(0,0,0)<0)
   near(v.lavaField(0,0,0),1)
   const y=-.61*vent.run
   v.eye=point(o,vent,volcanoCenterline(y,vent.style),y)
   v.event={kind:'eruption'}
   prepareVent(v)
   assert.equal(v.ambientVent,null)
   assert.ok(v.hotEdge(0,0,0)<0)
   near(v.lavaField(0,0,0),1)
   v.eye=point(o,vent,.89,.95)
   prepareVent(v)
   assert.ok(v.hotEdge(0,0,0)>100)
   assert.ok(v.lavaField(0,0,0)<.001)
   v.clearance=200/o.r
   const clear=prepareVent(v)
   assert.equal(clear.uVentChart.z,0)
   assert.equal(v.hotEdge,null)
   assert.equal(v.lavaField,null)
   assert.equal(v.ambientVent,null)
 }
})
