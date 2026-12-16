// The from-scratch candidate the owner asked to compare (2026-12-16): the usual noise-library recipe (value noise
// written here, FBm, Musgrave's ridged multifractal, a domain warp) for an ice and a rock world in the tangent plane.
// node docs/superpowers/evidence/astra-ice-rock/from-scratch.mjs <out-dir>: the same numbers and hillshades as measure.mjs.
import {createRequire} from 'node:module'
const sharp=createRequire(import.meta.url)('sharp')
const out=process.argv[2]
const hash=(x,y,s)=>{let h=Math.imul(x,73856093)^Math.imul(y,19349663)^s;h^=h>>>16;h=Math.imul(h,0x7feb352d);h^=h>>>15;h=Math.imul(h,0x846ca68b);h^=h>>>16;return (h>>>0)/4294967295*2-1}
const vn=(x,y,s)=>{const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,u=fx*fx*fx*(fx*(fx*6-15)+10),v=fy*fy*fy*(fy*(fy*6-15)+10)
 const a=hash(ix,iy,s),b=hash(ix+1,iy,s),c=hash(ix,iy+1,s),d=hash(ix+1,iy+1,s);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v}
const rot=(x,y)=>[.8*x-.6*y,.6*x+.8*y]
const fbm=(x,y,f,o,g,s)=>{let t=0,a=1,n=0;for(let i=0;i<o;i++){t+=a*vn(x*f,y*f,s+i);n+=a;[x,y]=rot(x,y);f*=2;a*=g}return t/n}
const ridged=(x,y,f,o,s)=>{let t=0,w=1,a=1,n=0;for(let i=0;i<o;i++){let r=1-Math.abs(vn(x*f,y*f,s+i));r*=r;t+=a*r*w;n+=a;w=Math.min(1,r*2);[x,y]=rot(x,y);f*=2;a*=.5}return t/n}
const warp=(x,y)=>[x+900*fbm(x,y,1/8000,4,.5,91),y+900*fbm(x,y,1/8000,4,.5,97)]
const rock=(x,y)=>{const [u,v]=warp(x,y);return 220*fbm(u,v,1/6144,14,.55,11)+520*ridged(u,v,1/12288,10,23)}
const ice=(x,y)=>{const [u,v]=warp(x,y);return 120*fbm(u,v,1/9000,6,.5,31)+50*ridged(u,v,1/2000,5,37)+.4*fbm(x,y,1/64,8,.5,41)}
const report={}
for(const [name,fn] of [['ice',ice],['rock',rock]]){
 let s=4242;const r=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}
 const scales=[1,4,16,64,256,1024,4096,16384,65536],sums=scales.map(()=>0),slopes=[]
 for(let i=0;i<400;i++){const x=1e6*r(),y=1e6*r(),a=6.283*r(),h0=fn(x,y);scales.forEach((L,j)=>{const d=fn(x+L*Math.cos(a),y+L*Math.sin(a))-h0;sums[j]+=d*d});slopes.push(Math.atan(Math.hypot(fn(x+10,y)-h0,fn(x,y+10)-h0)/10)*57.3)}
 slopes.sort((a,b)=>a-b)
 report[name]={dh:scales.map((L,j)=>+Math.sqrt(sums[j]/400).toPrecision(3)),slope:[.5,.9,.99].map(q=>+slopes[Math.floor(q*399)].toFixed(1))}
 const sun=[Math.cos(.35)*Math.cos(.21),Math.sin(.35)*Math.cos(.21),Math.sin(.21)]
 for(const span of [64,512,8192]){const px=512,step=span/px,H=new Float64Array((px+1)**2)
  for(let y=0;y<=px;y++)for(let x=0;x<=px;x++)H[y*(px+1)+x]=fn(5e5+(x-256)*step,5e5+(256-y)*step)
  const img=Buffer.alloc(px*px)
  for(let y=0;y<px;y++)for(let x=0;x<px;x++){const hx=(H[y*(px+1)+x+1]-H[y*(px+1)+x])/step,hy=(H[y*(px+1)+x]-H[(y+1)*(px+1)+x])/step,l=Math.max(0,(-hx*sun[0]-hy*sun[1]+sun[2])/Math.hypot(hx,hy,1));img[y*px+x]=Math.min(255,Math.round(255*Math.pow(.05+.95*l,1/2.2)))}
  await sharp(img,{raw:{width:px,height:px,channels:1}}).png().toFile(`${out}/${name}-${span}m-scratch.png`)}
}
console.log(JSON.stringify(report))
