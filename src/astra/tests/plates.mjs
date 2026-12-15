// The plates elevation: relief placed by plate boundaries.
import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3 as V} from 'three'
globalThis.__ASTRA_ELEVATE__='plates'
const {setElevations,terrainVersion}=await import('../elevate.js')
const {terrainHeight,terrainGLSL,plateUniforms}=await import('../terrain.js')
const {plateSet,plateAt,plateBelt,plateGLSL,PLATE_MAX}=await import('../plates.js')
const {geologyAt,plateLines}=await import('../geology.js')
const {mountainRange,rangeGLSL}=await import('../ranges.js')
const {lookup}=await import('../expedition.js')
const world=a=>lookup('u1:mw:'+a)
const worlds=['0:2','13:2','0:0','0:6','0:2:0'].map(world)
const ground=(o,n)=>terrainHeight(n,o.k,o.seed,o.r,false,o.eq||o.temp||0,0,true)
const rad=Math.PI/180
const at=(lon,lat)=>new V(Math.cos(lat*rad)*Math.cos(lon*rad),Math.sin(lat*rad),Math.cos(lat*rad)*Math.sin(lon*rad))
function random(seed){let s=seed>>>0;return()=>((s=Math.imul(s^(s>>>15),0x2c1b3c6d)+0x9e3779b9>>>0)/4294967296)}
function sphere(r){const y=2*r()-1,a=6.283185307179586*r(),h=Math.sqrt(1-y*y);return new V(h*Math.cos(a),y,h*Math.sin(a))}

test('The shader carries the plate field only when the elevation is on',()=>{
 assert.ok(terrainGLSL.includes(plateGLSL))
 assert.match(terrainGLSL,/plate=trPlate\(n,H\)/)
 assert.match(rangeGLSL,/float amount,float edge,float align\)/)
 assert.match(plateGLSL,new RegExp('uPlateSite\\['+PLATE_MAX+'\\]'))
 assert.notEqual(terrainVersion(),0)
 const u=plateUniforms(worlds[0])
 assert.equal(u.uPlateSite.length,PLATE_MAX*4);assert.equal(u.uPlateSpin.length,PLATE_MAX*3)
 assert.ok(u.uPlateCount>=6&&u.uPlateCount<=PLATE_MAX)
 assert.equal(plateUniforms({...worlds[0],map:'earth'}).uPlateCount,0)
})

test('The shader and the CPU use the same belt numbers',()=>{
 // Each constant of the CPU profile must appear in the shader's twin.
 for(const n of ['.02,.38','.05,.5','.65+.55*close','.75+.25*','22.*wide,60.*wide','26.*wide','12.,x','19.,40.','.2+.8*','-.55,.45','9.*wander','/82.','.03,s2-s3'])
  assert.ok(plateGLSL.includes(n),n)
 for(const n of ['.8*belt.y*smoothstep(-.1,.5,contour(n*38.+off))+.22*belt.x','h*(.4+.6*belt.x)+land*(.17*belt.x-.17*belt.z+.06*belt.w)','max(h,.004*land)','(.26*belt.x-.34*belt.z+.05*belt.w)','contour(n*11.+off),contour(n*21.+off)'])
  assert.ok(terrainGLSL.includes(n),n)
 for(const n of ['float off=edge+2.4*bend+1.3*meander+1.1*fault-7.;','.5*smoothstep(1.5,19.,abs(off))+.42*max(0.,trN(vec3(.13*b+s,.13*c-s,.13*a))+.25)','seam+=.8*align*(.62*sin(.571*(1.+.28*meander)*off)+foot-seam);','trN(vec3(.31*u-s,.27*v+2.*s,.35*w+s))+.35*fault','trN(vec3(.83*v+s,.77*w-s,.91*u+2.*s))+.3*chip','(.1*(1.-smoothstep(0.,.17,g1))+.05*(1.-smoothstep(0.,.13,g2)))*(.35+.65*smoothstep(.05,.7,flank))','delta+=align*(.12*max(0.,1.-.75*flank)-gorge);'])
  assert.ok(rangeGLSL.includes(n),n)
 assert.ok(terrainGLSL.includes('vec4 plate=trPlate(n,H),belt=trPlateBelt(plate,contour(n*11.+off),contour(n*21.+off),2.4);\n      shelf+=.8*belt.y*smoothstep(-.1,.5,contour(n*38.+off))+.22*belt.x;'))
 assert.ok(terrainGLSL.includes('frost+=trSnowShift(n,plate,belt.x,arid,detail)+(.06+.12*polar*polar-.13*trN(6.1*n+off))*smoothstep(.12,.35,z);'))
})

