// The streams elevation: drainage in levels below the network's, as a function of the point.
import test from 'node:test'
import assert from 'node:assert/strict'
globalThis.__ASTRA_ELEVATE__='drainage,streams'
const {setElevations,terrainVersion,TERRAIN_ELEVATIONS}=await import('../elevate.js')
const {terrainHeight}=await import('../terrain.js')
const {createStreams,LEVELS}=await import('../streams.js')
const {lookup}=await import('../expedition.js')
const pelara=lookup('u1:mw:0:2'),R=pelara.r*1000
const raw=(x,y,z)=>{setElevations(['drainage']);try{return terrainHeight({x,y,z},1,pelara.seed,pelara.r,false,pelara.eq,0,true)*R}finally{setElevations(['drainage','streams'])}}
const norm=v=>{const l=Math.hypot(...v);return v.map(c=>c/l)}
// A land site well above the sea, and a point a few metres from it along a tangent.
let seed=11;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647
const sites=[];while(sites.length<4){const d=norm([rnd()*2-1,rnd()*2-1,rnd()*2-1]);if(raw(...d)>200)sites.push(d)}
const along=(c,metres,angle=0)=>{const e=norm([c[1],-c[0],0]),f=[c[1]*e[2]-c[2]*e[1],c[2]*e[0]-c[0]*e[2],c[0]*e[1]-c[1]*e[0]];const a=metres*Math.cos(angle)/R,b=metres*Math.sin(angle)/R;return norm([c[0]+e[0]*a+f[0]*b,c[1]+e[1]*a+f[1]*b,c[2]+e[2]*a+f[2]*b])}

test('The switch moves the ground and the ground names it',()=>{
 assert.ok(TERRAIN_ELEVATIONS.includes('streams'))
 assert.notEqual(terrainVersion(),0)
 assert.equal(LEVELS.length,3)
 for(let k=1;k<LEVELS.length;k++)assert.equal(LEVELS[k]/LEVELS[k-1],8)
})

test('Off, the ground is the ground; on, it is only ever cut a little or filled a little; without drainage it does nothing',()=>{
 for(const c of sites)for(let i=0;i<40;i++){
  const d=along(c,i*37.3,i)
  const off=raw(...d)
  const on=terrainHeight({x:d[0],y:d[1],z:d[2]},1,pelara.seed,pelara.r,false,pelara.eq,0,true)*R
  assert.ok(on<=off+20&&on>=off-400,`${off} → ${on}`)
 }
 setElevations(['streams'])
 try{
  const d=along(sites[0],50)
  assert.equal(terrainHeight({x:d[0],y:d[1],z:d[2]},1,pelara.seed,pelara.r,false,pelara.eq,0,true),(setElevations([]),terrainHeight({x:d[0],y:d[1],z:d[2]},1,pelara.seed,pelara.r,false,pelara.eq,0,true)))
 }finally{setElevations(['drainage','streams'])}
})

test('Every stream runs to the sea, a lake or a lower hollow: no stream comes back to where it began',()=>{
 const st=createStreams(raw,pelara.seed,R)
 for(let k=0;k<LEVELS.length;k++)for(const c of sites){
  let n=st.node(k,faceOf(c),...cellIJ(LEVELS[k],c))
  const seen=new Set();let steps=0,minima=[]
  while(n&&steps<400){
   assert.ok(!seen.has(n.key),'a cycle at level '+k)
   seen.add(n.key)
   const r=st.receiver(n)
   if(r&&r.ground>=n.ground){minima.push(n.ground)}
   n=r;steps++
  }
  // Each hollow a stream breaches is lower than the one before it.
  for(let i=1;i<minima.length;i++)assert.ok(minima[i]<minima[i-1])
 }
})

test('Water never rises downstream, to where a stream ends (the sea, a hollow, a coarser river)',()=>{
 const st=createStreams(raw,pelara.seed,R)
 for(let k=0;k<LEVELS.length;k++)for(const c of sites){
  let n=st.node(k,faceOf(c),...cellIJ(LEVELS[k],c)),steps=0
  while(n&&steps<120){const r=st.receiver(n);if(!r||st.ends(n))break;assert.ok(st.water(r)<=st.water(n)+1e-9,`level ${k}: ${st.water(n)} → ${st.water(r)}`);n=r;steps++}
 }
})

