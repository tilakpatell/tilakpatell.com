// Lava that runs on the ground it is given: the `lava` elevation.
//
// A vent's breach channel (volcano.js) carries melt to the edge of its own
// cone. From there each flow is traced on the CPU height field, the same
// terrainHeight the renderer and the ship stand on, step by step downhill:
// it follows valleys, fills hollows to their spill point and runs on, widens
// on flats and stops where it has cooled. The renderer draws a raster of
// these traced flows (lavaRaster); the site asks lavaAt where lava is and
// how hot it is. Both read the same traces, so what burns is what is drawn.
//
// Physics, written from the papers (constants are this file's own fit):
// - Channel speed: Jeffreys (1925) for a viscous sheet on a slope,
//   u = rho g sin(theta) d^2 / (3 eta), with the channel's width a fixed
//   multiple of its depth, so a known effusion rate Q fixes depth, width and
//   speed at every step: thin basalt runs, thick andesite creeps and piles.
// - Heat: a FLOWGO-style budget (Harris and Rowland 2001, J. Geophys. Res.
//   106, 2001): radiation from crust and from the open hot cracks, forced
//   convection when there is air, latent heat of crystallisation released as
//   the melt cools; the crust's share of the surface grows downstream.
// - Viscosity: an exponential temperature law for the melt (about a decade
//   per 55 K, Shaw 1972 for basalt) times Einstein-Roscoe for crystals,
//   (1 - phi/0.6)^-2.5. A flow halts as its crystal fraction nears packing.
// - Routes: steepest descent with a little inertia; DOWNFLOW (Favalli et
//   al. 2005, Geophys. Res. Lett. 32) for older flows, which take the routes
//   the ground offers once it is lifted or lowered by a few metres of
//   random relief, so the field layers like a real volcano's.
// - Ground temperature: the flow loses heat to a surface at the world's
//   own mean temperature; on a world at 1300 K it barely cools at all and
//   runs to the lowlands, which is what it would do.
import {terrainHeight} from './terrain.js'
import {volcanoesNear,volcanoPoint,volcanoCenterline} from './volcano.js'
import {LAVA_FAMILIES,CRUST} from './lavafamilies.js'
import {DataTexture,RGBAFormat,HalfFloatType,LinearFilter,ClampToEdgeWrapping,DataUtils} from 'three'
export {LAVA_FAMILIES,CRUST}

const {sin,cos,sqrt,exp,max,min,abs,hypot,floor}=Math
const SIGMA=5.670374419e-8,RHO=2450,CP=1225,LATENT=3.5e5,EMISSIVITY=.95
// Width over depth of a channel (Kilauea and Mauna Loa channels: 5 to 20).
const ASPECT=8
// Crystals grow over this many kelvin below eruption; packing at 0.6.
const FREEZE=150,PHI_MAX=.5
// Older flows beside the active one: count, and their ages in years.
const EPISODES=[{age:0},{age:14},{age:160},{age:2300}]
const CELL=30          // metres: the routing grid
// Lava tubes (Peterson et al. 1994, Bull. Volcanol. 56; Keszthelyi 1995,
// J. Geophys. Res. 100): a slow, fluid channel whose crust has closed over
// on a gentle slope roofs itself, and the roof insulates the melt, which
// then cools by about a kelvin a kilometre rather than tens. The roof is a
// metre or two of rock at ROOF_K; skylights, where it has fallen in, open
// one cell in about SKY_EVERY and radiate as open melt.
const TUBE_SLOPE=.07,TUBE_BREAK=.12,TUBE_SPEED=2.5,TUBE_VISCOUS=1e3
const ROOF=1.5,ROOF_K=1.2,SKY_EVERY=12

