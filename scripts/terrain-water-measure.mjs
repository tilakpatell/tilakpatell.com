// How water-shaped a generated world's ground is: closed pits and the
// slope–area law, on square grids of terrainHeight at three cell sizes.
//   ASTRA_ELEVATE=relief,drainage node scripts/terrain-water-measure.mjs [world] [n]
// Real wet land (SRTM, 3DEP): almost no closed pits once lakes are counted,
// and slope falling with drained area as S = k A^-θ, θ 0.35 to 0.6.
globalThis.__ASTRA_ELEVATE__=process.env.ASTRA_ELEVATE||''
const {terrainHeight}=await import('../src/astra/terrain.js')
const {lookup}=await import('../src/astra/expedition.js')
const id=process.argv[2]||'u1:mw:0:2',N=+(process.argv[3]||128)
const w=lookup(id),R=w.r*1000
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
  H[j*N+i]=terrainHeight({x:d[0],y:d[1],z:d[2]},1,w.seed,w.r,false,w.eq,0,true)*R
 }
 return H
}
const ST=[[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]]
function analyse(H,cell){
 let land=0,pits=0
 const rec=new Int32Array(N*N).fill(-1),slope=new Float64Array(N*N)
 for(let j=1;j<N-1;j++)for(let i=1;i<N-1;i++){
  const k=j*N+i;if(H[k]<=0.5)continue
  land++;let best=0,to=-1
  for(const [a,b] of ST){const m=(j+b)*N+i+a,s=(H[k]-H[m])/(cell*Math.hypot(a,b));if(s>best){best=s;to=m}}
  if(to<0)pits++;rec[k]=to;slope[k]=best
 }
 // Accumulation down the receivers (cells, interior only).
 const acc=new Float64Array(N*N).fill(1),order=[...H.keys()].sort((a,b)=>H[b]-H[a])
 for(const k of order)if(rec[k]>=0)acc[rec[k]]+=acc[k]
 // Slope–area: log-binned medians of slope against area, fit θ.
 const bins=new Map()
 for(let k=0;k<N*N;k++)if(rec[k]>=0&&slope[k]>0){const b=Math.floor(Math.log2(acc[k]));if(!bins.has(b))bins.set(b,[]);bins.get(b).push(slope[k])}
 const pts=[...bins].filter(([,v])=>v.length>=20).map(([b,v])=>{v.sort((x,y)=>x-y);return [b*Math.LN2+Math.log(cell*cell),Math.log(v[v.length>>1])]})
 let theta=NaN
 if(pts.length>=3){const mx=pts.reduce((s,p)=>s+p[0],0)/pts.length,my=pts.reduce((s,p)=>s+p[1],0)/pts.length;let sxy=0,sxx=0;for(const [x,y] of pts){sxy+=(x-mx)*(y-my);sxx+=(x-mx)**2};theta=-sxy/sxx}
 const maxAcc=Math.max(...acc)
 return {land,pitShare:pits/Math.max(1,land),theta,longest:maxAcc}
}
const S=sites(+(process.env.SITES||6))
const t0=performance.now()
console.log(`world ${id} (${w.name}, r ${w.r} km), switches [${globalThis.__ASTRA_ELEVATE__}], ${N}² cells, ${S.length} sites`)
console.log('cell | land cells | closed pits, share of land | θ in S∝A^-θ | largest catchment, cells')
for(const cell of [2000,200,20]){
 let land=0,pit=0,th=[],big=0
 for(const c of S){const r=analyse(grid(c,cell),cell);land+=r.land;pit+=r.pitShare*r.land;if(!isNaN(r.theta))th.push(r.theta);big=Math.max(big,r.longest)}
 th.sort((a,b)=>a-b)
 console.log(`${cell} m | ${land} | ${(100*pit/Math.max(1,land)).toFixed(2)}% | ${th.length?th[th.length>>1].toFixed(2):'–'} | ${big}`)
}
console.log(`(${((performance.now()-t0)/1000).toFixed(1)} s)`)
