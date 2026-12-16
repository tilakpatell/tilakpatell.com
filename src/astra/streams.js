// Streams: the drainage below drainage.js's network, in levels, evaluated
// where the ground is asked for. Behind the switch 'streams'.
//
// drainage.js routes one network a world on nodes about 20 km apart (a table
// of 1.5 M nodes). Below that the ground was a tilted plane: on Pelara, θ in
// the slope–area law S ∝ A^-θ was 0.04 at 20 m and 200 m, where real wet land
// keeps 0.35 to 0.6 at every scale (docs/superpowers/evidence/terrain-water/).
// A table at 40 m a node would be about 10^12 nodes, so the finer levels are
// a function: the same answer wherever and whenever a point is asked, built
// from the few nodes round it.
//
// The levels. Level k has nodes on the cube sphere drainage.js uses, LEVELS[k]
// cells a face edge (4,096, 32,768 and 262,144: about 2.5 km, 320 m and 40 m
// on a world of Earth's size), each jittered inside its cell. A node's height
// is the ground with every coarser level already cut, so a stream runs down
// the valley the level above it made. Its receiver is the lowest of its eight
// neighbours. Where none is lower (a hollow of the ground at that scale) the
// stream breaches the lowest rim if the rim stands less than one incision
// above it, and otherwise ends: the hollow is left for a lake.
//
// The channel. A node's water stands one incision below its ground; the
// incision grows with the level's spacing, with how many neighbours drain
// into it, and with the height above the sea (shallow on a coastal plain).
// Water never rises downstream: a node's water is never above that of a
// neighbour that drains into it, so a breach is a notch, not a dam. Along a
// reach the bed falls from node to receiver and bends as drainage.js's reaches
// do. Across it, a floor a few channel widths wide at 1%, then walls whose
// slope steepens from level 1 to 3 and with how mountainous the ground is.
//
// The ground at a point is cut level by level, coarse first: each level's cut
// is measured against the ground the coarser ones left. What a point gets
// back is the depth taken, the bank (0 at a channel's edge, 1.68 at its
// floor's edge, as drainage.js's) and the nearest channel's distance and
// width, for the shading's channelCover.
const {PI,atan,tan,floor,sqrt,min,max,abs,hypot,sin}=Math
// Cells a face edge, coarse to fine.
export const LEVELS=[4096,32768,262144]
// The eight neighbours, as drainage.js orders them.
const STEPS=[[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]]
const FACES=[
 [[1,0,0],[0,0,-1],[0,1,0]],[[-1,0,0],[0,0,1],[0,1,0]],
 [[0,1,0],[1,0,0],[0,0,-1]],[[0,-1,0],[1,0,0],[0,0,1]],
 [[0,0,1],[1,0,0],[0,1,0]],[[0,0,-1],[-1,0,0],[0,1,0]]]
const Q=PI/4
// Per level: how deep a first-order stream cuts against its spacing, and the
// slope of its valley walls (tangent), before the ground's ruggedness.
const DEPTH=[.05,.07,.06]
const WALL=[.2,.3,.42]
// Breach: a rim lower than this share of an incision is cut through.
const BREACH=1
// Cells drained where a channel starts (its head), and the most cells upstream
// a node's basin is followed through.
const HEAD=4,HELD=400,STEPS_OUT=24
// How far from its channel a valley reaches, in cells of its level. A reach
// that starts outside the 5 x 5 cells searched has its chord 1.15 cells off
// at least, and its bends 0.29 cells at most (0.12 of a diagonal reach of
// 2.4 cells), so it stays 0.86 cells away: past REACH.
const REACH=.8

function faceOf(x,y,z){
 const ax=abs(x),ay=abs(y),az=abs(z)
 return ax>=ay&&ax>=az?(x>0?0:1):ay>=az?(y>0?2:3):(z>0?4:5)
}
// Face, column and row of a direction on a face F cells wide.
function cellOf(F,x,y,z,out){
 const f=faceOf(x,y,z),[n,u,v]=FACES[f],d=x*n[0]+y*n[1]+z*n[2]
 const a=atan((x*u[0]+y*u[1]+z*u[2])/d)/Q,b=atan((x*v[0]+y*v[1]+z*v[2])/d)/Q
 out.f=f
 out.i=min(F-1,max(0,floor((a+1)*.5*F)))
 out.j=min(F-1,max(0,floor((b+1)*.5*F)))
 return out
}
function direction(f,a,b,out){
 const [n,u,v]=FACES[f],s=tan(a*Q),t=tan(b*Q)
 const x=n[0]+u[0]*s+v[0]*t,y=n[1]+u[1]*s+v[1]*t,z=n[2]+u[2]*s+v[2]*t,l=hypot(x,y,z)
 out[0]=x/l;out[1]=y/l;out[2]=z/l
 return out
}
// A cell's key: unique a level, exact in a double (6 x 2^36 < 2^53).
const keyOf=(F,f,i,j)=>(f*F+j)*F+i
// A hash of a node to 0..1, from its key, the level and the seed.
function hash(key,level,seed,axis){
 const lo=key%4294967296|0,hi=floor(key/4294967296)|0
 let h=Math.imul(lo^Math.imul(seed|0,0x9e3779b1)^Math.imul(axis+8*level,0x85ebca6b),0x27d4eb2d)
 h^=Math.imul(hi+0x165667b1,0xc2b2ae35);h^=h>>>15;h=Math.imul(h,0x2c1b3c6d);h^=h>>>12
 return (h>>>0)/4294967296
}
function smooth(a,b,x){const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t)}