function hash(i,j,k){
 let x=Math.imul(i|0,374761393)^Math.imul(j|0,668265263)^Math.imul(k|0,2147483647)
 x=Math.imul(x^(x>>>13),1274126177)
 return ((x^(x>>>16))>>>0)/4294967296
}
// Smooth value noise on the sphere at a given cell in metres (DOWNFLOW's
// random relief); unit amplitude, the same on every machine.
function relief(p,R,cell,seed){
 const s=R/cell,x=p.x*s,y=p.y*s,z=p.z*s
 const i=floor(x),j=floor(y),k=floor(z),fx=x-i,fy=y-j,fz=z-k
 const u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy),w=fz*fz*(3-2*fz)
 const h=(a,b,c)=>hash(i+a+seed*7919,j+b,k+c)*2-1
 const l=(a,b)=>a+(b-a)*u
 const m=(a,b)=>a+(b-a)*v
 return m(l(h(0,0,0),h(1,0,0)),l(h(0,1,0),h(1,1,0)))*(1-w)+m(l(h(0,0,1),h(1,0,1)),l(h(0,1,1),h(1,1,1)))*w
}
const norm=p=>{const l=hypot(p.x,p.y,p.z);return {x:p.x/l,y:p.y/l,z:p.z/l}}
// East and north at p.
function basis(p){
 const e=norm(abs(p.y)>.999?{x:1,y:0,z:0}:{x:-p.z,y:0,z:p.x})
 return [e,{x:p.y*e.z-p.z*e.y,y:p.z*e.x-p.x*e.z,z:p.x*e.y-p.y*e.x}]
}

// The world's ground in metres, optionally with DOWNFLOW relief.
function ground(o){
 const R=o.r*1000,climate=o.eq||o.temp||0
 return (p,episode=0)=>{
  const h=terrainHeight(p,o.k,o.seed,o.r,!!o.map,climate)*R
  return episode?h+2.6*relief(p,R,180,episode*131+(o.seed*16|0)):h
 }
}
export function lavaEnvironment(o){
 // The surface the flow radiates to, and forced convection when there is
 // air: about 25 W/m2/K under one Earth atmosphere of wind, as square root
 // of the column for thinner and thicker air.
 return {T:max(3,o.temp||o.eq||0),h:25*sqrt(min(4,max(0,o.air||0))),g:max(.3,o.g||9.81)}
}

// Crust on a lava surface (Hon et al. 1994, Geol. Soc. Am. Bull. 106: a
// pahoehoe crust thickens as 0.0779 sqrt(t) metres, t in hours). Its top
// is where heat conducted up through the crust from melt at Tc meets what
// it radiates and loses to the air: k (Tc - Ts) / H = e s (Ts^4 - Te^4)
// + h (Ts - Te). Solved by bisection; lavashade.js's lavaCrustT is the same
// solve. One minute old: about 950 K, a dull red glow; one hour: about
// 650 K, dark (Hon's surveys: about 300 C at an hour).
export function crustThickness(seconds){return CRUST.MIN+CRUST.GROW*sqrt(max(0,seconds)/3600)}
export function crustSurfaceT(Tc,seconds,Te,h=0){
 const H=crustThickness(seconds)
 let lo=Te,hi=Tc
 for(let i=0;i<40;i++){
  const Ts=.5*(lo+hi)
  if(CRUST.K*(Tc-Ts)/H>EMISSIVITY*SIGMA*(Ts**4-Te**4)+h*(Ts-Te))lo=Ts;else hi=Ts
 }
 return .5*(lo+hi)
}
// How long the surface at a point of a channel has been crusting: the
// crust cover grows downstream as 1 - 0.65 exp(-s / 4000 m) (traceFlow), so
// cover gives the distance the surface has travelled, and the speed the
// time; the stagnant margins are older by the shear across the channel.
export function crustAge(cover,speed,across=0){
 const s=-4000*Math.log(max(1e-3,min(1,(1-min(cover,.999))/.65)))
 return (s+30)/max(.05,speed)*(1+8*max(0,min(1,(across-.5)/.5))**2)
}

// A binary heap of [height, key].
function heap(){
 const a=[]
 return {
  get size(){return a.length},
  push(z,k){a.push([z,k]);let c=a.length-1
   while(c>0){const u=(c-1)>>1;if(a[u][0]<=a[c][0])break;[a[u],a[c]]=[a[c],a[u]];c=u}},
  pop(){const top=a[0],last=a.pop()
   if(a.length){a[0]=last;let c=0
    for(;;){const l=2*c+1,r=l+1;let m=c
     if(l<a.length&&a[l][0]<a[m][0])m=l
     if(r<a.length&&a[r][0]<a[m][0])m=r
     if(m===c)break;[a[m],a[c]]=[a[c],a[m]];c=m}}
   return top}
 }
}

