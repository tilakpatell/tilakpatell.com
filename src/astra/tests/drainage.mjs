// The drainage elevation: a river network per world and the valleys it cuts.
import test from 'node:test'
import assert from 'node:assert/strict'
globalThis.__ASTRA_ELEVATE__='drainage'
const {setElevations,terrainVersion,TERRAIN_ELEVATIONS}=await import('../elevate.js')
const {terrainHeight,terrainGLSL,drainageSampler}=await import('../terrain.js')
const D=await import('../drainage.js')
const {lookup}=await import('../expedition.js')
const pelara=lookup('u1:mw:0:2'),R=pelara.r*1000
const ground=n=>terrainHeight(n,1,pelara.seed,pelara.r,false,pelara.eq,0,true)*R
// The table as the renderer uploads it.
const fake={DataTexture:function(d,w,h){this.image={data:d,width:w,height:h}},RGBAFormat:0,FloatType:0,NearestFilter:0}
const data=drainageSampler(fake,pelara).image.data
const N=6*D.DRAIN_FACE*D.DRAIN_FACE
const receiver=k=>{
 const to=D.receiverOf(data[k*4+1]);if(!to)return -1
 const f=Math.floor(k%D.DRAIN_W/D.DRAIN_FACE)+(Math.floor(k/D.DRAIN_W)>=D.DRAIN_FACE?3:0)
 const c=D.stepCell(f,k%D.DRAIN_W%D.DRAIN_FACE,Math.floor(k/D.DRAIN_W)%D.DRAIN_FACE,...D.DRAIN_STEPS[to-1])
 return D.texel(c.f,c.i,c.j)
}
const upstream=k=>D.upstreamOf(data[k*4+1])

test('The shader carries the network only when the elevation is on, and the ground names it',()=>{
 for(const name of ['trDrainage(','trDrainCell(','texelFetch(uDEM'])assert.ok(terrainGLSL.includes(name),name)
 assert.ok(TERRAIN_ELEVATIONS.includes('drainage'))
 assert.notEqual(terrainVersion(),0)
 for(const n of ['3.+(10.+40.*log(drained/1000.+1.)/log(10.))*smoothstep(0.,400.,z0-level)','1.2*sqrt(drained),plain=6.*width+150.','40.+90.*log(drained)/log(10.)','.16+.27*rise','1.68*(d-.5*width)/plain','(.5*(2.*fract(a.x*997.)-1.)+.25*sin('])
  assert.ok(D.drainageGLSL.includes(n),n)
 assert.equal(drainageSampler(fake,{...pelara,map:'earth'}),null)
})

test('Cells round-trip, and a step across a face edge lands next door',()=>{
 for(let f=0;f<6;f++)for(const [i,j] of [[0,0],[5,D.DRAIN_FACE-1],[D.DRAIN_FACE-1,7],[160,161]]){
  const a=(i+.5)/D.DRAIN_FACE*2-1,b=(j+.5)/D.DRAIN_FACE*2-1,d=D.faceDirection(f,a,b),c=D.cellOf(...d)
  assert.deepEqual([c.f,c.i,c.j],[f,i,j])
  for(const s of D.DRAIN_STEPS){
   const n=D.stepCell(f,i,j,...s),e=D.faceDirection(n.f,(n.i+.5)/D.DRAIN_FACE*2-1,(n.j+.5)/D.DRAIN_FACE*2-1)
   const angle=Math.acos(Math.min(1,d[0]*e[0]+d[1]*e[1]+d[2]*e[2]))
   assert.ok(angle<2.2*Math.PI/2/D.DRAIN_FACE,angle)
  }
 }
})

test('Every river runs downhill to the sea and rivers merge',()=>{
 let land=0,merged=0,largest=0
 const inflow=new Uint16Array(N)
 for(let k=0;k<N;k++){const m=receiver(k);if(m>=0&&upstream(k)>=16)inflow[m]++}
 for(let k=0;k<N;k+=7){
  if(receiver(k)<0)continue
  land++
  let at=k,steps=0
  while(receiver(at)>=0&&steps<N){const m=receiver(at);assert.ok(data[m*4+3]<data[at*4+3],'filled height falls');at=m;steps++}
  assert.ok(steps<N)
 }
 for(let k=0;k<N;k++){if(inflow[k]>=2)merged++;largest=Math.max(largest,upstream(k))}
 console.log('land nodes checked',land,'; confluences of rivers draining 16 cells or more',merged,'; largest river drains',largest,'cells')
 assert.ok(land>5000&&merged>200&&largest>1000)
})

test('Valleys are cut along the rivers and nowhere is there a step',()=>{
 let cut=0,tried=0
 const P=[0,0,0],B=[0,0,0]
 for(let k=0;k<N&&tried<60;k+=97){
  const m=receiver(k)
  if(m<0||upstream(k)<64)continue
  D.nodeDirection(k,data,P);D.nodeDirection(m,data,B)
  // Halfway down the reach, on its channel: the chord moved by the bend.
  // Where the ground there already lies under the river's line nothing is
  // cut, so not every reach counts.
  const E=[B[0]-P[0],B[1]-P[1],B[2]-P[2]],L=Math.hypot(...E)*R
  let side=[P[1]*E[2]-P[2]*E[1],P[2]*E[0]-P[0]*E[2],P[0]*E[1]-P[1]*E[0]];const sl=Math.hypot(...side);side=side.map(v=>v/sl)
  const ph=data[k*4]*997,pv=data[k*4+2]*991,bend=L*.25*(.5*(2*(ph-Math.floor(ph))-1)+.25*Math.sin(2*Math.PI*(1+pv-Math.floor(pv))))
  const n={x:P[0]+E[0]*.5+side[0]*bend/R,y:P[1]+E[1]*.5+side[1]*bend/R,z:P[2]+E[2]*.5+side[2]*bend/R}
  const on=ground(n)
  setElevations([]);const off=ground(n);setElevations(['drainage'])
  if(off<=0)continue
  tried++;if(off-on>2)cut++
  for(let i=0;i<5;i++){
   const a={x:n.x+i*.3/R,y:n.y,z:n.z},b={x:a.x+.01/R,y:a.y,z:a.z}
   assert.ok(Math.abs(ground(a)-ground(b))<.06)
  }
 }
 console.log('reaches cut at their middle:',cut,'of',tried)
 assert.ok(tried>20&&cut>.6*tried)
})
