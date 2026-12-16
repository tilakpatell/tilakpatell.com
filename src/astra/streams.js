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
// A river's slope against its drained area in km2, S = KS A^-THETA (Flint's
// law; THETA 0.45 the usual concavity of real rivers), at most SMAX; KS puts
// a 40 m level's channel head (0.0064 km2) at 0.25 and a square kilometre at
// 0.026.
const KS=.026,THETA=.45,SMAX=.5
// The deepest a bed lies under its node's ground, in its level's spacing.
const DEEP=.2
// The rounding of a valley's shoulders, in its level's spacing.
const ROUND=.05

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
// The quadratic smooth minimum (Quilez): min(a,b) less up to k/4 where they meet.
function smin(a,b,k){const h=max(k-abs(a-b),0)/k;return min(a,b)-h*h*k*.25}
function smooth(a,b,x){const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t)}

// The streams of one world. ground(x,y,z) is metres above the datum of the
// ground the levels cut (with drainage.js's network, without relief); radius
// in metres; level the sea in metres. The nodes asked for are remembered, up
// to `held` a level, so a grid or a walk pays for each node once.
export function createStreams(ground,seed,radius,{sea=0,held=200000,bank=null}={}){
 const memo=LEVELS.map(()=>new Map())
 const scratch=[0,0,0],cc={f:0,i:0,j:0}
 // The spacing of a level in metres, and its depth and wall scales.
 const spacing=LEVELS.map(F=>PI*.5*radius/F)
 // The ground at a direction with levels below `upto` cut.
 // The ground at a direction with levels below `upto` cut, and the bank of
 // the nearest channel among them (and the network's, when `bank` says it).
 // (the bank is summed in a local: a cut below builds other nodes, whose own
 // groundAt would otherwise leave theirs in parentBank)
 let parentBank=4
 function groundAt(x,y,z,upto){
  let g=ground(x,y,z),own=bank?bank():4
  for(let k=0;k<upto&&g>sea;k++){const c=cutLevel(k,x,y,z,g);g-=c.depth;own=min(own,c.bank)}
  parentBank=own
  return g
 }
 function node(k,f,i,j){
  const F=LEVELS[k],key=keyOf(F,f,i,j),m=memo[k]
  let n=m.get(key)
  if(n)return n
  const a=((i+.15+.7*hash(key,k,seed,1))/F)*2-1,b=((j+.15+.7*hash(key,k,seed,2))/F)*2-1
  const d=direction(f,a,b,[0,0,0])
  n={k,f,i,j,key,d,ground:groundAt(d[0],d[1],d[2],k),parent:parentBank,to:undefined,water:undefined,acc:0,bend:Math.fround(hash(key,k,seed,3))}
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
 // Channel width in metres, by hydraulic geometry: 1.2 sqrt(area in km2).
 const widthOf=n=>1.2*sqrt(drained(n))*spacing[n.k]/1000
 // How deep a node's stream cuts below its ground. None above its channel
 // head (fewer than HEAD cells drained: that is hillslope); below it the cut
 // grows as the basin's area to the 0.3.
 function cutBy(n){
  const a=drained(n)
  return incision(n)*smooth(HEAD-1,HEAD+2,a)*(a/HEAD)**.3
 }
 // Where a stream's profile starts: at the sea, in a hollow it cannot leave,
 // or on the floor of a coarser channel (the river it joins). A chain is
 // walked to its end once and remembered, so its profile is the same
 // wherever it is first asked for.
 const ends=n=>n.ground<=sea||!receiver(n)||n.parent<1
 // The node's water. At an end, one minimum cut under its ground. Above it,
 // the bed rises from its receiver's water at the slope a river keeps where
 // erosion balances uplift (S = KS A^-THETA, A in km2): steep at a channel's
 // head, gentle downstream, a concave profile. Never higher than a minimum
 // cut under its own ground, so where the ground rises faster than that
 // the valley deepens upstream; never lower than its receiver's water, so a
 // hollow fills to the rim it spills over.
 function water(n){
  if(n.water!==undefined)return n.water
  const chain=[]
  let at=n
  while(at.water===undefined){chain.push(at);if(ends(at)||chain.length>4096)break;at=receiver(at)}
  for(let i=chain.length-1;i>=0;i--){
   const m=chain[i],own=max(sea,m.ground-cutBy(m))
   const r=ends(m)?null:receiver(m)
   if(!r||r.water===undefined){m.water=m.ground<=sea?sea:own;continue}
   const L=hypot(r.d[0]-m.d[0],r.d[1]-m.d[1],r.d[2]-m.d[2])*radius
   const A=drained(m)*(spacing[m.k]/1000)**2
   // Never deeper under its own ground than its valley's walls can climb
   // out of within the valley's reach (DEEP of its spacing): a bed graded
   // far below stays reachable, so the valley is a V down to it.
   const reach=m.ground-DEEP*spacing[m.k]
   m.water=max(r.water,min(own,max(reach,r.water+min(SMAX,KS*A**-THETA)*L)))
  }
  return n.water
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
   // One bend the length of the reach, nothing at the nodes and at most
   // 0.08 of the reach off its chord; reach after reach they meander.
   const bend=L*u*(1-u)*.32*(2*n.bend-1)
   const across=(px*sx+py*sy+pz*sz)*radius-bend,beyond=(raw-u)*L
   const d=hypot(across,beyond)
   // A bed falls no faster than its level's walls stand: where the stream it
   // joins runs much lower, it hangs, and that stream's valley makes the join.
   const wa=water(n),wb=max(min(wa,water(r)),wa-WALL[k]*L),bed=wa+(wb-wa)*u
   // Drained area in km2: the cells upstream, one ring of them.
   const width=widthOf(n),plain=6*width+.04*s
   const inc=cutBy(n)
   if(inc<=0)continue
   const rugged=smooth(0,1,(n.ground-sea)/(40*s**.5))
   // Walls that reach the divide: the valley's side rises one incision over
   // half the spacing at least, steeper on rugged ground,
   // and steep enough, up to 45 degrees, to climb out of the bed by 0.4 of
   // REACH, where the valley starts to ease back into the ground.
   const deep=n.ground-bed+1
   const wall=min(1,max(max(WALL[k]*rugged,2.6*inc/s)*(.6+.8*rugged),deep/(.4*REACH*s)))
   const off=max(0,d-.5*width)
   if(d>REACH*s)continue
   // Never deeper than the stream can cut, a reach at a time, nor than its
   // walls climb by 0.4 of REACH (deeper is a coarser level's); then the
   // valley eases back to the ground from 0.4 of REACH, and ends at REACH.
   const cap=min(1.6*deep-.6,wall*.4*REACH*s)
   let fl=max(bed+.01*min(off,plain)+wall*max(0,off-plain),g-cap)
   // (to the ground and the shoulders' rounding, where rounding leaves it be)
   fl+=smooth(.4*REACH*s,REACH*s,d)*max(0,g+ROUND*s-fl)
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
  // A valley's shoulders are rounded over ROUND of the level's spacing (a
  // smooth minimum of the ground and the valley), so a ridge between two
  // valleys is convex and no rim is a crease.
  const r=ROUND*s
  const best=surface<g+r?g-smin(g,surface,r):-min(raise,surface-g)
  out.depth=best;out.bank=bank;out.distance=dist;out.width=wid
  return out
 }
 const result={depth:0,bank:4,distance:0,width:0}
 // Every level's cut at a direction whose ground is g metres: the depth in
 // all, and the bank of the nearest channel of any level.
 // upto: the levels to cut (fewer where a sample stands for more ground than
 // a finer level's spacing).
 // foot: metres one sample stands for (a pixel, a map's texel). A level
 // fades out between a footprint of a quarter and a half of its spacing, as
 // relief fades its octaves: a valley under two samples is not cut.
 function cut(x,y,z,g,upto=LEVELS.length,foot=0){
  result.depth=0;result.bank=4;result.distance=0;result.width=0
  let h=g
  for(let k=0;k<upto&&h>sea;k++){
   const seen=1-smooth(.25*spacing[k],.5*spacing[k],foot)
   if(seen<=0)break
   const c=cutLevel(k,x,y,z,h)
   h-=seen*c.depth
   if(c.bank<result.bank){result.bank=c.bank;result.distance=c.distance;result.width=c.width}
  }
  result.depth=g-h
  return result
 }
 // The nodes round a direction, a window of W x W a level, as the shader
 // reads them (streamsGLSL). Each node is two texels: its place on the plane
 // tangent at the window's centre (gnomonic, metres), its water and its
 // ground; then its receiver (1..8 as STEPS, 0 none), its cut below its
 // ground, its channel's width and its bend. Levels stack in rows of 2W.
 // Nodes off the window's face are left out (ground -1e9): the shader cuts
 // no stream across a face edge yet.
 // One level of the window round a direction, written into `data` (the
 // whole table, levels stacked in rows of 2W) a row at a time: a generator,
 // so a host can spread a rebuild over frames. Returns the level's frame.
 function* windowLevel(k,dir,W,data){
  const F=LEVELS[k],c0=cellOf(F,dir[0],dir[1],dir[2],{f:0,i:0,j:0})
  const f0=c0.f,i0=c0.i-W/2,j0=c0.j-W/2
  const c=direction(f0,((c0.i+.5)/F)*2-1,((c0.j+.5)/F)*2-1,[0,0,0])
  const u=FACES[f0][1],dot=u[0]*c[0]+u[1]*c[1]+u[2]*c[2]
  let e1=[u[0]-dot*c[0],u[1]-dot*c[1],u[2]-dot*c[2]];const l=hypot(...e1);e1=e1.map(v=>v/l)
  const e2=[c[1]*e1[2]-c[2]*e1[1],c[2]*e1[0]-c[0]*e1[2],c[0]*e1[1]-c[1]*e1[0]]
  for(let b=0;b<W;b++){
   for(let a=0;a<W;a++){
    const i=i0+a,j=j0+b,A=((k*2*W+b)*W+a)*4,B=((k*2*W+W+b)*W+a)*4
    if(i<0||j<0||i>=F||j>=F){data.fill(0,A,A+4);data.fill(0,B,B+4);data[A+3]=-1e9;continue}
    const n=node(k,f0,i,j),d=n.d,z=d[0]*c[0]+d[1]*c[1]+d[2]*c[2]
    data[A]=radius*(d[0]*e1[0]+d[1]*e1[1]+d[2]*e1[2])/z
    data[A+1]=radius*(d[0]*e2[0]+d[1]*e2[1]+d[2]*e2[2])/z
    data[A+2]=water(n);data[A+3]=n.ground
    const r=receiver(n)
    let to=0
    if(r&&r.f===f0)for(let t=0;t<8;t++)if(r.i===i+STEPS[t][0]&&r.j===j+STEPS[t][1])to=t+1
    data[B]=to;data[B+1]=to?cutBy(n):0;data[B+2]=widthOf(n);data[B+3]=n.bend
   }
   yield b
  }
  return {f:f0,i:i0,j:j0,F,spacing:spacing[k],centre:c,e1,e2}
 }
 // The nodes round a direction, a window of W x W a level, as the shader
 // reads them (streamsGLSL). Each node is two texels: its place on the plane
 // tangent at the window's centre (gnomonic, metres), its water and its
 // ground; then its receiver (1..8 as STEPS, 0 none), its cut below its
 // ground, its channel's width and its bend. Levels stack in rows of 2W.
 // Nodes off the window's face are left out (ground -1e9): the shader cuts
 // no stream across a face edge yet.
 function window(dir,W=128){
  const data=new Float32Array(W*2*W*LEVELS.length*4),frames=[]
  for(let k=0;k<LEVELS.length;k++){
   const g=windowLevel(k,dir,W,data)
   let r=g.next()
   while(!r.done)r=g.next()
   frames.push(r.value)
  }
  return {data,W,frames}
 }
 // The cell of a direction on level k (face, column, row).
 const cellAt=(k,dir)=>cellOf(LEVELS[k],dir[0],dir[1],dir[2],{f:0,i:0,j:0})
 return {cut,window,windowLevel,cellAt,spacing,node,receiver,water,drained,ends,levels:LEVELS.length}
}
const gl=v=>{const s=String(Math.fround(v));return /[.e]/.test(s)?s:s+'.'}
// The shader's twin of cut(), reading window()'s table from uStreams. The
// uniforms are a level's window, as window() returns it: uStreamCell[k] its
// face, first column and row, and W; uStreamC, uStreamE1, uStreamE2 its
// tangent frame. A level eases out over the last eighth of its window and
// is gone within three cells of its edge; off its face it is not cut. Returns x: depth (metres), y: bank,
// and of the nearest channel z: metres to its centre line, w: its width.
// foot as cut()'s: metres one sample stands for.
export const streamsGLSL=/* glsl */`
uniform highp sampler2D uStreams;
uniform vec4 uStreamCell[${LEVELS.length}];
uniform vec3 uStreamC[${LEVELS.length}],uStreamE1[${LEVELS.length}],uStreamE2[${LEVELS.length}];
const mat3 stFrames[6]=mat3[6](${FACES.map(F=>'mat3('+F.map(a=>a.map(gl).join(',')).join(',')+')').join(',')});
const ivec2 stSteps[8]=ivec2[8](${STEPS.map(s=>'ivec2('+s.join(',')+')').join(',')});
const float stF[${LEVELS.length}]=float[${LEVELS.length}](${LEVELS.map(gl).join(',')});
const float stWall[${LEVELS.length}]=float[${LEVELS.length}](${WALL.map(gl).join(',')});
vec4 trStreams(vec3 n,float g,float radius,float foot){
  float h=g;
  vec3 near=vec3(4.,0.,0.);
  vec3 m=abs(n);
  int f=m.x>=m.y&&m.x>=m.z?(n.x>0.?0:1):m.y>=m.z?(n.y>0.?2:3):(n.z>0.?4:5);
  mat3 Fr=stFrames[f];
  vec2 ab=atan(vec2(dot(n,Fr[1]),dot(n,Fr[2]))/dot(n,Fr[0]))/${gl(Q)};
  for(int k=0;k<${LEVELS.length};k++){
    if(h<=0.)break;
    vec4 o=uStreamCell[k];
    int W=int(o.w);
    if(W==0||f!=int(o.x))continue;
    ivec2 cell=ivec2(floor((ab+1.)*.5*stF[k])-o.yz);
    if(any(lessThan(cell,ivec2(3)))||any(greaterThan(cell,ivec2(W-4))))continue;
    float s=radius*${gl(PI/2)}/stF[k];
    float seen=1.-smoothstep(.25*s,.5*s,foot);
    if(seen<=0.)break;
    vec2 p=radius*vec2(dot(n,uStreamE1[k]),dot(n,uStreamE2[k]))/dot(n,uStreamC[k]);
    float surface=1e30,raise=0.;
    for(int t=0;t<25;t++){
      ivec2 c=cell+ivec2(t%5-2,t/5-2);
      vec4 B=texelFetch(uStreams,ivec2(c.x,k*2*W+W+c.y),0);
      int to=int(B.x+.5);
      if(to==0||B.y<=0.)continue;
      vec4 A=texelFetch(uStreams,ivec2(c.x,k*2*W+c.y),0);
      ivec2 rc=c+stSteps[to-1];
      vec4 Rn=texelFetch(uStreams,ivec2(rc.x,k*2*W+rc.y),0);
      vec2 P=A.xy,E=Rn.xy-P,q=p-P;
      float e2=dot(E,E),raw=dot(q,E)/e2,u=clamp(raw,0.,1.),L=sqrt(e2);
      vec2 side=vec2(-E.y,E.x)/L;
      float bend=L*u*(1.-u)*.32*(2.*B.w-1.);
      float d=length(vec2(dot(q,side)-bend,(raw-u)*L));
      float wa=A.z,wb=max(min(wa,Rn.z),wa-stWall[k]*L),bed=wa+(wb-wa)*u;
      float width=B.z,plain=6.*width+.04*s,inc=B.y;
      float rugged=smoothstep(0.,1.,A.w/(40.*sqrt(s)));
      float deep=A.w-bed+1.;
      float wall=min(1.,max(max(stWall[k]*rugged,2.6*inc/s)*(.6+.8*rugged),deep/(${gl(.4*REACH)}*s)));
      float off=max(0.,d-.5*width);
      if(d>${gl(REACH)}*s)continue;
      float cap=min(1.6*deep-.6,wall*${gl(.4*REACH)}*s);
      float fl=max(bed+.01*min(off,plain)+wall*max(0.,off-plain),h-cap);
      fl+=smoothstep(${gl(.4*REACH)}*s,${gl(REACH)}*s,d)*max(0.,h+${gl(ROUND)}*s-fl);
      surface=min(surface,fl);
      raise=max(raise,(1.-smoothstep(.6*plain,plain,off))*min(cap,max(0.,fl-h)));
      float e=1.68*(d-.5*width)/plain;
      if(e<near.x)near=vec3(e,d,width);
    }
    // A level eases out over the last eighth of its window, so the ground
    // has no seam where the window ends.
    int edge=min(min(cell.x,cell.y),min(W-1-cell.x,W-1-cell.y));
    float r=${gl(ROUND)}*s,hm=max(r-abs(h-surface),0.)/r;
    h-=seen*smoothstep(3.,3.+float(W)/8.,float(edge))*(surface<h+r?h-(min(h,surface)-hm*hm*r*.25):-min(raise,surface-h));
  }
  return vec4(g-h,near);
}
`