// One flow from a vent's breach, on episode 0 (the active flow) or an older
// episode's perturbed ground.
//
// Routing is a priority flood from the source (the fill-and-spill order a
// liquid takes): the lowest ground next to the lava is always the next to be
// covered. On a slope that is the next cell down the fall line; in a hollow
// the pool rises cell by cell in height order until it reaches the lowest
// point of its rim and spills; on a flat the lava spreads in every direction
// it can, which is a fan. The flood stops when the episode's lava has
// covered the area its volume can cover. The channel is the chain of cells
// back from the farthest-run cell to the vent; pools are cells the lava
// surface stands above.
export function traceFlow(o,vent,episode=0){
 const R=o.r*1000,h=ground(o),env=lavaEnvironment(o)
 const fam=LAVA_FAMILIES[vent.family]
 const Q=fam.Q*vent.scale*vent.scale*(episode?.6+.8*hash(vent.row,vent.col,episode):1)
 const span=fam.span*1000*vent.scale*(episode?.55+.6*hash(vent.col,vent.row,episode+9):1)
 // Leave the cone along its own breach channel.
 const y=-vent.run,x=volcanoCenterline(y,vent.style)
 const chart=(x,y)=>{const s=volcanoPoint(o,vent,x,y);return {x:cos(s.a)*cos(s.b),y:sin(s.b),z:sin(s.a)*cos(s.b)}}
 const origin=chart(x,y)
 const [e,n]=basis(origin)
 const cell=CELL
 const at=(i,j)=>norm({x:origin.x+(i*e.x+j*n.x)*cell/R,y:origin.y+(i*e.y+j*n.y)*cell/R,z:origin.z+(i*e.z+j*n.z)*cell/R})
 const K=(i,j)=>(i+32768)*65536+(j+32768)
 const I=k=>floor(k/65536)-32768,J=k=>k%65536-32768
 const height=new Map(),parent=new Map(),order=[]
 const zAt=k=>{let z=height.get(k);if(z===undefined){z=h(at(I(k),J(k)),episode);height.set(k,z)}return z}
 // The breach points the lava out of the cone: start it a few cells down
 // the breach line, and seal the cells behind, so it cannot run back up
 // into the vent's own bed.
 const ahead=chart(volcanoCenterline(y-.02,vent.style),y-.02)
 const ax=(ahead.x-origin.x)*e.x+(ahead.y-origin.y)*e.y+(ahead.z-origin.z)*e.z
 const ay=(ahead.x-origin.x)*n.x+(ahead.y-origin.y)*n.y+(ahead.z-origin.z)*n.z
 const al=hypot(ax,ay)||1,ux=ax/al,uy=ay/al
 const sealed=(i,j)=>i*ux+j*uy< -.5&&hypot(i,j)<10
 const q=heap(),start=K(0,0)
 q.push(zAt(start),start);parent.set(start,-1)
 // Cells the episode can cover: a channel the length of its run, and
 // five times as many again for the pools and fans on the way.
 const budget=floor(6*span/cell)+40
 let far=start,farDist=0
 while(q.size&&order.length<budget){
  const [z,k]=q.pop()
  order.push(k)
  const i=I(k),j=J(k),d=hypot(i,j)
  if(d>farDist){farDist=d;far=k}
  if(d*cell>span)break
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
   if(!a&&!b)continue
   const m=K(i+a,j+b)
   if(parent.has(m)||sealed(i+a,j+b))continue
   parent.set(m,k)
   // A pool's surface cannot fall below its rim: a neighbour is reached
   // at no lower than the lava that reached it.
   q.push(max(zAt(m),z-1e-3*hypot(a,b)*cell),m)
  }
 }
 // The channel: back from the farthest cell to the vent.
 const chain=[]
 for(let k=far;k!==-1;k=parent.get(k))chain.push(k)
 chain.reverse()
 // Lava surface along it never rises downstream: a pool's level is the
 // highest ground still to come (its spill point).
 const surf=new Float64Array(chain.length)
 for(let c=chain.length-1,m=-Infinity;c>=0;c--){m=max(m,zAt(chain[c]));surf[c]=m}
 // Smooth the grid's stair steps out of the line (a running mean over
 // five cells), keeping the ends.
 const raw=chain.map(k=>[I(k),J(k)])
 const line=raw.map((_,c)=>{
  let x=0,y=0,w=0
  for(let t=-2;t<=2;t++){const r=raw[min(raw.length-1,max(0,c+t))];x+=r[0];y+=r[1];w++}
  return [x/w,y/w]
 })
 const nodes=[]
 let T=fam.T0,crust=.35,s=0,tube=false,stop=order.length>=budget?'volume':'span'
 for(let c=0;c<line.length;c++){
  const [i,j]=line[c],p=at(i,j)
  const step=c?hypot(i-line[c-1][0],j-line[c-1][1])*cell:0
  s+=step
  const c2=min(line.length-1,c+4),run=max(cell,hypot(line[c2][0]-i,line[c2][1]-j)*cell)
  const sinT=max(.004,min(.9,(surf[c]-surf[c2])/run))
  const cool=max(0,fam.T0-T)
  const phi=PHI_MAX*min(1,cool/FREEZE)
  const eta=fam.eta0*exp(.042*cool)*(1-min(.97,phi/.6))**-2.5
  const d=(3*eta*Q/(RHO*env.g*sinT*ASPECT))**.25
  const w=ASPECT*d,u=Q/(w*d)
  crust=min(.97,max(.2,crust+(1-crust)*step/4000-.004*max(0,u-2)*step/cell))
  // A roof forms over a closed crust on gentle ground and holds until the
  // slope steepens or the flow speeds up enough to tear it.
  if(!tube&&crust>.9&&u<TUBE_SPEED&&sinT<TUBE_SLOPE&&fam.eta0<TUBE_VISCOUS)tube=true
  else if(tube&&(sinT>TUBE_BREAK||u>2*TUBE_SPEED))tube=false
  const skylight=tube&&hash(vent.row*977+vent.col,floor(s/cell),episode+31)<1/SKY_EVERY
  const Tc=max(env.T,780)
  const open=EMISSIVITY*SIGMA*(T**4-env.T**4)
  const radiate=tube?open/SKY_EVERY:EMISSIVITY*SIGMA*(crust*Tc**4+(1-crust)*T**4-env.T**4)
  const convect=tube?ROOF_K*max(0,T-env.T)/ROOF:env.h*max(0,crust*Tc+(1-crust)*T-env.T)
  T-=(radiate+convect)*w*step/(RHO*Q*(CP+LATENT*PHI_MAX/FREEZE))
  const ahead2=line[min(line.length-1,c+1)],behind=line[max(0,c-1)]
  const dx=ahead2[0]-behind[0],dy=ahead2[1]-behind[1],dl=hypot(dx,dy)||1
  const dir=norm({x:(dx*e.x+dy*n.x)/dl,y:(dx*e.y+dy*n.y)/dl,z:(dx*e.z+dy*n.z)/dl})
  // Ground well below the lava surface: this stretch is a pool the
  // channel passes through, drawn as the pool and not as a channel.
  const pooled=surf[c]-zAt(chain[c])>max(.5,.5*d)
  nodes.push({p,w,d,u,T,s,crust,slope:sinT,dir,surface:surf[c],pool:pooled,tube:tube&&!pooled,skylight:skylight&&!pooled})
  if(cool>FREEZE*.92){stop='cooled';break}
 }
 // Pools and fans: flooded cells whose ground lies below the lava surface
 // of the channel cell they were reached from (plus the flow's depth on a
 // flat, where lava spreads as a sheet).
 const onChain=new Map(chain.map((k,c)=>[k,c]))
 const cells=[],levels=[]
 for(const k of order){
  if(onChain.has(k)&&!nodes[onChain.get(k)]?.pool)continue
  let m=k,hops=0
  while(m!==-1&&!onChain.has(m)&&hops<4000){m=parent.get(m);hops++}
  if(m===-1||!onChain.has(m))continue
  const c=onChain.get(m),node=nodes[min(nodes.length-1,c)]
  if(!node)continue
  const level=surf[c]+(node.slope<.02?node.d:0)
  if(zAt(k)<level-.2){cells.push([I(k),J(k)]);levels.push(level)}
 }
 // Every flooded cell lies within `reach` metres of the origin: lavaAt's
 // quick reject (pools lie all along a route, not round its vent).
 const reach=cells.reduce((m,[i,j])=>max(m,hypot(i,j)),0)*cell
 const ponds=cells.length?[{origin,e,n,cell,cells,reach,level:levels.reduce((a,b)=>max(a,b),-Infinity),T:nodes.length?nodes[nodes.length-1].T:fam.T0,s}]:[]
 return {vent,episode,age:EPISODES[episode]?.age??0,nodes,ponds,stop,Q,T0:fam.T0,covered:order.length}
}

