// Strata: layered rock on a dry world, cut into mesas, benches and canyons. Part of the 'landforms'
// elevation (landforms.js says which worlds carry it: formsOf's strata), laid over the relief like the
// dunes and the craters, the same sum on the CPU (strataAt) and in the shader (trStrata).
//
// Flat-lying beds wear back from their edges: a hard bed stands as a cliff, the soft one under it as a
// slope of its own waste, and what is left between two canyons is a mesa, then a butte. So the land is
// a staircase of the beds, and where each step stands is a contour of how far the land has been worn
// down. That is a slow field here (six octaves of value noise from hashed lattice corners, 6 km cells
// down to 192 m, each 0.62 of the last, so a contour is embayed and leaves outliers), and each bed's step
// is drawn at a contour of it:
//  - the distance to a contour, in metres, is the field less the contour's value over the field's own
//    gradient along the ground, so a cliff is as wide on a gentle part of the field as on a steep one;
//  - a step is a cliff over that distance (STRATA_CLIFF of its height, steeper than 60 degrees in the
//    middle) on a talus apron (the rest, at the angle waste rests at);
//  - the steps below the plain are canyons, those above it mesas, and the plain between is the old
//    surface.
// A corner's 32 random bits, as landforms.js's hashCorner (the lattice wraps at 512 cells): written again
// here so landforms.js can import this module for its bound and its shader text.
function hashCorner(x,y,z,seed){
 let h=Math.imul(x&511,73856093)^Math.imul(y&511,19349663)^Math.imul(z&511,83492791)^seed
 h^=h>>>16;h=Math.imul(h,0x7feb352d);h^=h>>>15;h=Math.imul(h,0x846ca68b);h^=h>>>16
 return h>>>0
}
const {floor,sqrt,min,max,hypot}=Math
const TOP=6144
const smooth=(a,b,x)=>{const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
// The beds: [the field's contour a step stands at, the step's height in metres], lowest first. The
// plain is between the last canyon and the first mesa.
export const STRATA_BEDS=[[-.42,150],[-.2,130],[.1,110],[.3,90],[.5,130]]
// How many of the beds are canyons: their heights lie under the plain.
export const STRATA_CANYONS=2
// The share of a step that is cliff, the cliff's half-width over its height, the apron's length over its
// own height (2.3: its steepest point lies at 33 degrees, the angle waste rests at).
export const STRATA_CLIFF=.62,STRATA_STEEP=.28,STRATA_APRON=2.3
// Octaves of the field (the relief's lattices 0..STRATA_OCTAVES-1) and each one's weight beside the last.
export const STRATA_OCTAVES=6,STRATA_GAIN=.62
// The field's gradient is never taken as less than this (a metre of the field's change): on a flat part
// of the field a cliff widens rather than the distance running away.
export const STRATA_FLAT=1.2e-4
// The plateau lands: where a second slow field (the top lattice) is over this, rising over the edge. Outside
// them the first field is drawn in to nothing, so its contours close: a land of mesas ends in buttes,
// and no cliff fades out along its run.
export const STRATA_LAND=[-.15,.2]
// The depth of the canyons under the plain, and the mesas' height over it, metres.
export const strataDepth=()=>STRATA_BEDS.slice(0,STRATA_CANYONS).reduce((n,b)=>n+b[1],0)
export const strataBound=()=>STRATA_BEDS.slice(STRATA_CANYONS).reduce((n,b)=>n+b[1],0)
// One bed's step at d metres past its contour (negative below it), 0..height.
export function bedStep(d,height){
 const w=STRATA_STEEP*STRATA_CLIFF*height,apron=STRATA_APRON*(1-STRATA_CLIFF)*height
 return height*(STRATA_CLIFF*smooth(-w,w,d)+(1-STRATA_CLIFF)*smooth(-w-apron,-w,d))
}
// The relief's turn (relief.js), applied between octaves.
function rotation(){
 const [x,y,z]=[.48,.6,.64],c=Math.cos(.83),s=Math.sin(.83),t=1-c
 return [t*x*x+c,t*x*y-s*z,t*x*z+s*y, t*x*y+s*z,t*y*y+c,t*y*z-s*x, t*x*z-s*y,t*y*z+s*x,t*z*z+c].map(v=>Math.fround(v))
}
const R=rotation()
const octaveSeed=(seed,k)=>(seed+Math.imul(k,1664525))|0
// Value noise from hashed corners with its gradient (lattice units): out = [value in -1..1, d/dx, d/dy, d/dz].
const corners=new Float64Array(8)
export function hashNoise(px,py,pz,seed,out){
 const ix=floor(px),iy=floor(py),iz=floor(pz),fx=px-ix,fy=py-iy,fz=pz-iz
 for(let j=0;j<8;j++)corners[j]=2*(hashCorner(ix+(j&1),iy+((j>>1)&1),iz+(j>>2),seed)>>>16)/65535-1
 const ux=fx*fx*(3-2*fx),uy=fy*fy*(3-2*fy),uz=fz*fz*(3-2*fz),c=corners
 const x00=c[0]+(c[1]-c[0])*ux,x10=c[2]+(c[3]-c[2])*ux,x01=c[4]+(c[5]-c[4])*ux,x11=c[6]+(c[7]-c[6])*ux
 const y0=x00+(x10-x00)*uy,y1=x01+(x11-x01)*uy
 out[0]=y0+(y1-y0)*uz
 const dx0=(c[1]-c[0])+(c[3]-c[2]-c[1]+c[0])*uy,dx1=(c[5]-c[4])+(c[7]-c[6]-c[5]+c[4])*uy
 out[1]=(dx0+(dx1-dx0)*uz)*6*fx*(1-fx)
 out[2]=((x10-x00)+(x11-x01-x10+x00)*uz)*6*fy*(1-fy)
 out[3]=(y1-y0)*6*fz*(1-fz)
 return out
}
const cell=[0,0,0,0]
// The strata's height in metres at a point (the relief's per-octave lattice positions) on ground whose
// outward normal is up, for a world's share of layered land (0..1) and its hash seed.
//  marks  if given, takes cliff (0..1: on a bed's cliff) and bed (the field's value there: what the
//         drawing bands the cliff's colour by, so a band runs level along a wall)
export function strataAt(phase,up,share,seed,marks=null){
 if(marks)marks.cliff=marks.bed=0
 if(!(share>0))return 0
 // The world's axes in each octave's frame, to bring an octave's gradient back to the world's.
 let ax=[1,0,0],ay=[0,1,0],az=[0,0,1],n=0,gx=0,gy=0,gz=0,weight=1,total=0,land=0,wave=TOP
 for(let k=0;k<STRATA_OCTAVES;k++){
  hashNoise(phase[k*3],phase[k*3+1],phase[k*3+2],octaveSeed(seed,211+k),cell)
  n+=weight*cell[0];total+=weight
  const s=weight/wave
  gx+=s*(cell[1]*ax[0]+cell[2]*ax[1]+cell[3]*ax[2])
  gy+=s*(cell[1]*ay[0]+cell[2]*ay[1]+cell[3]*ay[2])
  gz+=s*(cell[1]*az[0]+cell[2]*az[1]+cell[3]*az[2])
  if(k===0){hashNoise(phase[0],phase[1],phase[2],octaveSeed(seed,223),cell);land=share*smooth(STRATA_LAND[0],STRATA_LAND[1],cell[0])}
  for(const a of [ax,ay,az]){
   const x=R[0]*a[0]+R[1]*a[1]+R[2]*a[2],y=R[3]*a[0]+R[4]*a[1]+R[5]*a[2],z=R[6]*a[0]+R[7]*a[1]+R[8]*a[2]
   a[0]=x;a[1]=y;a[2]=z
  }
  weight*=STRATA_GAIN;wave*=.5
 }
 if(land<=0)return 0
 n*=land/total;gx*=land/total;gy*=land/total;gz*=land/total
 const lift=gx*up[0]+gy*up[1]+gz*up[2],grade=max(STRATA_FLAT,hypot(gx-lift*up[0],gy-lift*up[1],gz-lift*up[2]))
 let h=-strataDepth(),cliff=0
 for(const [contour,height] of STRATA_BEDS){
  const d=(n-contour)/grade
  h+=bedStep(d,height)
  if(marks){const w=STRATA_STEEP*STRATA_CLIFF*height;cliff=max(cliff,1-smooth(.6*w,1.4*w,Math.abs(d)))}
 }
 if(marks){marks.cliff=cliff;marks.bed=n}
 return h
}
const f=v=>{const s=String(Math.fround(v));return /[.e]/.test(s)?s:s+'.'}
// The shader twin. It reads uReliefPhase, trReliefTurn (relief.js) and trFormHash (landforms.js), which
// it is placed after.
export const strataGLSL=/* glsl */`
// The world's share of layered land, 0..1 (landforms.js's formsOf).
uniform float uStrata;
vec4 trHashNoise(vec3 p,uint seed){
  vec3 i=floor(p),fr=p-i,u=fr*fr*(3.-2.*fr);
  ivec3 c=ivec3(i);
  float c0=2.*float(trFormHash(c,seed)>>16)/65535.-1.,c1=2.*float(trFormHash(c+ivec3(1,0,0),seed)>>16)/65535.-1.;
  float c2=2.*float(trFormHash(c+ivec3(0,1,0),seed)>>16)/65535.-1.,c3=2.*float(trFormHash(c+ivec3(1,1,0),seed)>>16)/65535.-1.;
  float c4=2.*float(trFormHash(c+ivec3(0,0,1),seed)>>16)/65535.-1.,c5=2.*float(trFormHash(c+ivec3(1,0,1),seed)>>16)/65535.-1.;
  float c6=2.*float(trFormHash(c+ivec3(0,1,1),seed)>>16)/65535.-1.,c7=2.*float(trFormHash(c+ivec3(1,1,1),seed)>>16)/65535.-1.;
  float x00=mix(c0,c1,u.x),x10=mix(c2,c3,u.x),x01=mix(c4,c5,u.x),x11=mix(c6,c7,u.x);
  float y0=mix(x00,x10,u.y),y1=mix(x01,x11,u.y);
  float dx0=(c1-c0)+(c3-c2-c1+c0)*u.y,dx1=(c5-c4)+(c7-c6-c5+c4)*u.y;
  return vec4(mix(dx0,dx1,u.z)*6.*fr.x*(1.-fr.x),((x10-x00)+(x11-x01-x10+x00)*u.z)*6.*fr.y*(1.-fr.y),(y1-y0)*6.*fr.z*(1.-fr.z),mix(y0,y1,u.z));
}
float trBedStep(float d,float height){
  float w=${f(STRATA_STEEP*STRATA_CLIFF)}*height,apron=${f(STRATA_APRON*(1-STRATA_CLIFF))}*height;
  return height*(${f(STRATA_CLIFF)}*smoothstep(-w,w,d)+${f(1-STRATA_CLIFF)}*smoothstep(-w-apron,-w,d));
}
// rel and up as trReliefDetail takes them. marks: x on a bed's cliff (0..1), y the field's value there.
// The same sum as strataAt.
float trStrata(vec3 rel,vec3 up,out vec2 marks){
  marks=vec2(0.);
  if(uStrata<=0.)return 0.;
  uint world=uint(uLandform.z);
  vec3 r=rel/${f(TOP)},g=vec3(0.);
  mat3 frame=mat3(1.);
  float n=0.,weight=1.,total=0.,land=0.,wave=${f(TOP)};
  for(int k=0;k<${STRATA_OCTAVES};k++){
    vec3 p=uReliefPhase[k]+r;
    vec4 v=trHashNoise(p,world+uint(${211}+k)*1664525u);
    n+=weight*v.w;total+=weight;
    // frame's columns are the world's axes in this octave's frame: the gradient back in the world's.
    g+=(weight/wave)*(v.xyz*frame);
    if(k==0)land=uStrata*smoothstep(${f(STRATA_LAND[0])},${f(STRATA_LAND[1])},trHashNoise(p,world+223u*1664525u).w);
    frame=trReliefTurn*frame;
    r=2.*(trReliefTurn*r);weight*=${f(STRATA_GAIN)};wave*=.5;
  }
  if(land<=0.)return 0.;
  n*=land/total;g*=land/total;
  float grade=max(${f(STRATA_FLAT)},length(g-dot(g,up)*up)),h=${f(-strataDepth())},cliff=0.;
${STRATA_BEDS.map(([contour,height])=>`  {float d=(n-(${f(contour)}))/grade,w=${f(STRATA_STEEP*STRATA_CLIFF*height)};h+=trBedStep(d,${f(height)});cliff=max(cliff,1.-smoothstep(.6*w,1.4*w,abs(d)));}
`).join('')}  marks=vec2(cliff,n);
  return h;
}
float trStrataBound(){return uStrata>0.?${f(strataBound())}:0.;}
`
