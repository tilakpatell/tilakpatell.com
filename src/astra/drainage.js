// Drainage: one river network per generated ocean world, built once from its
// ground, and the valleys it cuts. Behind the switch 'drainage'.
//
// The network. Nodes sit one a cell on a cube-sphere grid (DRAIN_FACE cells
// a face edge, equal-angle: 512, a node every 20 km on a world of Earth's
// size, where 320 gave 32 km), each jittered inside its cell. Their heights
// are the world's ground (plates and ranges, no relief, no drainage). A
// priority flood from the sea (Barnes, Lehman and Mulla 2014, method only)
// fills every closed hollow to its spill height plus a millimetre a step,
// so each land node has a lower neighbour on the filled surface; its
// receiver is the steepest of them. Flow then runs node to node to the sea
// and every river merges with the next one down: a tree. Accumulation is
// the number of nodes upstream, each a cell of ground.
//
// The table. One RGBA float texel a node, faces in a 3 x 2 grid:
//   r, b  the node's place on its face as tangents (u, v): the direction is
//         normalize(normal + u axis r + v axis b), with no trigonometry, so
//         the shader places it as exactly as the CPU
//   g  256 receiver (0 at sea, 1..8 the neighbour in DRAIN_STEPS)
//      + 4 log2(nodes upstream), floored
//   a  filled height, metres above the datum
// It is bound to the shader's uDEM sampler, which only Earth's grid reads,
// so no sampler is added. The shader and the CPU read the same floats.
//
// The valley at a point: the 3 x 3 nodes round its cell and their reaches
// to their receivers. A reach's water stands at its nodes' filled heights,
// less an incision that grows with the ground above the sea and the area
// drained; the ground is cut down to the channel, a floodplain six channels
// wide at 1% and walls at 9 to 24 degrees, never by more than the area can
// cut. Channel width follows hydraulic geometry, 1.2 sqrt(area km2) metres.
// Each reach bends away from the chord between its nodes and meanders, by up
// to a fifth of its length, and meets its nodes on the chord.
//
// The water in a pixel. The cut also says how far the nearest reach's centre
// line is and how wide it runs, both in metres, so the shading can ask how
// much of a pixel lies between the two banks (channelCover) instead of
// smoothing the bank over a width from another scale: a stream narrower than
// a pixel is then a thin line of the right weight, not a row of dots.
const {PI,atan,tan,floor,sqrt,log2,log10,min,max,abs,hypot}=Math
export const DRAIN_FACE=512
export const DRAIN_W=DRAIN_FACE*3,DRAIN_H=DRAIN_FACE*2
// Neighbour order of the receiver index 1..8 (index 0: the sea).
export const DRAIN_STEPS=[[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]]
// Face frames: normal, u axis, v axis.
const FACES=[
 [[1,0,0],[0,0,-1],[0,1,0]],[[-1,0,0],[0,0,1],[0,1,0]],
 [[0,1,0],[1,0,0],[0,0,-1]],[[0,-1,0],[1,0,0],[0,0,1]],
 [[0,0,1],[1,0,0],[0,1,0]],[[0,0,-1],[-1,0,0],[0,1,0]]]
