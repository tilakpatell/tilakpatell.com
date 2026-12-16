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
let disposed=0
const fake={DataTexture:function(d,w,h){this.image={data:d,width:w,height:h};this.dispose=()=>{disposed++}},RGBAFormat:0,FloatType:0,NearestFilter:0}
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

test('A river table belongs to the ground it was built on',()=>{
 // Plates move the ground, so a table built without them is not the table
 // of the ground with them; relief does not move the ground a network
 // stands on (it is built without relief), so it shares the table.
 const without=drainageSampler(fake,pelara).image.data
 setElevations(['drainage','relief'])
 assert.equal(drainageSampler(fake,pelara).image.data,without,'relief alone keeps the table')
 setElevations(['drainage','plates'])
 const withPlates=drainageSampler(fake,pelara).image.data
 assert.notEqual(withPlates,without,'plates ask for a table of their own')
 let moved=0
 for(let k=0;k<N;k+=5)if(withPlates[k*4+3]!==without[k*4+3])moved++
 assert.ok(moved>1000,'the filled heights differ: '+moved)
 // The table read is the table of the ground the height function stands on:
 // a filled height is never under its node's ground (a float's rounding of
 // the node's place moves it a metre at most), and the table of the other
 // ground is, in many places.
 setElevations(['plates'])
 const P=[0,0,0]
 let checked=0,under=0,stale=0
 for(let k=0;k<N&&checked<400;k+=1543){
  if(!D.receiverOf(withPlates[k*4+1]))continue
  D.nodeDirection(k,withPlates,P)
  const built=terrainHeight({x:P[0],y:P[1],z:P[2]},1,pelara.seed,pelara.r,false,0,0,true)*R
  if(withPlates[k*4+3]<built-2)under++
  if(without[k*4+3]<built-2)stale++
  checked++
 }
 console.log('nodes checked',checked,'; under their ground',under,'; in the other ground\'s table',stale)
 assert.ok(checked>100)
 assert.equal(under,0)
 assert.ok(stale>=5,'the old key would have served a table of another ground: '+stale)
 setElevations(['drainage'])
 assert.equal(drainageSampler(fake,pelara).image.data,without,'and the first table is still held')
})

test('A channel covers the part of a pixel that lies between its banks',()=>{
 const c=D.channelCover
 // A 10 m stream down the middle of a 40 m pixel is a quarter of it.
 assert.equal(c(0,10,40),.25)
 assert.equal(c(15,10,40),.25,'anywhere wholly inside the pixel')
 assert.equal(c(0,400,40),1,'a pixel inside a wide river is all water')
 assert.equal(c(300,10,40),0,'and one clear of it has none')
 assert.equal(c(20,10,40),.125,'half the stream when its centre line is on the pixel edge')
 assert.equal(c(-7,10,40),c(7,10,40))
 // Sharp when the pixel is far smaller than the channel.
 assert.ok(Math.abs(c(4.9,10,.01)-1)<1e-9);assert.equal(c(5.1,10,.01),0)
 // Never out of range, never rising away from the centre line, and the
 // water in a row of pixels across the river adds to its width whatever
 // the pixel: nothing is lost to the grid and nothing invented.
 for(const [width,pixel] of [[10,40],[3,170],[75,9],[1200,300],[18,18]]){
  let last=1,sum=0
  for(let i=0;i<=4000;i++){
   const d=i*(width+pixel)/4000,v=c(d,width,pixel)
   assert.ok(v>=0&&v<=1&&v<=last+1e-12,width+' '+pixel+' '+d);last=v
  }
  for(let phase=0;phase<1;phase+=.13){
   sum=0
   for(let i=-40;i<=40;i++)sum+=c((i+phase)*pixel,width,pixel)*pixel
   assert.ok(Math.abs(sum-width)<1e-6*Math.max(1,width),'row sum '+sum+' for '+width)
  }
 }
 assert.ok(D.drainageGLSL.includes('float trChannelCover(float distance,float width,float footprint)'))
})

test('The cut says how far the nearest river\'s centre line is and how wide it runs',()=>{
 const P=[0,0,0],B=[0,0,0]
 let seen=0
 for(let k=0;k<N&&seen<30;k+=211){
  const m=receiver(k)
  if(m<0||upstream(k)<32)continue
  D.nodeDirection(k,data,P);D.nodeDirection(m,data,B)
  // Halfway down the reach and a hundred metres off its channel (the chord
  // moved by the bend, as the valleys' test places it).
  const E=[B[0]-P[0],B[1]-P[1],B[2]-P[2]],L=Math.hypot(...E)*R
  let side=[P[1]*E[2]-P[2]*E[1],P[2]*E[0]-P[0]*E[2],P[0]*E[1]-P[1]*E[0]];const sl=Math.hypot(...side);side=side.map(v=>v/sl)
  const ph=data[k*4]*997,pv=data[k*4+2]*991,bend=L*.25*(.5*(2*(ph-Math.floor(ph))-1)+.25*Math.sin(2*Math.PI*(1+pv-Math.floor(pv))))
  const u=[0,1,2].map(i=>P[i]+E[i]*.5+side[i]*(bend+100)/R),l=Math.hypot(...u)
  const cut=D.drainageCut(data,u[0]/l,u[1]/l,u[2]/l,500,R,0,.3)
  assert.ok(cut.width>0,'a reach is in reach')
  // The reach named is the one whose bank is nearest in its own floodplains:
  // this one, 100 m from its line, or one nearer still.
  const own=1.2*Math.sqrt(upstream(k)*(Math.PI*.5*R/1000/D.DRAIN_FACE)**2)
  assert.ok(cut.distance>=0&&cut.bank<=1.68*(100.5-.5*own)/(6*own+150),cut.bank+' '+own)
  // The bank is the same fact in the floodplain's units.
  const plain=6*cut.width+150
  assert.ok(Math.abs(cut.bank-1.68*(cut.distance-.5*cut.width)/plain)<1e-9)
  seen++
 }
 assert.ok(seen>10)
})

test('Two tables are held, and the third lets the oldest go',async()=>{
 const {DRAIN_HELD}=await import('../terrain.js')
 assert.equal(DRAIN_HELD,2)
 // The tests above left Pelara's two grounds held, without and with plates.
 const T=fake,before=disposed
 const first=drainageSampler(T,pelara)
 assert.equal(first.image.data,data,'the table built at the top of this file is still the one read')
 assert.equal(first.image.data.length,D.DRAIN_W*D.DRAIN_H*4)
 assert.equal(first.image.data.byteLength,24*1024*1024,'24 MiB a table')
 const other=drainageSampler(T,{...pelara,seed:pelara.seed+1})
 assert.notEqual(other.image.data,data)
 assert.equal(disposed,before+1,'the texture let go is disposed')
 // Pelara's own table was the oldest of the two held; a new world took its place.
 const again=drainageSampler(T,pelara)
 assert.notEqual(again.image.data,data,'built again, not kept')
 assert.deepEqual(Array.from(again.image.data.subarray(0,64)),Array.from(data.subarray(0,64)),'and the same network')
})
