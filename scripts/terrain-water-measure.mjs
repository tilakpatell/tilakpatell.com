// How water-shaped a generated world's ground is: hollows water would stand
// in and the slope–area law, on square grids of terrainHeight at three cell
// sizes. Each grid is filled from its edge and its sea first (a priority
// flood), as a hydrologist conditions a DEM; a hollow is land the fill raises
// by more than 2% of a cell, and the flow that θ is fitted on runs on the
// filled surface. θ is fitted where at least AMIN m2 drain (default 0.01
// km2), the channel regime. A grid resolves a level of streams.js at an
// eighth of its spacing: CELLS=5,40,320 for the levels of an Earth-sized
// world.
//
// DEM=<a Copernicus DEM tile, its GeoTIFF> measures real ground the same way,
// to calibrate against: grids resampled from the tile (1 arc-second, about
// 30 m), at sites spread over it. Its latitude is read from the file's name
// (…_N37_00_W082_00_DEM.tif); DEM tiles are public on the Copernicus bucket.
//   ASTRA_ELEVATE=relief,drainage node scripts/terrain-water-measure.mjs [world] [n]
// Real wet land (SRTM, 3DEP): almost no closed pits once lakes are counted,
// and slope falling with drained area as S = k A^-θ, θ 0.35 to 0.6.
globalThis.__ASTRA_ELEVATE__=process.env.ASTRA_ELEVATE||''
const {terrainHeight}=await import('../src/astra/terrain.js')
const {lookup}=await import('../src/astra/expedition.js')
const id=process.argv[2]||'u1:mw:0:2',N=+(process.argv[3]||128),AMIN=+(process.env.AMIN||1e4)
const w=lookup(id),R=w.r*1000
// STREAMS=1: the ground with streams.js's levels cut into it, as a candidate.
const raw=d=>terrainHeight({x:d[0],y:d[1],z:d[2]},1,w.seed,w.r,false,w.eq,0,true)*R
let height=raw
if(process.env.STREAMS){
 const {createStreams}=await import('../src/astra/streams.js')
 const st=createStreams((x,y,z)=>raw([x,y,z]),w.seed,R)
 height=d=>{const g=raw(d);return g>0?g-st.cut(d[0],d[1],d[2],g).depth:g}
}
const norm=v=>{const l=Math.hypot(...v);return v.map(c=>c/l)}
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
// Sites: land points well above the sea, picked from a seeded walk.
function sites(count){
 const out=[];let s=7
 const rnd=()=>(s=(s*16807)%2147483647)/2147483647
 while(out.length<count){
  const d=norm([rnd()*2-1,rnd()*2-1,rnd()*2-1])
  const h=terrainHeight({x:d[0],y:d[1],z:d[2]},1,w.seed,w.r,false,w.eq,0,true)*R
  if(h>150)out.push(d)
 }
 return out
}
function grid(c,cell){
 const e=norm(cross(c,Math.abs(c[1])<.9?[0,1,0]:[1,0,0])),f=cross(c,e),H=new Float64Array(N*N)
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){
  const a=(i-N/2)*cell/R,b=(j-N/2)*cell/R
  const d=norm([c[0]+e[0]*a+f[0]*b,c[1]+e[1]*a+f[1]*b,c[2]+e[2]*a+f[2]*b])
  H[j*N+i]=height(d)
 }
 return H
}
const ST=[[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]]
// Priority flood (Barnes, Lehman and Mulla 2014) from the grid's edge and
// its sea: each cell's spill height plus a millimetre a step, so every land
// cell has a lower neighbour on the filled surface.
function fill(H){
 const F=Float64Array.from(H),done=new Uint8Array(N*N),heap=[]
 const push=k=>{heap.push(k);let i=heap.length-1;while(i>0){const p=(i-1)>>1;if(F[heap[p]]<=F[heap[i]])break;[heap[p],heap[i]]=[heap[i],heap[p]];i=p}}
 const pop=()=>{const t=heap[0],l=heap.pop();if(heap.length){heap[0]=l;let i=0;for(;;){const a=2*i+1,b=a+1;let m=i;if(a<heap.length&&F[heap[a]]<F[heap[m]])m=a;if(b<heap.length&&F[heap[b]]<F[heap[m]])m=b;if(m===i)break;[heap[m],heap[i]]=[heap[i],heap[m]];i=m}}return t}
 for(let k=0;k<N*N;k++){const i=k%N,j=(k/N)|0;if(i===0||j===0||i===N-1||j===N-1||H[k]<=.5){done[k]=1;push(k)}}
 while(heap.length){const k=pop(),i=k%N,j=(k/N)|0
  for(const [a,b] of ST){const ii=i+a,jj=j+b;if(ii<0||jj<0||ii>=N||jj>=N)continue;const m=jj*N+ii;if(done[m])continue;done[m]=1;F[m]=Math.max(H[m],F[k]+.001);push(m)}}
 return F
}
function analyse(H,cell){
 const F=fill(H)
 let land=0,hollow=0
 const rec=new Int32Array(N*N).fill(-1),slope=new Float64Array(N*N)
 for(let j=1;j<N-1;j++)for(let i=1;i<N-1;i++){
  const k=j*N+i;if(H[k]<=0.5)continue
  land++;if(F[k]-H[k]>.02*cell)hollow++
  let best=0,to=-1
  for(const [a,b] of ST){const m=(j+b)*N+i+a,s=(F[k]-F[m])/(cell*Math.hypot(a,b));if(s>best){best=s;to=m}}
  rec[k]=to;slope[k]=Math.max(0,(H[k]-(to>=0?H[to]:H[k]))/(cell*(to>=0?Math.hypot((to%N)-i,((to/N)|0)-j):1)))
 }
 // Accumulation down the receivers (cells, interior only).
 const acc=new Float64Array(N*N).fill(1),order=[...F.keys()].sort((a,b)=>F[b]-F[a])
 for(const k of order)if(rec[k]>=0)acc[rec[k]]+=acc[k]
 // Slope–area: log-binned medians of slope against area, fit θ.
 const bins=new Map()
 for(let k=0;k<N*N;k++)if(rec[k]>=0&&slope[k]>0){const b=Math.floor(Math.log2(acc[k]));if(!bins.has(b))bins.set(b,[]);bins.get(b).push(slope[k])}
 // Only the channel regime: S ∝ A^-θ holds above about 0.01 km2 drained;
 // below it, on hillslopes, slope grows with area on real land too.
 const pts=[...bins].filter(([b,v])=>v.length>=20&&2**b*cell*cell>=AMIN).map(([b,v])=>{v.sort((x,y)=>x-y);return [b*Math.LN2+Math.log(cell*cell),Math.log(v[v.length>>1])]})
 let theta=NaN
 if(pts.length>=3){const mx=pts.reduce((s,p)=>s+p[0],0)/pts.length,my=pts.reduce((s,p)=>s+p[1],0)/pts.length;let sxy=0,sxx=0;for(const [x,y] of pts){sxy+=(x-mx)*(y-my);sxx+=(x-mx)**2};theta=-sxy/sxx}
 const maxAcc=Math.max(...acc)
 return {land,pitShare:hollow/Math.max(1,land),theta,longest:maxAcc}
}
// A real tile: Float32, tiled, DEFLATE, predictor 1 or 3 (what Copernicus
// ships). Bilinear heights at metres east and north of the tile's south-west.
async function readDEM(path){
 const {readFileSync}=await import('node:fs'),{inflateSync}=await import('node:zlib')
 const buf=readFileSync(path),dv=new DataView(buf.buffer,buf.byteOffset,buf.byteLength),le=buf.toString('ascii',0,2)==='II'
 const u16=o=>dv.getUint16(o,le),u32=o=>dv.getUint32(o,le),tags={},ifd=u32(4)
 for(let i=0;i<u16(ifd);i++){const e=ifd+2+i*12,type=u16(e+2),count=u32(e+4),size=type===3?2:4,at=size*count<=4?e+8:u32(e+8);tags[u16(e)]=Array.from({length:count},(_,k)=>type===3?u16(at+2*k):u32(at+4*k))}
 const W=tags[256][0],Ht=tags[257][0],pred=tags[317]?.[0]||1,tw=tags[322][0],th=tags[323][0],across=Math.ceil(W/tw)
 if(tags[258][0]!==32||tags[339]?.[0]!==3)throw new Error('a Float32 tile is expected')
 const z=new Float32Array(W*Ht),v=new DataView(new ArrayBuffer(4))
 tags[324].forEach((off,t)=>{
  const raw=inflateSync(buf.subarray(off,off+tags[325][t])),tx=(t%across)*tw,ty=Math.floor(t/across)*th
  for(let r=0;r<th;r++){
   const b=raw.subarray(r*tw*4,(r+1)*tw*4)
   if(pred===3)for(let i=1;i<b.length;i++)b[i]=(b[i]+b[i-1])&255
   for(let i=0;i<tw;i++){
    for(let k=0;k<4;k++)v.setUint8(k,pred===3?b[k*tw+i]:b[4*i+(le?3-k:k)])
    if(ty+r<Ht&&tx+i<W)z[(ty+r)*W+tx+i]=v.getFloat32(0,false)
   }
  }
 })
 const lat=+(/_([NS])(\d+)_/.exec(path)?.slice(1).reduce((a,c)=>a===undefined?c:(a==='S'?-c:+c))??0)
 const dy=111320/Ht,dx=dy*Math.cos((lat+.5)*Math.PI/180)
 return {width:W*dx,height:Ht*dy,at(x,y){const i=Math.min(W-2,Math.max(0,x/dx)),j=Math.min(Ht-2,Math.max(0,Ht-1-y/dy)),i0=Math.floor(i),j0=Math.floor(j),a=i-i0,c=j-j0;const q=(u,w)=>z[w*W+u];return (q(i0,j0)*(1-a)+q(i0+1,j0)*a)*(1-c)+(q(i0,j0+1)*(1-a)+q(i0+1,j0+1)*a)*c}}
}
if(process.env.DEM){
 const dem=await readDEM(process.env.DEM),count=+(process.env.SITES||6)
 console.log(`real ground ${process.env.DEM.split('/').pop()}, ${N}² cells, ${count} sites`)
 console.log('cell | land cells | land in hollows deeper than 2% of a cell | θ in S∝A^-θ | largest catchment, cells')
 for(const cell of (process.env.CELLS||'40,320').split(',').map(Number)){
  let land=0,pit=0;const th=[]
  for(let k=0;k<count;k++){
   const span=N*cell,x0=(dem.width-span)*((k*.618+.11)%1),y0=(dem.height-span)*((k*.382+.23)%1),H=new Float64Array(N*N)
   for(let j=0;j<N;j++)for(let i=0;i<N;i++)H[j*N+i]=dem.at(x0+i*cell,y0+j*cell)
   const r=analyse(H,cell);land+=r.land;pit+=r.pitShare*r.land;if(!isNaN(r.theta))th.push(r.theta)
  }
  th.sort((a,b)=>a-b)
  console.log(`${cell} m | ${land} | ${(100*pit/Math.max(1,land)).toFixed(2)}% | ${th.length?th[th.length>>1].toFixed(2):'–'} | –`)
 }
 process.exit(0)
}
const S=sites(+(process.env.SITES||6))
const t0=performance.now()
console.log(`world ${id} (${w.name}, r ${w.r} km), switches [${globalThis.__ASTRA_ELEVATE__}]${process.env.STREAMS?' + streams':''}, ${N}² cells, ${S.length} sites`)
console.log('cell | land cells | land in hollows deeper than 2% of a cell | θ in S∝A^-θ | largest catchment, cells')
for(const cell of (process.env.CELLS||'2000,200,20').split(',').map(Number)){
 let land=0,pit=0,th=[],big=0
 for(const c of S){const r=analyse(grid(c,cell),cell);land+=r.land;pit+=r.pitShare*r.land;if(!isNaN(r.theta))th.push(r.theta);big=Math.max(big,r.longest)}
 th.sort((a,b)=>a-b)
 console.log(`${cell} m | ${land} | ${(100*pit/Math.max(1,land)).toFixed(2)}% | ${th.length?th[th.length>>1].toFixed(2):'–'} | ${big}`)
}
console.log(`(${((performance.now()-t0)/1000).toFixed(1)} s)`)