test('Every world has the same plates on every call and a field in range',()=>{
 for(const o of worlds){
  const set=plateSet(o.seed,o.r,o.k)
  assert.equal(set,plateSet(o.seed,o.r,o.k))
  const r=random(7)
  for(let i=0;i<400;i++){
   const n=sphere(r),p=plateAt(n.x,n.y,n.z,set)
   assert.ok(p.d>=0&&p.d<Math.PI&&p.fade>=0&&p.fade<=1&&Math.abs(p.conv)<4.1&&p.a!==p.b)
   const H=Math.min(.024,(o.k===1?8.5:o.k===2?10:6)/o.r)
   const b=plateBelt(p,p.d/H,0,0,2.4)
   for(const v of [b.lift,b.arc,b.rift,b.shoulder])assert.ok(v>=0&&v<=1)
  }
 }
})

test('The field is the same from both sides of a boundary',()=>{
 for(const o of worlds){
  const set=plateSet(o.seed,o.r,o.k),lines=plateLines(o,256)
  assert.ok(lines.length>40)
  let crossed=0,tried=0
  for(let i=0;i<lines.length;i+=Math.ceil(lines.length/120)){
   const n=at(lines[i][0],lines[i][1])
   const g=geologyAt(o,n)
   assert.ok(g.distance<1e-5*o.r+.02,'a drawn boundary lies on the ground\'s boundary: '+g.distance)
   const p=plateAt(n.x,n.y,n.z,set),ux=p.a,ub=p.b
   // Step 40 m to each side along the direction between the two sites.
   const a=new V(set.site[ux*4],set.site[ux*4+1],set.site[ux*4+2]),b=new V(set.site[ub*4],set.site[ub*4+1],set.site[ub*4+2])
   const across=a.sub(b).normalize(),step=40/(o.r*1000)
   const one=plateAt(...n.clone().addScaledVector(across,step).normalize().toArray(),set)
   const A={conv:one.conv,fade:one.fade,a:one.a,pair:[one.a,one.b].sort()+''}
   const two=plateAt(...n.clone().addScaledVector(across,-step).normalize().toArray(),set)
   if(A.pair!==[two.a,two.b].sort()+'')continue
   assert.ok(Math.abs(A.conv-two.conv)<1e-3&&Math.abs(A.fade-two.fade)<1e-2)
   // Beside a triple junction the leading pair at the point may be a
   // different pair from the one whose line was drawn.
   tried++;if(A.a!==two.a)crossed++
  }
  assert.ok(tried>60&&crossed>.85*tried,crossed+' of '+tried)
 }
})

test('The ground has no step at a boundary or a triple junction',()=>{
 for(const o of worlds){
  const set=plateSet(o.seed,o.r,o.k),r=random(o.k+11),R=o.r*1000
  let near=0,worst=0
  for(let i=0;i<60000&&near<500;i++){
   const n=sphere(r),p=plateAt(n.x,n.y,n.z,set)
   // Points within 8 km of a boundary, or where the second cell is about to change.
   if(p.d*o.r>8&&p.fade>.08)continue
   near++
   const t=sphere(r).cross(n).normalize()
   const d=Math.abs(ground(o,n.clone().addScaledVector(t,15/R).normalize())-ground(o,n.clone().addScaledVector(t,-15/R).normalize()))*R
   worst=Math.max(worst,d)
  }
  assert.ok(near>=300)
  // 30 m apart on the steepest ground is tens of metres; a seam in the
  // field would be hundreds.
  assert.ok(worst<45,o.id+': '+worst.toFixed(1)+' m over 30 m')
 }
})