const flowCache=new Map()
export function ventFlows(o,vent){
 const key=(o.id??o.seed)+'|'+vent.id
 let f=flowCache.get(key)
 if(!f){
  f=EPISODES.map((_,i)=>traceFlow(o,vent,i))
  flowCache.set(key,f)
  if(flowCache.size>48)flowCache.delete(flowCache.keys().next().value)
 }
 return f
}
export function lavaWorld(o){return !!o&&o.k===2&&(o.eq||o.temp)>1100}
export function flowsNear(o,n,km){
 if(!lavaWorld(o))return []
 const list=[]
 for(const v of volcanoesNear(o,n,km+60))for(const f of ventFlows(o,v))list.push(f)
 return list
}

// The raster the planet program reads. A square of `size` metres around a
// fixed point c, in the tangent frame (X east, Y north). Two RGBA layers:
//  active: signed distance to the active flow's centre line (m), its half
//          width (m), core temperature (K), surface speed (m/s);
//  history: signed distance to the edge of the nearest older flow (m,
//          negative inside), its age (years), the active flow's crust
//          cover (plus 2 in a pool), and the unsigned distance to the
//          active flow's edge (m, negative inside).
// Signed distance to a centre line interpolates without loss even where a
// channel is narrower than a texel, which an edge distance would not; the
// shader takes the larger of the two less three quarters of a texel, so
// it keeps narrow channels and draws none where the signs disagree.
export const LAVA_RASTER={N:512,size:48000}
// The fine raster round a walker: 2.4 km at 4.7 m a texel, where a 20 m
// channel is four texels wide and its edges and crust fall where the trace
// puts them. Bound under FINE_BELOW metres of clearance.
export const LAVA_FINE={size:2400,below:3000}
// The fine raster in one RGBA layer: the active flow's signed distance to
// its centre line, its half width, its unsigned edge distance (B.w of the
// coarse raster) and its crust code (B.z). Temperature and speed vary over
// kilometres and are read from the coarse raster.
export function lavaFinePack(r,N){
 const out=new Float32Array(N*N*4)
 for(let i=0;i<N*N;i++){out[i*4]=r.A[i*4];out[i*4+1]=r.A[i*4+1];out[i*4+2]=r.B[i*4+3];out[i*4+3]=r.B[i*4+2]}
 return out
}
// Signed distance to the edge of a mask (positive inside), in metres, by a
// two-pass chamfer (weights 1 and the square root of 2).
function distance(mask,N,texel){
 const inf=1e9,inside=new Float32Array(N*N),outside=new Float32Array(N*N)
 for(let i=0;i<N*N;i++){const m=mask[i]>0;inside[i]=m?inf:0;outside[i]=m?0:inf}
 const D=Math.SQRT2
 for(const d of [inside,outside]){
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const i=y*N+x;let v=d[i]
   if(x>0)v=min(v,d[i-1]+1);if(y>0){v=min(v,d[i-N]+1);if(x>0)v=min(v,d[i-N-1]+D);if(x<N-1)v=min(v,d[i-N+1]+D)}
   d[i]=v}
  for(let y=N-1;y>=0;y--)for(let x=N-1;x>=0;x--){const i=y*N+x;let v=d[i]
   if(x<N-1)v=min(v,d[i+1]+1);if(y<N-1){v=min(v,d[i+N]+1);if(x<N-1)v=min(v,d[i+N+1]+D);if(x>0)v=min(v,d[i+N-1]+D)}
   d[i]=v}
 }
 const out=new Float32Array(N*N)
 for(let i=0;i<N*N;i++)out[i]=(inside[i]>0?inside[i]-.5:.5-outside[i])*texel
 return out
}
export function lavaFrame(o,eye,size=LAVA_RASTER.size){
 const R=o.r*1000,step=size/6
 // Snap the window's centre to a lattice so the raster is a function of
 // where you are, not of the path you took to get there.
 const p=norm(eye),lat=Math.asin(p.y),lon=Math.atan2(p.z,p.x)
 const k=step/R,b=Math.round(lat/k)*k,cl=max(.05,cos(b)),a=Math.round(lon*cl/k)*k/cl
 const c={x:cos(a)*cos(b),y:sin(b),z:sin(a)*cos(b)}
 const [X,Y]=basis(c)
 return {c,X,Y,R,size,N:LAVA_RASTER.N,key:size+':'+a.toFixed(9)+','+b.toFixed(9)}
}
const toFrame=(F,p)=>[(p.x*F.X.x+p.y*F.X.y+p.z*F.X.z)*F.R,(p.x*F.Y.x+p.y*F.Y.y+p.z*F.Y.z)*F.R]
export function lavaRaster(o,F){
 const {N,size}=F,texel=size/N,band=4*texel
 const A=new Float32Array(N*N*4),B=new Float32Array(N*N*4)
 const best=new Float32Array(N*N).fill(1e9),old=new Float32Array(N*N).fill(1e9)
 for(let i=0;i<N*N;i++){A[i*4]=1e4;A[i*4+1]=0;A[i*4+2]=0;A[i*4+3]=0;B[i*4]=1e4;B[i*4+1]=0;B[i*4+2]=0;B[i*4+3]=0}
 const cell=v=>(v/size+.5)*N-.5
 const lake=new Uint8Array(N*N),lakeT=new Float32Array(N*N),oldLake=new Float32Array(N*N)
 const flows=flowsNear(o,F.c,size*.7/1000)
 for(const f of flows){
  const active=f.episode===0
  const pts=f.nodes.map(q=>toFrame(F,q.p))
  for(let i=0;i+1<pts.length;i++){
   const [ax,ay]=pts[i],[bx,by]=pts[i+1],na=f.nodes[i],nb=f.nodes[i+1]
   if(active&&na.pool&&nb.pool)continue
   const hw=max(na.w,nb.w)*.5
   // Older flows spread wider than their channel: the whole lobe sets.
   const lobe=active?hw:hw*(2.2+1.4*hash(i>>4,f.episode,f.vent.row))
   const reach=lobe+band
   const x0=max(0,floor(cell(min(ax,bx)-reach))),x1=min(N-1,Math.ceil(cell(max(ax,bx)+reach)))
   const y0=max(0,floor(cell(min(ay,by)-reach))),y1=min(N-1,Math.ceil(cell(max(ay,by)+reach)))
   if(x0>x1||y0>y1)continue
   const dx=bx-ax,dy=by-ay,L2=dx*dx+dy*dy||1,L=sqrt(L2)
   for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const px=((x+.5)/N-.5)*size,py=((y+.5)/N-.5)*size
    const t=max(0,min(1,((px-ax)*dx+(py-ay)*dy)/L2))
    const qx=ax+t*dx-px,qy=ay+t*dy-py,dist=hypot(qx,qy)
    const id=y*N+x
    if(active){
     const edge=dist-hw
     if(edge<best[id]){
      best[id]=edge
      // Sign by side, from the segment's own direction.
      const side=((px-ax)*dy-(py-ay)*dx)/L
      // Past a segment's ends the distance is unsigned, so a channel's
      // tip does not reach on along its own centre line.
      A[id*4]=t>0&&t<1?side:dist
      A[id*4+1]=hw
      A[id*4+2]=na.T+(nb.T-na.T)*t
      A[id*4+3]=na.u+(nb.u-na.u)*t
      // A roofed stretch writes 1.25 (the shader's roof), a skylight its crust.
      B[id*4+2]=na.tube&&!na.skylight?1.25:na.crust
     }
    }else{
     const edge=dist-lobe
     if(edge<old[id]&&edge<band){old[id]=edge;B[id*4]=edge;B[id*4+1]=f.age}
    }
   }
  }
  // Pools: mark every texel a flooded cell covers; their shores come from
  // a distance transform below, so a lake's edge distance is real.
  for(const pool of f.ponds){
   if(pool.cells.length<3)continue
   const r=pool.cell*.75
   for(const [i,j] of pool.cells){
    const q=norm({x:pool.origin.x+(i*pool.e.x+j*pool.n.x)*pool.cell/F.R,y:pool.origin.y+(i*pool.e.y+j*pool.n.y)*pool.cell/F.R,z:pool.origin.z+(i*pool.e.z+j*pool.n.z)*pool.cell/F.R})
    const [cx,cy]=toFrame(F,q)
    const x0=max(0,floor(cell(cx-r))),x1=min(N-1,Math.ceil(cell(cx+r)))
    const y0=max(0,floor(cell(cy-r))),y1=min(N-1,Math.ceil(cell(cy+r)))
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
     const px=((x+.5)/N-.5)*size,py=((y+.5)/N-.5)*size,id=y*N+x
     if(hypot(px-cx,py-cy)>r)continue
     if(active){lake[id]=1;lakeT[id]=pool.T}
     else if(!oldLake[id]||f.age<oldLake[id])oldLake[id]=f.age
    }
   }
  }
 }
 const shore=distance(lake,N,texel),oldShore=distance(oldLake,N,texel)
 for(let id=0;id<N*N;id++){
  const e=-shore[id]
  if(e<best[id]&&e<band){
   best[id]=e;A[id*4]=0;A[id*4+1]=shore[id]
   let T=lakeT[id]
   if(!T){const y=floor(id/N),x=id%N;for(let k=1;k<6&&!T;k++)for(const [dx,dy] of [[k,0],[-k,0],[0,k],[0,-k]]){const xx=x+dx,yy=y+dy;if(xx>=0&&yy>=0&&xx<N&&yy<N&&lakeT[yy*N+xx]){T=lakeT[yy*N+xx];break}}}
   A[id*4+2]=T||1400;A[id*4+3]=.05;B[id*4+2]=2.92
  }
  const o2=-oldShore[id]
  if(o2<old[id]&&o2<band){
   old[id]=o2;B[id*4]=o2
   let age=oldLake[id]
   if(!age){const y=floor(id/N),x=id%N;for(let k=1;k<6&&!age;k++)for(const [dx,dy] of [[k,0],[-k,0],[0,k],[0,-k]]){const xx=x+dx,yy=y+dy;if(xx>=0&&yy>=0&&xx<N&&yy<N&&oldLake[yy*N+xx]){age=oldLake[yy*N+xx];break}}}
   B[id*4+1]=age||EPISODES[1].age
  }
 }
 // B.w: the unsigned distance to the active flow's edge (negative inside),
 // the bound the shader holds the signed estimate to. Neighbouring texels
 // written by different segments (a bend, a tip, two branches) can hold
 // opposite signs far from either, and the filter would draw a channel
 // along the zero between them; the unsigned distance never crosses zero
 // there.
 for(let id=0;id<N*N;id++)B[id*4+3]=best[id]<1e9?best[id]:1e4
 // Where no flow was written, take the sign of a written neighbour, so the
 // filter never blends +1e4 with a negative distance through zero.
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  const id=y*N+x
  if(best[id]<1e9)continue
  for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]]){
   const xx=x+dx,yy=y+dy
   if(xx<0||yy<0||xx>=N||yy>=N)continue
   const j=yy*N+xx
   if(best[j]<1e9&&A[j*4]<0){A[id*4]=-1e4;break}
  }
 }
 return {A,B,flows}
}