const Q=PI/4
// Direction of equal-angle face coordinates a, b (|a|,|b| may pass 1 a little).
export function faceDirection(f,a,b,out=[0,0,0]){
 const [n,u,v]=FACES[f],s=tan(a*Q),t=tan(b*Q)
 const x=n[0]+u[0]*s+v[0]*t,y=n[1]+u[1]*s+v[1]*t,z=n[2]+u[2]*s+v[2]*t,l=hypot(x,y,z)
 out[0]=x/l;out[1]=y/l;out[2]=z/l
 return out
}
// Face and cell of a direction.
export function cellOf(x,y,z,out={f:0,i:0,j:0}){
 const ax=abs(x),ay=abs(y),az=abs(z)
 const f=ax>=ay&&ax>=az?(x>0?0:1):ay>=az?(y>0?2:3):(z>0?4:5)
 const [n,u,v]=FACES[f],d=x*n[0]+y*n[1]+z*n[2]
 const a=atan((x*u[0]+y*u[1]+z*u[2])/d)/Q,b=atan((x*v[0]+y*v[1]+z*v[2])/d)/Q
 out.f=f
 out.i=min(DRAIN_FACE-1,max(0,floor((a+1)*.5*DRAIN_FACE)))
 out.j=min(DRAIN_FACE-1,max(0,floor((b+1)*.5*DRAIN_FACE)))
 return out
}
const centre=(i)=>(i+.5)/DRAIN_FACE*2-1
// The cell next to (f,i,j) by a step in its face's frame, across an edge too.
const scratch=[0,0,0]
export function stepCell(f,i,j,di,dj,out={f:0,i:0,j:0}){
 const d=faceDirection(f,centre(i+di),centre(j+dj),scratch)
 return cellOf(d[0],d[1],d[2],out)
}
export const texel=(f,i,j)=>((f>=3?DRAIN_FACE:0)+j)*DRAIN_W+(f%3)*DRAIN_FACE+i
// Jitter of a node inside its cell, 0.15..0.85, from its index and the seed.
function jitter(k,seed,axis){
 let h=Math.imul(k^Math.imul(seed|0,0x9e3779b1)^axis*0x85ebca6b,0x27d4eb2d)
 h^=h>>>15;h=Math.imul(h,0x2c1b3c6d);h^=h>>>12
 return .15+.7*((h>>>0)/4294967296)
}
let table=null
function neighbours(){
 if(table)return table
 const N=6*DRAIN_FACE*DRAIN_FACE
 table=new Int32Array(N*8)
 const c={f:0,i:0,j:0}
 for(let f=0;f<6;f++)for(let j=0;j<DRAIN_FACE;j++)for(let i=0;i<DRAIN_FACE;i++){
  const k=texel(f,i,j)
  for(let s=0;s<8;s++){stepCell(f,i,j,DRAIN_STEPS[s][0],DRAIN_STEPS[s][1],c);table[k*8+s]=texel(c.f,c.i,c.j)}
 }
 return table
}
// The node's direction from its texel.
export function nodeDirection(k,data,out=[0,0,0]){
 const [n,u,v]=FACES[floor(k%DRAIN_W/DRAIN_FACE)+(floor(k/DRAIN_W)>=DRAIN_FACE?3:0)],s=data[k*4],t=data[k*4+2]
 const x=n[0]+u[0]*s+v[0]*t,y=n[1]+u[1]*s+v[1]*t,z=n[2]+u[2]*s+v[2]*t,l=hypot(x,y,z)
 out[0]=x/l;out[1]=y/l;out[2]=z/l
 return out
}
// Receiver index and log2 of the nodes upstream, from the g channel.
export const receiverOf=g=>floor(g/256)
export const upstreamOf=g=>2**((g%256)/4)
// Build the network. ground(x,y,z) is metres above the datum; level the sea.
// Returns the table (Float32Array, DRAIN_W x DRAIN_H x 4).
export function buildDrainage(ground,seed,level=0){
 const F=DRAIN_FACE,N=6*F*F,next=neighbours()
 const data=new Float32Array(DRAIN_W*DRAIN_H*4),h=new Float64Array(N),filled=new Float64Array(N)
 const ju=new Float64Array(N),jv=new Float64Array(N),d=[0,0,0]
 for(let f=0;f<6;f++)for(let j=0;j<F;j++)for(let i=0;i<F;i++){
  const k=texel(f,i,j)
  ju[k]=jitter(k,seed,1);jv[k]=jitter(k,seed,2)
  faceDirection(f,((i+ju[k])/F)*2-1,((j+jv[k])/F)*2-1,d)
  h[k]=ground(d[0],d[1],d[2])
 }
 // Priority flood from every sea node (a binary heap on filled height).
 const heap=new Int32Array(N),done=new Uint8Array(N)
 let size=0
 const less=(a,b)=>filled[a]<filled[b]||filled[a]===filled[b]&&a<b
 const push=k=>{let i=size++;heap[i]=k;while(i>0){const p=(i-1)>>1;if(!less(heap[i],heap[p]))break;const t=heap[i];heap[i]=heap[p];heap[p]=t;i=p}}
 const pop=()=>{const top=heap[0];heap[0]=heap[--size];let i=0;for(;;){const l=2*i+1,r=l+1;let m=i;if(l<size&&less(heap[l],heap[m]))m=l;if(r<size&&less(heap[r],heap[m]))m=r;if(m===i)break;const t=heap[i];heap[i]=heap[m];heap[m]=t;i=m}return top}
 let sea=0
 for(let k=0;k<N;k++)if(h[k]<=level){filled[k]=level;done[k]=1;push(k);sea++}
 if(!sea){
  // A world with no sea drains to its lowest node.
  let low=0;for(let k=1;k<N;k++)if(h[k]<h[low])low=k
  filled[low]=h[low];done[low]=1;push(low)
 }
 while(size){
  const k=pop()
  for(let s=0;s<8;s++){
   const m=next[k*8+s]
   if(done[m])continue
   done[m]=1;filled[m]=max(h[m],filled[k]+.001);push(m)
  }
 }
 // Receivers: the steepest fall on the filled surface.
 const rcv=new Uint8Array(N)
 for(let k=0;k<N;k++){
  if(h[k]<=level&&sea)continue
  let best=0,fall=0
  for(let s=0;s<8;s++){
   const m=next[k*8+s],drop=(filled[k]-filled[m])/(s===1||s===3||s===4||s===6?1:1.4142135623730951)
   if(drop>fall){fall=drop;best=s+1}
  }
  rcv[k]=best
 }
 // Accumulation, from the highest filled node down.
 const order=new Int32Array(N);for(let k=0;k<N;k++)order[k]=k
 order.sort((a,b)=>filled[b]-filled[a]||a-b)
 const acc=new Float64Array(N).fill(1)
 for(const k of order)if(rcv[k])acc[next[k*8+rcv[k]-1]]+=acc[k]
 for(let k=0;k<N;k++){
  data[k*4]=tan(((k%DRAIN_W%DRAIN_FACE+ju[k])/F*2-1)*Q)
  data[k*4+1]=256*rcv[k]+min(255,floor(4*log2(acc[k])))
  data[k*4+2]=tan(((floor(k/DRAIN_W)%DRAIN_FACE+jv[k])/F*2-1)*Q)
  data[k*4+3]=filled[k]
 }
 return data
}
// The cut at a point: metres to take from the ground there, and the bank,
// in units where 0 is the channel's edge and 1.68 the floodplain's.
//  data: the table; x,y,z: unit direction; ground: metres above the datum;
//  radius: metres; level: the sea; rise: 0..1, how mountainous the ground is.
const cut={depth:0,bank:4,distance:0,width:0}
const P=[0,0,0],B=[0,0,0],cc={f:0,i:0,j:0},cn={f:0,i:0,j:0},cr={f:0,i:0,j:0}
export function drainageCut(data,x,y,z,ground,radius,level,rise){
 cut.depth=0;cut.bank=4;cut.distance=0;cut.width=0
 const cell=cellOf(x,y,z,cc),area=(PI*.5*radius/1000/DRAIN_FACE)**2
 const wall=.16+.27*rise
 for(let s=-1;s<8;s++){
  // The node's own cell and its eight neighbours (s = -1: its own).
  const c=s<0?cc:stepCell(cell.f,cell.i,cell.j,DRAIN_STEPS[s][0],DRAIN_STEPS[s][1],cn)
  const k=texel(c.f,c.i,c.j),g=data[k*4+1]
  const to=receiverOf(g)
  if(!to)continue
  const drained=upstreamOf(g)*area
  const rc=stepCell(c.f,c.i,c.j,DRAIN_STEPS[to-1][0],DRAIN_STEPS[to-1][1],cr)
  const m=texel(rc.f,rc.i,rc.j)
  nodeDirection(k,data,P);nodeDirection(m,data,B)
  const ex=B[0]-P[0],ey=B[1]-P[1],ez=B[2]-P[2],px=x-P[0],py=y-P[1],pz=z-P[2]
  const e2=ex*ex+ey*ey+ez*ez,raw=(px*ex+py*ey+pz*ez)/e2,t=min(1,max(0,raw)),L=sqrt(e2)*radius
  // Across the reach, signed, less its meander: a bend the length of the
  // reach and a wave of half that, both nothing at the nodes.
  let sx=P[1]*ez-P[2]*ey,sy=P[2]*ex-P[0]*ez,sz=P[0]*ey-P[1]*ex
  const sl=hypot(sx,sy,sz);sx/=sl;sy/=sl;sz/=sl
  const ph=data[k*4]*997,pv=data[k*4+2]*991,bend=L*t*(1-t)*(.5*(2*(ph-floor(ph))-1)+.25*Math.sin(2*PI*(2*t+pv-floor(pv))))
  const across=(px*sx+py*sy+pz*sz)*radius-bend,beyond=(raw-t)*L
  const d=hypot(across,beyond)
  const za=data[k*4+3],zb=data[m*4+3],z0=za+(zb-za)*t
  const incise=3+(10+40*log10(drained/1000+1))*smooth(0,400,z0-level)
  const water=max(level,z0-incise)
  const width=1.2*sqrt(drained),plain=6*width+150
  const off=max(0,d-.5*width)
  const floor_=water+.01*min(off,plain)+wall*max(0,off-plain)
  const cap=40+90*log10(drained)
  const depth=min(cap,max(0,ground-floor_))
  if(depth>cut.depth)cut.depth=depth
  const bank=1.68*(d-.5*width)/plain
  if(bank<cut.bank){cut.bank=bank;cut.distance=d;cut.width=width}
 }
 return cut
}
// The share of a pixel that is water: the part of a footprint `footprint`
// metres across, centred `distance` metres from a channel's centre line,
// that lies between banks `width` metres apart. One when the pixel is inside
// the river, width/footprint when the river is inside the pixel, and across
// a row of pixels it adds to the width exactly.
export function channelCover(distance,width,footprint){
 const F=max(footprint,.001),d=abs(distance)
 return min(1,max(0,(min(d+.5*F,.5*width)-max(d-.5*F,-.5*width))/F))
}
function smooth(a,b,x){const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
const fx=v=>{const s=String(Math.fround(v));return /[.e]/.test(s)?s:s+'.'}
// The shader's twin of drainageCut, reading the table from uDEM.
// Returns x: depth (metres), y: bank, and of the reach whose bank is nearest
// z: metres to its centre line, w: its width in metres (0 with no reach).
export const drainageGLSL=/* glsl */`
const int trDrainFace=${DRAIN_FACE};
const mat3 trDrainFrames[6]=mat3[6](${FACES.map(F=>'mat3('+F.map(a=>a.map(fx).join(',')).join(',')+')').join(',')});
vec3 trDrainDirection(int f,float a,float b){
  mat3 F=trDrainFrames[f];
  return normalize(F[0]+F[1]*tan(a*${fx(Q)})+F[2]*tan(b*${fx(Q)}));
}
ivec3 trDrainCell(vec3 d){
  vec3 m=abs(d);
  int f=m.x>=m.y&&m.x>=m.z?(d.x>0.?0:1):m.y>=m.z?(d.y>0.?2:3):(d.z>0.?4:5);
  mat3 F=trDrainFrames[f];
  float n=dot(d,F[0]);
  vec2 ab=atan(vec2(dot(d,F[1]),dot(d,F[2]))/n)/${fx(Q)};
  ivec2 c=clamp(ivec2(floor((ab+1.)*.5*float(trDrainFace))),0,trDrainFace-1);
  return ivec3(f,c);
}
ivec3 trDrainStep(ivec3 c,ivec2 s){
  vec2 ab=(vec2(c.yz+s)+.5)/float(trDrainFace)*2.-1.;
  return trDrainCell(trDrainDirection(c.x,ab.x,ab.y));
}
ivec2 trDrainTexel(ivec3 c){return ivec2((c.x%3)*trDrainFace+c.y,(c.x>=3?trDrainFace:0)+c.z);}
vec3 trDrainNode(ivec3 c,vec4 t){
  mat3 F=trDrainFrames[c.x];
  return normalize(F[0]+F[1]*t.x+F[2]*t.z);
}
const ivec2 trDrainSteps[8]=ivec2[8](${DRAIN_STEPS.map(s=>'ivec2('+s.join(',')+')').join(',')});
float trChannelCover(float distance,float width,float footprint){
  float F=max(footprint,.001),d=abs(distance);
  return clamp((min(d+.5*F,.5*width)-max(d-.5*F,-.5*width))/F,0.,1.);
}
vec4 trDrainage(vec3 n,float ground,float radius,float level,float rise){
  ivec3 cell=trDrainCell(n);
  float area=pow(${fx(PI*.5)}*radius/1000./float(trDrainFace),2.);
  float wall=.16+.27*rise,depth=0.,bank=4.;
  vec2 channel=vec2(0.);
  for(int s=-1;s<8;s++){
    ivec3 c=s<0?cell:trDrainStep(cell,trDrainSteps[s]);
    vec4 a=texelFetch(uDEM,trDrainTexel(c),0);
    int to=int(a.y/256.);
    if(to==0)continue;
    float drained=exp2(mod(a.y,256.)/4.)*area;
    ivec3 rc=trDrainStep(c,trDrainSteps[to-1]);
    vec4 b=texelFetch(uDEM,trDrainTexel(rc),0);
    vec3 P=trDrainNode(c,a),E=trDrainNode(rc,b)-P,p=n-P;
    float raw=dot(p,E)/dot(E,E),t=clamp(raw,0.,1.),L=length(E)*radius;
    vec3 side=normalize(cross(P,E));
    float bend=L*t*(1.-t)*(.5*(2.*fract(a.x*997.)-1.)+.25*sin(${fx(2*PI)}*(2.*t+fract(a.z*991.))));
    float d=length(vec2(dot(p,side)*radius-bend,(raw-t)*L));
    float z0=mix(a.w,b.w,t);
    float incise=3.+(10.+40.*log(drained/1000.+1.)/log(10.))*smoothstep(0.,400.,z0-level);
    float water=max(level,z0-incise);
    float width=1.2*sqrt(drained),plain=6.*width+150.;
    float off=max(0.,d-.5*width);
    float floor_=water+.01*min(off,plain)+wall*max(0.,off-plain);
    float cap=40.+90.*log(drained)/log(10.);
    depth=max(depth,min(cap,max(0.,ground-floor_)));
    float edge=1.68*(d-.5*width)/plain;
    if(edge<bank){bank=edge;channel=vec2(d,width);}
  }
  return vec4(depth,bank,channel);
}
`