test('High ground stands on closing boundaries, where it did not before',()=>{
 const share=o=>{
  const set=plateSet(o.seed,o.r,o.k),r=random(5)
  let high=0,onBelt=0,area=0,belt=0
  for(let i=0;i<60000;i++){
   const n=sphere(r),h=ground(o,n)*o.r
   const p=plateAt(n.x,n.y,n.z,set),close=p.conv>.1&&p.d*o.r<500
   area++;if(close)belt++
   if(h>1.5){high++;if(close)onBelt++}
  }
  return {share:onBelt/high,chance:belt/area,high:high/area}
 }
 for(const o of worlds.filter(o=>o.k===1)){
  const now=share(o)
  setElevations([])
  const before=share(o)
  setElevations(['plates'])
  console.log(o.id,'share of ground above 1.5 km within 500 km of a closing boundary:',before.share.toFixed(2),'->',now.share.toFixed(2),'(belt is',now.chance.toFixed(2),'of the surface)')
  assert.ok(Math.abs(before.share-before.chance)<.2,'baseline mountains ignore the plates')
  assert.ok(now.share>3*now.chance&&now.share>before.share+.25)
 }
})

test('Ridges run along the belt',()=>{
 // With full alignment the divide is a function of distance from the
 // boundary alone when the fault noise is still.
 const flat=()=>0,smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
 const a=mountainRange(10,3,-7,.0013,.3,2.5,.9,flat,smooth,12,1),b=mountainRange(-40,22,5,.0013,.3,2.5,.9,flat,smooth,12,1)
 assert.equal(a,b)
 assert.notEqual(a,mountainRange(10,3,-7,.0013,.3,2.5,.9,flat,smooth,14.75,1))
 assert.equal(mountainRange(10,3,-7,.0013,.3,2.5,.9,flat,smooth,12,0),mountainRange(10,3,-7,.0013,.3,2.5,.9,flat,smooth))
})

test('The range is no waffle: the same ridges do not run its whole length',()=>{
 // Pairs of transects cross a closing boundary's belt 2 to 34 relief units
 // in, 60 km apart along the boundary. Each is band-passed to the scale of
 // ridges (its 1.25-unit running mean less its 6.25-unit one) and the two
 // are correlated. A belt of the same
 // parallel ridges along its whole length correlates near 1; a crest that
 // wanders, with sub-ranges that branch and die out, much less.
 const transect=(o,set,n,t,H)=>{
  const h=[]
  for(let k=0;k<128;k++){
   const x=2+k*.25,q=n.clone().multiplyScalar(Math.cos(x*H)).addScaledVector(t,Math.sin(x*H))
   h.push(ground(o,q)*o.r*1000)
  }
  if(Math.min(...h)<=0||h.reduce((a,v)=>a+v,0)/h.length<1500)return null
  const d=[]
  for(let k=12;k<116;k++){let m=0,f=0;for(let j=-12;j<=12;j++)m+=h[k+j];for(let j=-2;j<=2;j++)f+=h[k+j];d.push(f/5-m/25)}
  return d
 }
 const along=o=>{
  const set=plateSet(o.seed,o.r,o.k),r=random(9),H=Math.min(.024,8.5/o.r)
  let sum=0,pairs=0
  for(let i=0;i<400000&&pairs<80;i++){
   const n=sphere(r),p=plateAt(n.x,n.y,n.z,set)
   if(p.conv<.3||p.fade<.8||p.d/H>.3)continue
   const a=new V(set.site[p.a*4],set.site[p.a*4+1],set.site[p.a*4+2]),b=new V(set.site[p.b*4],set.site[p.b*4+1],set.site[p.b*4+2])
   const u=a.sub(b).normalize(),t=u.clone().addScaledVector(n,-n.dot(u)).normalize()
   const m=n.clone().addScaledVector(new V().crossVectors(n,t),60/o.r).normalize()
   const q=plateAt(m.x,m.y,m.z,set)
   if(q.a!==p.a||q.b!==p.b||q.fade<.8)continue
   const t2=u.clone().addScaledVector(m,-m.dot(u)).normalize()
   const m0=m.clone().multiplyScalar(Math.cos(q.d)).addScaledVector(t2,-Math.sin(q.d)).normalize()
   const A=transect(o,set,n,t,H),B=transect(o,set,m0,t2,H)
   if(!A||!B)continue
   let ab=0,aa=0,bb=0
   for(let k=0;k<A.length;k++){ab+=A[k]*B[k];aa+=A[k]*A[k];bb+=B[k]*B[k]}
   sum+=ab/Math.sqrt(aa*bb);pairs++
  }
  return sum/pairs
 }
 for(const o of worlds.filter(o=>o.k===1)){
  const now=along(o)
  console.log(o.id,'correlation of the belt\'s ridges 60 km apart along it:',now.toFixed(3))
  assert.ok(now<.15)
 }
})