// The streams of one world. ground(x,y,z) is metres above the datum of the
// ground the levels cut (with drainage.js's network, without relief); radius
// in metres; level the sea in metres. The nodes asked for are remembered, up
// to `held` a level, so a grid or a walk pays for each node once.
export function createStreams(ground,seed,radius,{sea=0,held=200000}={}){
 const memo=LEVELS.map(()=>new Map())
 const scratch=[0,0,0],cc={f:0,i:0,j:0}
 // The spacing of a level in metres, and its depth and wall scales.
 const spacing=LEVELS.map(F=>PI*.5*radius/F)
 // The ground at a direction with levels below `upto` cut.
 function groundAt(x,y,z,upto){
  let g=ground(x,y,z)
  for(let k=0;k<upto&&g>sea;k++)g-=cutLevel(k,x,y,z,g).depth
  return g
 }
 function node(k,f,i,j){
  const F=LEVELS[k],key=keyOf(F,f,i,j),m=memo[k]
  let n=m.get(key)
  if(n)return n
  const a=((i+.15+.7*hash(key,k,seed,1))/F)*2-1,b=((j+.15+.7*hash(key,k,seed,2))/F)*2-1
  const d=direction(f,a,b,[0,0,0])
  n={k,f,i,j,key,d,ground:groundAt(d[0],d[1],d[2],k),to:undefined,water:undefined,acc:0,bend:hash(key,k,seed,3),wave:hash(key,k,seed,4)}
  if(m.size>=held)m.clear()
  m.set(key,n)
  return n
 }
 // The node di, dj cells from a node in its face's frame, across an edge too.
 function offset(n,di,dj){
  const F=LEVELS[n.k]
  direction(n.f,((n.i+di+.5)/F)*2-1,((n.j+dj+.5)/F)*2-1,scratch)
  cellOf(F,scratch[0],scratch[1],scratch[2],cc)
  return node(n.k,cc.f,cc.i,cc.j)
 }
 const neighbour=(n,s)=>offset(n,STEPS[s][0],STEPS[s][1])
 // How deep a node's stream cuts below its ground, before the water's fall.
 function incision(n){
  const s=spacing[n.k],above=n.ground-sea
  return DEPTH[n.k]*s*(.35+.65*smooth(0,60*s**.5,above))
 }
 // The lowest neighbour strictly lower than a node, or null.
 function down(n){
  let low=null
  for(let s=0;s<8;s++){const m=neighbour(n,s);if(m.ground<n.ground&&(!low||m.ground<low.ground))low=m}
  return low
 }
 // A node's receiver: the lowest neighbour below it; in a hollow, the lowest
 // rim, if it stands less than an incision above and the ground falls from
 // it, within STEPS_OUT nodes, below the hollow. Each hollow then drains to a
 // lower one and no stream comes back to where it began.
 function receiver(n){
  if(n.to!==undefined)return n.to
  n.to=null
  if(n.ground<=sea)return null
  const d=down(n)
  if(d)return n.to=d
  let low=null
  for(let s=0;s<8;s++){const m=neighbour(n,s);if(!low||m.ground<low.ground)low=m}
  if(low.ground-n.ground>=BREACH*incision(n))return null
  let at=low
  for(let i=0;i<STEPS_OUT&&at&&at.ground>=n.ground;i++)at=down(at)
  if(at&&at.ground<n.ground)n.to=low
  return n.to
 }
 // The cells that drain through a node, itself included: its whole basin on
 // its level. A level's streams end in the valleys of the level above, so a
 // basin stays a few cells of that level across; HELD caps it all the same.
 function drained(n,depth=0){
  if(n.acc)return n.acc
  let a=1
  if(depth<HELD)for(let s=0;s<8;s++){const m=neighbour(n,s);if(receiver(m)===n)a+=drained(m,depth+1)}
  return n.acc=a
 }
 // How deep a node's stream cuts below its ground. None above its channel
 // head (fewer than HEAD cells drained: that is hillslope); below it the cut
 // grows as the basin's area to the 0.3.
 function cutBy(n){
  const a=drained(n)
  return incision(n)*smooth(HEAD-1,HEAD+2,a)*(a/HEAD)**.3
 }
 // The node's water: its cut under its ground, never above the water of a
 // node that drains into it.
 function water(n,depth=0){
  if(n.water!==undefined)return n.water
  let w=n.ground-cutBy(n)
  if(depth<HELD)for(let s=0;s<8;s++){const m=neighbour(n,s);if(receiver(m)===n)w=min(w,water(m,depth+1))}
  if(n.ground<=sea)w=sea
  return n.water=max(sea,w)
 }
 const out={depth:0,bank:4,distance:0,width:0}
 // The cut of level k at a direction whose ground (with coarser levels cut)
 // is g metres.
 function cutLevel(k,x,y,z,g){
  out.depth=0;out.bank=4;out.distance=0;out.width=0
  const F=LEVELS[k],s=spacing[k]
  const c=cellOf(F,x,y,z,{f:0,i:0,j:0}),centre=node(k,c.f,c.i,c.j)
  let surface=Infinity,raise=0,bank=4,dist=0,wid=0
  // Every reach that starts within two cells (REACH says why that is enough).
  for(let t=0;t<25;t++){
   const n=t===12?centre:offset(centre,t%5-2,(t/5|0)-2),r=receiver(n)
   if(!r)continue
   const P=n.d,B=r.d
   const ex=B[0]-P[0],ey=B[1]-P[1],ez=B[2]-P[2],px=x-P[0],py=y-P[1],pz=z-P[2]
   const e2=ex*ex+ey*ey+ez*ez,raw=(px*ex+py*ey+pz*ez)/e2,u=min(1,max(0,raw)),L=sqrt(e2)*radius
   let sx=P[1]*ez-P[2]*ey,sy=P[2]*ex-P[0]*ez,sz=P[0]*ey-P[1]*ex
   const sl=hypot(sx,sy,sz);sx/=sl;sy/=sl;sz/=sl
   // A bend the length of the reach and a wave of half that, both nothing at
   // the nodes and together at most 0.12 of the reach off its chord.
   const bend=L*u*(1-u)*(.32*(2*n.bend-1)+.16*sin(2*PI*(2*u+n.wave)))
   const across=(px*sx+py*sy+pz*sz)*radius-bend,beyond=(raw-u)*L
   const d=hypot(across,beyond)
   // A bed falls no faster than its level's walls stand: where the stream it
   // joins runs much lower, it hangs, and that stream's valley makes the join.
   const wa=water(n),wb=max(min(wa,water(r)),wa-WALL[k]*L),bed=wa+(wb-wa)*u
   // Drained area in km2: the cells upstream, one ring of them.
   const area=drained(n)*(s/1000)**2
   const width=1.2*sqrt(area),plain=6*width+.04*s
   const inc=cutBy(n)
   if(inc<=0)continue
   const rugged=smooth(0,1,(n.ground-sea)/(40*s**.5))
   // Walls that reach the divide: the valley's side rises one incision over
   // half the spacing at least, steeper on rugged ground.
   const wall=max(WALL[k]*rugged,2.6*inc/s)*(.6+.8*rugged)
   const off=max(0,d-.5*width)
   if(d>REACH*s)continue
   // Never deeper than the stream can cut, a reach at a time, nor than its
   // walls climb by 0.4 of REACH (deeper is a coarser level's); then the
   // valley eases back to the ground from 0.4 of REACH, and ends at REACH.
   const cap=min(1.6*(n.ground-bed)+1,wall*.4*REACH*s)
   let fl=max(bed+.01*min(off,plain)+wall*max(0,off-plain),g-cap)
   fl+=smooth(.4*REACH*s,REACH*s,d)*max(0,g-fl)
   surface=min(surface,fl)
   // Inside a channel and its floor, ground below the bed is filled to it.
   raise=max(raise,(1-smooth(.6*plain,plain,off))*min(cap,max(0,fl-g)))
   const e=1.68*(d-.5*width)/plain
   if(e<bank){bank=e;dist=d;wid=width}
  }
  // Ground above the valleys is cut to them; ground below a channel's bed
  // is filled toward it, as a river's sediment fills the hollows it runs
  // over, never above the lowest valley floor there. Each part is a min or a
  // max of what every reach asks, so the ground stays whole.
  const best=surface<g?g-surface:-min(raise,surface-g)
  out.depth=best;out.bank=bank;out.distance=dist;out.width=wid
  return out
 }
 const result={depth:0,bank:4,distance:0,width:0}
 // Every level's cut at a direction whose ground is g metres: the depth in
 // all, and the bank of the nearest channel of any level.
 // upto: the levels to cut (fewer where a sample stands for more ground than
 // a finer level's spacing).
 function cut(x,y,z,g,upto=LEVELS.length){
  result.depth=0;result.bank=4;result.distance=0;result.width=0
  let h=g
  for(let k=0;k<upto&&h>sea;k++){
   const c=cutLevel(k,x,y,z,h)
   h-=c.depth
   if(c.bank<result.bank){result.bank=c.bank;result.distance=c.distance;result.width=c.width}
  }
  result.depth=g-h
  return result
 }
 return {cut,spacing,node,receiver,water,drained,levels:LEVELS.length}
}
