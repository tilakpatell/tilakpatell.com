// Relief: ground detail from 6 km down to 0.75 m, the same function at every
// distance. Astra's far field stops at a 345 m octave of 9 m and damps even
// that on low ground, so from 100 m up a plain is featureless to the
// horizon. This adds fourteen octaves, each half the last, anchored to the
// world in metres.
//
// What must hold (see docs/elevate, corrections to change 1):
// - The lattice is interpolated by hand from four texel fetches, with its
//   own analytic gradient: a hardware-filtered read is quantised to 1/256 of
//   a cell and gives grooves, not slopes.
// - Float32 cannot place a metre lattice on a planet. Each octave's lattice
//   position at the camera is computed in doubles on the CPU (reliefPhase)
//   and the shader adds the camera-relative offset.
// - Most land is nearly flat, so the amount of detail is set by the kind of
//   ground and the region, not by slope.
// - One function for every quality level and every player: a level may draw
//   fewer octaves (those under a pixel), never different ones.
//
// The octave sum with a weight carried from octave to octave follows the
// weighted-strength fractal of FastNoise2 (MIT; see CREDITS.md).
const {floor,abs,min,max,sqrt,PI}=Math
export const RELIEF_OCTAVES=14
export const RELIEF_TOP=6144
// Amplitude per octave. Down to 100 m it falls slowly (0.82 a halving:
// plains are flat at 6 km and rolling at 100 m, so slope grows as the scale
// shrinks); under 100 m it falls as 0.6, a little slower than the
// wavelength, so the ground is self-similar but never rougher at a metre
// than at ten.
export const RELIEF_GAIN=.82
export const RELIEF_FINE_GAIN=.6
// How strongly an octave's low ground quiets the finer octaves: valley
// floors stay smooth, slopes and crests carry the detail.
export const RELIEF_WEIGHT=.45
// No detail stands higher than this many times its 6 km amplitude.
export const RELIEF_BOUND=4.6
// A rotation applied between octaves so lattice axes never line up:
// 0.83 rad about (0.48, 0.60, 0.64).
function rotation(){
 const [x,y,z]=[.48,.6,.64],c=Math.cos(.83),s=Math.sin(.83),t=1-c
 return [t*x*x+c,t*x*y-s*z,t*x*z+s*y, t*x*y+s*z,t*y*y+c,t*y*z-s*x, t*x*z-s*y,t*y*z+s*x,t*z*z+c].map(v=>Math.fround(v))
}
export const RELIEF_ROT=rotation()
const R=RELIEF_ROT
const turn=(p,o)=>{
 const x=p[0],y=p[1],z=p[2]
 o[0]=R[0]*x+R[1]*y+R[2]*z;o[1]=R[3]*x+R[4]*y+R[5]*z;o[2]=R[6]*x+R[7]*y+R[8]*z
}
// Lattice position of each octave at a world point (metres), modulo the
// lattice's 512-cell period. Computed in doubles, and centred on zero
// (-256..256) before it becomes the shader's floats: a float carries twice
// the fraction of a cell at 128 that it does at 384, and the lattice reads
// the same a whole period away.
export function reliefPhase(x,y,z,out=new Float32Array(RELIEF_OCTAVES*3)){
 const p=[x/RELIEF_TOP,y/RELIEF_TOP,z/RELIEF_TOP],q=[0,0,0]
 for(let k=0;k<RELIEF_OCTAVES;k++){
  for(let j=0;j<3;j++)out[k*3+j]=p[j]-512*floor(p[j]/512+.5)
  turn(p,q);p[0]=2*q[0];p[1]=2*q[1];p[2]=2*q[2]
 }
 return out
}
// Value noise with its gradient. lattice(i,j) is the red channel of the
// terrain noise texture, 0..1; the third axis walks the texture by (37,17).
const cell={v:0,x:0,y:0,z:0,c:new Float64Array(8),f:[0,0,0],u:[0,0,0]}
function noise(px,py,pz,lattice){
 const ix=floor(px),iy=floor(py),iz=floor(pz),fx=px-ix,fy=py-iy,fz=pz-iz
 const ux=fx*fx*(3-2*fx),uy=fy*fy*(3-2*fy),uz=fz*fz*(3-2*fz)
 const a=ix+37*iz,b=iy+17*iz
 const c000=lattice(a,b),c100=lattice(a+1,b),c010=lattice(a,b+1),c110=lattice(a+1,b+1)
 const c001=lattice(a+37,b+17),c101=lattice(a+38,b+17),c011=lattice(a+37,b+18),c111=lattice(a+38,b+18)
 const x00=c000+(c100-c000)*ux,x10=c010+(c110-c010)*ux,x01=c001+(c101-c001)*ux,x11=c011+(c111-c011)*ux
 const y0=x00+(x10-x00)*uy,y1=x01+(x11-x01)*uy
 cell.v=2*(y0+(y1-y0)*uz)-1
 const c=cell.c;c[0]=c000;c[1]=c100;c[2]=c010;c[3]=c110;c[4]=c001;c[5]=c101;c[6]=c011;c[7]=c111
 cell.f[0]=fx;cell.f[1]=fy;cell.f[2]=fz;cell.u[0]=ux;cell.u[1]=uy;cell.u[2]=uz
 const dx0=(c100-c000)+(c110-c010-c100+c000)*uy,dx1=(c101-c001)+(c111-c011-c101+c001)*uy
 cell.x=2*(dx0+(dx1-dx0)*uz)*6*fx*(1-fx)
 cell.y=2*((x10-x00)+(x11-x01-x10+x00)*uz)*6*fy*(1-fy)
 cell.z=2*(y1-y0)*6*fz*(1-fz)
 return cell
}
// The ground's character at a point: all the detail needs to know.
//  amp     metres of the 6 km octave (each finer one RELIEF_GAIN of the last)
//  crease  +1 creased valleys between round hills (stream-cut lowland),
//          0 rolling ground, -1 sharp ridges with smooth valleys (mountain)
//  fine    multiplies the octaves under 100 m: bare rock is rough at a
//          metre, soil and sand are smooth
// Plains carry 6 to 50 m at the 6 km octave by province, uplands up to
// 140 m, and mountains 70 m more with the crease turned to ridges.
export function reliefCharacter(kind,z,mountain,region){
 // z: height over the relief unit (0 sea level .. 1), mountain 0..1,
 // region: a slow noise in -1..1 that makes provinces of plain and hill.
 const province=.3+2.3*smooth(-.45,.55,region)
 if(kind===1){
  const shore=smooth(0,.012,z),up=smooth(.03,.16,z)
  return {amp:shore*(province*(42+60*up)+140*mountain),crease:.75-1.6*smooth(.15,.75,mountain),fine:1-.25*mountain}
 }
 if(kind===2)return {amp:province*26+60*mountain,crease:.35-1.1*mountain,fine:.8+.6*mountain}
 if(kind===6)return {amp:province*11+26*mountain,crease:-.55,fine:.55}
 return {amp:province*15+34*mountain,crease:.05-.6*mountain,fine:.85}
}
const smooth=(a,b,x)=>{const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
// Height (metres) of the detail at a point given as per-octave lattice
// positions (reliefPhase of the point).
// footprint: metres a pixel covers there; octaves under two pixels fade.
// tolerance: octaves whose amplitude is under it are not worth a march step.
//
// Three things make the sum read as worn land and not as lumps:
// - the crease turns each octave into stream-cut valleys or sharp ridges;
// - slopes already built quiet the finer octaves (1/(1+E*D.D), with D the
//   running sum of octave gradients), so steep faces are swept smooth and
//   detail gathers on crests and benches, as on eroded ground;
// - each octave is read a little downslope of the last (a warp by D), which
//   pulls round forms into spurs and gullies that run with the fall.
// A coarser octave never depends on a finer one, so dropping the octaves
// under a pixel does not move the ones that are drawn.
export const RELIEF_WARP=.16
// Gullies: where the ground already slopes, an octave becomes ribs and
// gullies that run with the fall. Each lattice corner carries a plane wave
// across the slope with its own phase (the corner's lattice value); the
// eight are blended like the noise, so runs break and fork where phases
// disagree. Stripes a cell: RELIEF_RILLS. This is the published idea of
// gradient-aligned erosion noise, written here from scratch.
export const RELIEF_RILLS=1.7
// A gully octave is this deep beside a plain octave of the same scale.
export const RELIEF_RILL_DEPTH=.3
const TAU=2*PI
export function reliefAt(phase,lattice,character,up,footprint=0,tolerance=0){
 const {amp,crease,fine}=character
 const flat=1-abs(crease),vmin=-1+max(crease,0),span=2-abs(crease),wear=.12+.34*min(1,max(0,-crease))
 let h=0,weight=1,a=amp,wave=RELIEF_TOP,dx=0,dy=0,dz=0,ux=up[0],uy=up[1],uz=up[2]
 for(let k=0;k<RELIEF_OCTAVES;k++){
  const see=1-smooth(.5*wave,1.1*wave,2*footprint)
  if(see<=0||a<tolerance)break
  const n=noise(phase[k*3]+RELIEF_WARP*dx,phase[k*3+1]+RELIEF_WARP*dy,phase[k*3+2]+RELIEF_WARP*dz,lattice)
  // A crease with a rounded bed, so the gradient has no jump across it.
  const fold=sqrt(n.v*n.v+.0064)
  let v=flat*n.v+crease*fold
  const dv=flat+crease*n.v/fold
  // The fall line: the running gradient without its vertical part.
  const dn=dx*ux+dy*uy+dz*uz,tx=dx-dn*ux,ty=dy-dn*uy,tz=dz-dn*uz,fall=sqrt(tx*tx+ty*ty+tz*tz)
  const gate=k>0?smooth(.5,1.6,fall):0
  if(gate>0){
   // Across the slope: up x fall.
   const sx=(uy*tz-uz*ty)/fall,sy=(uz*tx-ux*tz)/fall,sz=(ux*ty-uy*tx)/fall
   const along=TAU*RELIEF_RILLS*(n.f[0]*sx+n.f[1]*sy+n.f[2]*sz),c=n.c
   let sum=0
   for(let j=0;j<8;j++){
    const cx=j&1,cy=(j>>1)&1,cz=j>>2
    const w=(cx?n.u[0]:1-n.u[0])*(cy?n.u[1]:1-n.u[1])*(cz?n.u[2]:1-n.u[2])
    sum+=w*Math.cos(along-TAU*RELIEF_RILLS*(cx*sx+cy*sy+cz*sz)+TAU*c[j])
   }
   // Gully lines where the wave crosses zero; round ribs between.
   v+=gate*(RELIEF_RILL_DEPTH*(1.6*sqrt(sum*sum+.0036)-.75)-.5*v)
  }
  h+=a*weight*see*(wave<100?fine:1)*v/(1+wear*(dx*dx+dy*dy+dz*dz))
  weight*=1-RELIEF_WEIGHT+RELIEF_WEIGHT*min(1,max(0,1.5*(v-vmin)/span))
  // Add this octave's gradient and turn the sum into the next frame.
  const gx=dx+dv*n.x,gy=dy+dv*n.y,gz=dz+dv*n.z
  dx=R[0]*gx+R[1]*gy+R[2]*gz;dy=R[3]*gx+R[4]*gy+R[5]*gz;dz=R[6]*gx+R[7]*gy+R[8]*gz
  const vx=R[0]*ux+R[1]*uy+R[2]*uz,vy=R[3]*ux+R[4]*uy+R[5]*uz,vz=R[6]*ux+R[7]*uy+R[8]*uz
  ux=vx;uy=vy;uz=vz
  a*=wave>100?RELIEF_GAIN:RELIEF_FINE_GAIN;wave*=.5
 }
 return h
}
const f=v=>{const s=String(Math.fround(v));return /[.e]/.test(s)?s:s+'.'}
export const reliefGLSL=/* glsl */`
uniform vec3 uReliefPhase[${RELIEF_OCTAVES}];
// The character and the detail height (metres) at the point under the eye,
// and the angle one pixel covers.
uniform vec3 uReliefCharacter;
uniform float uReliefGround,uReliefPixel;
const mat3 trReliefTurn=mat3(${[0,3,6,1,4,7,2,5,8].map(i=>f(R[i])).join(',')});
// Value noise and its gradient from four fetches, interpolated in full
// shader precision. xyz: gradient, w: value in -1..1. lo and hi: the eight
// corner values (lo: z slice 0 at (0,0),(1,0),(0,1),(1,1); hi: slice 1).
vec4 trReliefNoise(vec3 p,out vec4 lo,out vec4 hi){
  vec3 i=floor(p),f=p-i;
  vec3 u=f*f*(3.-2.*f);
  ivec2 t=ivec2(i.xy)+ivec2(37,17)*int(i.z);
  vec2 a=texelFetch(uTerrainNoise,t&511,0).rg;
  vec2 b=texelFetch(uTerrainNoise,(t+ivec2(1,0))&511,0).rg;
  vec2 c=texelFetch(uTerrainNoise,(t+ivec2(0,1))&511,0).rg;
  vec2 d=texelFetch(uTerrainNoise,(t+ivec2(1,1))&511,0).rg;
  lo=vec4(a.x,b.x,c.x,d.x);hi=vec4(a.y,b.y,c.y,d.y);
  vec2 x0=mix(a,b,u.x),x1=mix(c,d,u.x);
  vec2 y=mix(x0,x1,u.y);
  vec2 dx=mix(b-a,d-c,u.y);
  return vec4(2.*mix(dx.x,dx.y,u.z)*6.*f.x*(1.-f.x),
              2.*mix(x1.x-x0.x,x1.y-x0.y,u.z)*6.*f.y*(1.-f.y),
              2.*(y.y-y.x)*6.*f.z*(1.-f.z),
              2.*mix(y.x,y.y,u.z)-1.);
}
// character: x amp (metres at the 6 km octave), y crease, z fine.
// rel: metres from the datum point under the eye to the point's.
// up: the planet's outward normal there.
// Returns the detail's height in metres; the same sum as reliefAt.
float trReliefDetail(vec3 rel,vec3 up,vec3 character,float footprint,float tolerance){
  float amp=character.x,crease=character.y;
  float flatness=1.-abs(crease),vmin=-1.+max(crease,0.),span=2.-abs(crease),wear=.12+.34*clamp(-crease,0.,1.);
  float weight=1.,a=amp,wave=${f(RELIEF_TOP)},h=0.;
  const float rill=${f(2*PI*RELIEF_RILLS)};
  vec3 r=rel/wave,D=vec3(0.);
  vec4 lo,hi;
  for(int k=0;k<${RELIEF_OCTAVES};k++){
    float see=1.-smoothstep(.5*wave,1.1*wave,2.*footprint);
    if(see<=0.||a<tolerance)break;
    vec3 p=uReliefPhase[k]+r+${f(RELIEF_WARP)}*D;
    vec4 n=trReliefNoise(p,lo,hi);
    float fold=sqrt(n.w*n.w+.0064),v=flatness*n.w+crease*fold,dv=flatness+crease*n.w/fold;
    vec3 T=D-dot(D,up)*up;
    float fall=length(T),gate=k>0?smoothstep(.5,1.6,fall):0.;
    if(gate>0.){
      // Gullies across the fall line: a plane wave from each corner.
      vec3 s=cross(up,T)/fall,f=fract(p),u=f*f*(3.-2.*f);
      float along=rill*dot(f,s);
      vec4 x=vec4(0.,s.x,s.y,s.x+s.y)*rill;
      vec4 c0=cos(along-x+${f(2*PI)}*lo),c1=cos(along-x-rill*s.z+${f(2*PI)}*hi);
      vec4 wx=vec4(1.-u.x,u.x,1.-u.x,u.x)*vec4(1.-u.y,1.-u.y,u.y,u.y);
      float sum=dot(wx,c0)*(1.-u.z)+dot(wx,c1)*u.z;
      v+=gate*(${f(RELIEF_RILL_DEPTH)}*(1.6*sqrt(sum*sum+.0036)-.75)-.5*v);
    }
    h+=a*weight*see*(wave<100.?character.z:1.)*v/(1.+wear*dot(D,D));
    weight*=${f(1-RELIEF_WEIGHT)}+${f(RELIEF_WEIGHT)}*clamp(1.5*(v-vmin)/span,0.,1.);
    D=trReliefTurn*(D+dv*n.xyz);
    up=trReliefTurn*up;
    a*=wave>100.?${f(RELIEF_GAIN)}:${f(RELIEF_FINE_GAIN)};wave*=.5;
    r=2.*(trReliefTurn*r);
  }
  return h;
}
// The slope of the detail at rel, metres per metre, tangent to up: three
// sums a reach apart. The cover and weather passes read the ground's slope
// here; its CPU twin is reliefSlope in terrain.js.
vec3 trReliefSlope(vec3 rel,vec3 up,vec3 character,float footprint){
  vec3 east=normalize(cross(up,vec3(.31,.82,.48))),north=cross(up,east);
  float reach=max(.12,.75*footprint);
  float centre=trReliefDetail(rel,up,character,footprint,0.);
  return (east*(trReliefDetail(rel+east*reach,up,character,footprint,0.)-centre)+north*(trReliefDetail(rel+north*reach,up,character,footprint,0.)-centre))/reach;
}
// The same rule as reliefCharacter on the CPU.
vec3 trReliefCharacter(float kind,float z,float mountain,float region){
  float province=.3+2.3*smoothstep(-.45,.55,region);
  if(kind==1.){
    float shore=smoothstep(0.,.012,z),up=smoothstep(.03,.16,z);
    return vec3(shore*(province*(42.+60.*up)+140.*mountain),.75-1.6*smoothstep(.15,.75,mountain),1.-.25*mountain);
  }
  if(kind==2.)return vec3(province*26.+60.*mountain,.35-1.1*mountain,.8+.6*mountain);
  if(kind==6.)return vec3(province*11.+26.*mountain,-.55,.55);
  return vec3(province*15.+34.*mountain,.05-.6*mountain,.85);
}
`