test('The answer at a point does not depend on what was asked before it',()=>{
 const a=createStreams(raw,pelara.seed,R),b=createStreams(raw,pelara.seed,R)
 const pts=[];for(const c of sites)for(let i=0;i<25;i++)pts.push(along(c,i*61.7,2.1*i))
 const first=pts.map(d=>a.cut(...d,raw(...d)).depth)
 const second=[...pts].reverse().map(d=>b.cut(...d,raw(...d)).depth).reverse()
 for(let i=0;i<pts.length;i++)assert.ok(Math.abs(first[i]-second[i])<1e-9,`${first[i]} against ${second[i]}`)
})

test('The world\'s height at a point does not depend on what was asked before it, with plates and relief on too',()=>{
 // (terrainHeight asks the ground for the nodes a cut needs, so a first ask at a place builds nodes and a
 // second finds them: the bank each outer ask reads must be its own, not the last node's; 2026-12-16 the
 // dot-matrix patch's ground read 42 m apart at one point, asked twice, with every switch on)
 setElevations(['plates','relief','drainage','streams'])
 try{
  const at=d=>terrainHeight({x:d[0],y:d[1],z:d[2]},1,pelara.seed,pelara.r,false,pelara.eq)*R
  // places no other test asks: the patch's own and fresh land round the sites
  const fresh=[norm([0.199,0.98,-0.00038]),...sites.map(c=>along(c,9000,1.3))]
  for(const c of fresh){
   const pts=[...Array(12)].map((_,i)=>along(c,i*53.9,1.7*i))
   const first=pts.map(at),again=pts.map(at)
   for(let i=0;i<pts.length;i++)assert.ok(Math.abs(first[i]-again[i])<1e-9,`${first[i]} then ${again[i]}`)
  }
 }finally{setElevations(['drainage','streams'])}
})

test('The ground stays whole: no step between points half a metre apart',()=>{
 const st=createStreams(raw,pelara.seed,R)
 let worst=0
 const steps=[]
 for(const c of sites)for(let i=0;i<400;i++){
  const p=along(c,i*.5,.7),q=along(c,(i+1)*.5,.7)
  const hp=raw(...p),hq=raw(...q)
  const dp=hp-st.cut(...p,hp).depth,dq=hq-st.cut(...q,hq).depth
  const step=Math.abs((dq-dp)-(hq-hp))
  steps.push(step);worst=Math.max(worst,step)
 }
 steps.sort((a,b)=>a-b)
 const p99=steps[Math.floor(.99*steps.length)]
 console.log('change of the cut over half a metre: p99',p99.toFixed(3),'m, worst',worst.toFixed(3),'m')
 // Walls stand at 45 degrees at most and a bed falls at 0.5 at most, so a
 // seam would show as a step well over a metre (how steep the walls are is
 // the design's to say, and is logged).
 assert.ok(worst<1,worst)
})

function faceOf([x,y,z]){const ax=Math.abs(x),ay=Math.abs(y),az=Math.abs(z);return ax>=ay&&ax>=az?(x>0?0:1):ay>=az?(y>0?2:3):(z>0?4:5)}
function cellIJ(F,[x,y,z]){
 const FACES=[[[1,0,0],[0,0,-1],[0,1,0]],[[-1,0,0],[0,0,1],[0,1,0]],[[0,1,0],[1,0,0],[0,0,-1]],[[0,-1,0],[1,0,0],[0,0,1]],[[0,0,1],[1,0,0],[0,1,0]],[[0,0,-1],[-1,0,0],[0,1,0]]]
 const [n,u,v]=FACES[faceOf([x,y,z])],d=x*n[0]+y*n[1]+z*n[2],Q=Math.PI/4
 const a=Math.atan((x*u[0]+y*u[1]+z*u[2])/d)/Q,b=Math.atan((x*v[0]+y*v[1]+z*v[2])/d)/Q
 return [Math.min(F-1,Math.floor((a+1)*.5*F)),Math.min(F-1,Math.floor((b+1)*.5*F))]
}