// Where lava is and how hot, for the ship and the walker. Reads the traced
// flows directly, so it agrees with the raster wherever the raster reaches.
// n: a direction from the planet's centre. Returns null on worlds with no
// lava, else {inside, edge (m, negative in lava), T (K), speed (m/s),
// age (years of the nearest older flow, or 0), oldEdge (m), roofed (over a
// lava tube's roof: rock underfoot, melt below)}.
export function lavaAt(o,n,km=60){
 if(!lavaWorld(o))return null
 const p=norm(n),R=o.r*1000
 const [X,Y]=basis(p),F={X,Y,R}
 let edge=1e9,T=0,speed=0,oldEdge=1e9,age=0,roofed=false
 const px=0,py=0
 for(const f of flowsNear(o,p,km)){
  const active=f.episode===0
  const nodes=f.nodes
  for(let i=0;i+1<nodes.length;i++){
   const a=nodes[i],b=nodes[i+1]
   // Quick reject on the sphere before the frame projection.
   const dot=a.p.x*p.x+a.p.y*p.y+a.p.z*p.z
   if(dot<1-((a.w*3+2000)/R)**2*.5)continue
   const local=q=>[((q.x-p.x)*X.x+(q.y-p.y)*X.y+(q.z-p.z)*X.z)*R,((q.x-p.x)*Y.x+(q.y-p.y)*Y.y+(q.z-p.z)*Y.z)*R]
   const [ax,ay]=local(a.p),[bx,by]=local(b.p)
   const dx=bx-ax,dy=by-ay,L2=dx*dx+dy*dy||1
   const t=max(0,min(1,((px-ax)*dx+(py-ay)*dy)/L2))
   const dist=hypot(ax+t*dx,ay+t*dy),hw=max(a.w,b.w)*.5
   if(active){
    if(dist-hw<edge){edge=dist-hw;T=a.T+(b.T-a.T)*t;speed=a.u+(b.u-a.u)*t;roofed=(t<.5?a:b).tube&&!(t<.5?a:b).skylight}
   }else{
    const lobe=hw*(2.2+1.4*hash(i>>4,f.episode,f.vent.row))
    if(dist-lobe<oldEdge){oldEdge=dist-lobe;age=f.age}
   }
  }
  for(const pool of f.ponds){
   const o2=pool.origin,d=hypot(p.x-o2.x,p.y-o2.y,p.z-o2.z)*R
   if(d>pool.reach+pool.cell*2)continue
   for(const [i,j] of pool.cells){
    const qx=o2.x+(i*pool.e.x+j*pool.n.x)*pool.cell/R,qy=o2.y+(i*pool.e.y+j*pool.n.y)*pool.cell/R,qz=o2.z+(i*pool.e.z+j*pool.n.z)*pool.cell/R
    const e2=hypot(p.x-qx,p.y-qy,p.z-qz)*R-pool.cell*.75
    if(active){if(e2<edge){edge=e2;T=pool.T;speed=.05;roofed=false}}
    else if(e2<oldEdge){oldEdge=e2;age=f.age}
   }
  }
 }
 void F
 return {inside:edge<0,edge,T:edge<0?T:0,speed:edge<0?speed:0,age:oldEdge<0?age:0,oldEdge,roofed:edge<0&&roofed}
}

