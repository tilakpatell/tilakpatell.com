// The ground of ice and airless rock worlds, measured: RMS height difference over a distance L
// (1 m to 65 km), slopes at 10 m, and hillshades of a 512 m and an 8 km patch under a low sun.
// node docs/superpowers/evidence/astra-ice-rock/measure.mjs [out-dir] [elevations, e.g. relief,landforms]
// Run once per set of switches; the set is read before Astra's modules load.
const [out='/tmp/astra-ice-rock',list='relief,landforms']=process.argv.slice(2)
globalThis.__ASTRA_ELEVATE__=list
const {terrainHeight}=await import('../../../../src/astra/terrain.js')
const {default:sharp}=await import('sharp')
const fs=await import('node:fs')
fs.mkdirSync(out,{recursive:true})
const worlds=[['ice',6,977.3,2400,-200],['rock',0,4242.7,1700,250]]
let seed=4242
const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const unit=()=>{const y=2*rnd()-1,a=2*Math.PI*rnd(),q=Math.sqrt(1-y*y);return [q*Math.cos(a),y,q*Math.sin(a)]}
const frame=p=>{const t=Math.abs(p[1])<.9?[0,1,0]:[1,0,0],e=norm(cross(t,p)),n=cross(p,e);return [e,n]}
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const norm=a=>{const l=Math.hypot(...a);return a.map(v=>v/l)}
const report={elevations:list,worlds:{}}
for(const [name,kind,s,r,climate] of worlds){
 const m=r*1000
 // height in metres at a point dx,dy metres east and north of p on the tangent plane
 const at=(p,e,n,dx,dy)=>terrainHeight({x:p[0]+(e[0]*dx+n[0]*dy)/m,y:p[1]+(e[1]*dx+n[1]*dy)/m,z:p[2]+(e[2]*dx+n[2]*dy)/m},kind,s,r,false,climate)*m
 const scales=[1,4,16,64,256,1024,4096,16384,65536],sums=scales.map(()=>0),slopes=[]
 const N=400
 for(let i=0;i<N;i++){
  const p=unit(),[e,n]=frame(p),h0=at(p,e,n,0,0),a=2*Math.PI*rnd(),c=Math.cos(a),si=Math.sin(a)
  scales.forEach((L,j)=>{const d=at(p,e,n,L*c,L*si)-h0;sums[j]+=d*d})
  const sx=at(p,e,n,10,0)-h0,sy=at(p,e,n,0,10)-h0
  slopes.push(Math.atan(Math.hypot(sx,sy)/10)*180/Math.PI)
 }
 slopes.sort((a,b)=>a-b)
 const q=f=>slopes[Math.floor(f*(slopes.length-1))].toFixed(1)
 report.worlds[name]={dh:Object.fromEntries(scales.map((L,j)=>[L,+Math.sqrt(sums[j]/N).toPrecision(3)])),slope10:{p50:+q(.5),p90:+q(.9),p99:+q(.99)}}
 // hillshades: a sun 12 degrees up from the east-south-east
 const sun=norm([Math.cos(.35)*Math.cos(12*Math.PI/180),Math.sin(.35)*Math.cos(12*Math.PI/180),Math.sin(12*Math.PI/180)])
 const p=norm([.31,.52,.795]),[e,n]=frame(p)
 for(const [span,px] of [[64,512],[512,512],[8192,512]]){
  const step=span/px,H=new Float64Array((px+1)*(px+1))
  for(let y=0;y<=px;y++)for(let x=0;x<=px;x++)H[y*(px+1)+x]=at(p,e,n,(x-px/2)*step,(px/2-y)*step)
  const img=Buffer.alloc(px*px)
  for(let y=0;y<px;y++)for(let x=0;x<px;x++){
   const hx=(H[y*(px+1)+x+1]-H[y*(px+1)+x])/step,hy=(H[y*(px+1)+x]-H[(y+1)*(px+1)+x])/step
   const nn=norm([-hx,-hy,1]),l=Math.max(0,nn[0]*sun[0]+nn[1]*sun[1]+nn[2]*sun[2])
   img[y*px+x]=Math.min(255,Math.round(255*Math.pow(.05+.95*l,1/2.2)))
  }
  await sharp(img,{raw:{width:px,height:px,channels:1}}).png().toFile(`${out}/${name}-${span}m-${list.replace(/,/g,'+')||'baseline'}.png`)
 }
}
console.log(JSON.stringify(report,null,1))