// Uniforms for the planet program: the frame in uBasins[0..2] (rivers use
// them only on ocean worlds) and the raster in uCirculation and uSwell (the
// sea's samplers; a lava world has no sea). No new uniform or sampler.
let held=null,fine=null
const idle=new Float32Array(24)
function texture(data,N){
 const half=new Uint16Array(data.length)
 for(let i=0;i<data.length;i++)half[i]=DataUtils.toHalfFloat(max(-65000,min(65000,data[i])))
 const t=new DataTexture(half,N,N,RGBAFormat,HalfFloatType)
 t.minFilter=t.magFilter=LinearFilter
 t.wrapS=t.wrapT=ClampToEdgeWrapping
 t.generateMipmaps=false
 t.needsUpdate=true
 return t
}
export function lavaUniforms(v){
 const o=v.obj
 if(!lavaWorld(o)||!(v.clearance*o.r<300))return {uBasins:idle}
 const F=lavaFrame(o,v.eye)
 if(!held||held.key!==F.key||held.o!==o){
  const r=lavaRaster(o,F)
  if(held){held.A.dispose();held.B.dispose()}
  const basins=new Float32Array(24)
  basins.set([F.c.x,F.c.y,F.c.z,F.size,F.X.x,F.X.y,F.X.z,F.R,F.Y.x,F.Y.y,F.Y.z,1])
  held={key:F.key,o,A:texture(r.A,F.N),B:texture(r.B,F.N),basins,flows:r.flows}
 }
 // Where the eye stands in the frame, in metres, here in double precision:
 // the shader adds the ray's own offset to it. A unit direction in single
 // precision places a point on a 5,600 km world only to 0.3 m, which drew
 // a channel's edge and its crust plates as steps.
 const at=(c,X,Y,R,k)=>{held.basins[k]=(v.eye.x*X.x+v.eye.y*X.y+v.eye.z*X.z)*R;held.basins[k+1]=(v.eye.x*Y.x+v.eye.y*Y.y+v.eye.z*Y.z)*R;held.basins[k+2]=0}
 at(F.c,F.X,F.Y,F.R,0)
 const out={uBasins:held.basins,uCirculation:held.A,uSwell:held.B}
 // The fine raster round the walker, in uBasins[3..5] and uChop (the sea's
 // second layer, idle here).
 if(v.clearance*o.r*1000<LAVA_FINE.below){
  const G=lavaFrame(o,v.eye,LAVA_FINE.size)
  if(!fine||fine.key!==G.key||fine.o!==o){
   const r=lavaRaster(o,G)
   if(fine)fine.T.dispose()
   fine={key:G.key,o,T:texture(lavaFinePack(r,G.N),G.N),frame:[G.c.x,G.c.y,G.c.z,G.size,G.X.x,G.X.y,G.X.z,G.R,G.Y.x,G.Y.y,G.Y.z,1]}
  }
  held.basins.set(fine.frame,12)
  at(G.c,G.X,G.Y,G.R,12)
  out.uChop=fine.T
 }else held.basins.fill(0,12)
 return out
}
