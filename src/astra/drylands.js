// Drylands: what a dry world's ground carries beside its dunes, behind the 'landforms' elevation
// (landforms.js's formsOf reads it), and the one form laid here: dry lakes.
//
// - Its share of layered rock, cut into mesas, buttes and canyons. The forms themselves are strata.js's:
//   flat-lying beds that wear back from their edges, each step a cliff over an apron of its own waste,
//   placed at a contour of a slow field by its distance in metres. (A first version here laid the relief's
//   own coarse height as a staircase of beds; compared old against new on 2026-12-16, its cliffs came out
//   comb-toothed where the relief's gully ribs met a bed, and strata.js's were kept:
//   docs/superpowers/landed/orbit-planets/2026-12-16-astras-strata-replaces-the-bedded-staircase.md.)
// - Playas. In the low provinces of a dry world the coarse ground's hollows fill with silt and salt to a
//   flat floor (Badwater, Bonneville): under a level set by the relief's amplitude the ground is held
//   flat, joined to the slopes round it by a smooth maximum. Only the relief's octaves of 100 m and up
//   are filled; the finer ones lie on the floor as they lie elsewhere.
//
// Nothing here reads a texture: corners are hashed as landforms.js hashes them (exact in JavaScript and in
// GLSL ES 3). A world without dry lakes (playa 0) is not touched, to the bit.
// A corner's 32 random bits, as landforms.js's hashCorner (the lattice wraps at 512 cells): written again
// here so the two modules do not import each other.
function hashCorner(x,y,z,seed){
 let h=Math.imul(x&511,73856093)^Math.imul(y&511,19349663)^Math.imul(z&511,83492791)^seed
 h^=h>>>16;h=Math.imul(h,0x7feb352d);h^=h>>>15;h=Math.imul(h,0x846ca68b);h^=h>>>16
 return h>>>0
}
const {floor,min,max}=Math
const smooth=(a,b,x)=>{const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
// The octave under which the relief is left as it is (metres of a lattice cell): the playas fill the coarse sum.
export const STRATA_FINE=100
// Playas: hollows deeper than this share of the relief's 6 km amplitude are filled flat; the join's width (metres).
export const PLAYA_LEVEL=.55,PLAYA_JOIN=6
// The playas' province rises over this much of the slow field, either side of 1 less the world's share.
export const PLAYA_EDGE=.1
// Low ground only: the relief's 6 km amplitude over which dry lakes fade (metres).
export const PLAYA_AMP=[30,60]
const SEED_PLAYA=239
const octaveSeed=(seed,k)=>(seed+Math.imul(k,1664525))|0
// A blended hash at a lattice position (x, y, z): value noise in 0..1 from eight corners, smoothstep weights.
export function hashField(px,py,pz,seed){
 const ix=floor(px),iy=floor(py),iz=floor(pz),fx=px-ix,fy=py-iy,fz=pz-iz
 const u0=fx*fx*(3-2*fx),u1=fy*fy*(3-2*fy),u2=fz*fz*(3-2*fz)
 let v=0
 for(let j=0;j<8;j++){
  const cx=j&1,cy=(j>>1)&1,cz=j>>2
  v+=(cx?u0:1-u0)*(cy?u1:1-u1)*(cz?u2:1-u2)*((hashCorner(ix+cx,iy+cy,iz+cz,seed)>>>16)/65535)
 }
 return v
}
// What a dry world's ground carries, from what its height is asked with (formsOf reads it):
//  strata   the share of its ground that is layered rock cut into mesas and canyons (strata.js), 0..1;
//           none on a world under 2,000 km, whose thin air and little water leave its beds unworn
//  playa    the share of its low provinces that hold a dry lake floor, 0..1
//  rills    how strongly running water has cut the relief's gullies (relief.js), 0..1: a desert's floods
//           are rare, so its slopes carry a share of a wet world's gullies, not all of them (formsOf takes
//           this in place of the 1 it gives a world with a water cycle); none under 2,000 km, as before
//  yardang  the share of its bare low ground the wind has carved into yardangs, 0..1; none under 2,000 km
// Zeros on a world that is not a dry rocky world with air.
// A named world says its own (setWorldDrylands, by its seed, when its row is registered: module data, the
// same on every machine), as dunes.js's setWorldSand says its sand: a level plain of shelves and mesas
// with no dunes, say, is {strata:.9, playa:.3} here and a sand share of 0 there; it may give rills too.
const hash01=seed=>{const x=Math.sin(seed*12.9898+78.233)*43758.5453;return x-floor(x)}
// The share of a wet world's gullies a dry world's slopes carry: DRY_RILLS[0] to the sum, by its seed.
export const DRY_RILLS=[.15,.2]
const named=new Map()
export function setWorldDrylands(seed,style){
 const {strata,playa,rills=null}=style||{}
 for(const [name,v] of [['strata',strata],['playa',playa],...(rills===null?[]:[['rills',rills]])])
  if(!(v>=0&&v<=1))throw new Error(`drylands: a world's ${name} is 0 to 1`)
 named.set(seed,rills===null?{strata,playa}:{strata,playa,rills})
}
export function drylandsOf(kind,seed,radiusKm,climate){
 if(kind!==2||climate>1100||radiusKm<1000)return {strata:0,playa:0}
 const own=named.get(seed),rills=radiusKm<2000?0:DRY_RILLS[0]+DRY_RILLS[1]*hash01(seed+61.1),yardang=radiusKm<2000?0:.2+.5*hash01(seed+67.9)
 if(own)return {rills,yardang,...own}
 return {strata:radiusKm<2000?0:smooth(.2,.75,hash01(seed+17.3)),playa:.25+.5*hash01(seed+53.7),rills,yardang}
}
// The relief's coarse sum h (octaves of STRATA_FINE and up) with the world's dry lakes filled, metres.
//  phase  the relief's per-octave lattice positions (relief.js's reliefPhase)
//  amp    the relief's amplitude there, metres at its 6 km octave
// A playa only fills: the ground never stands higher than the relief's own bound for it.
export function drylandAt(h,phase,forms,amp){
 if(!forms||!(forms.playa>0))return h
 const lake=smooth(1-forms.playa-PLAYA_EDGE,1-forms.playa+PLAYA_EDGE,hashField(phase[0],phase[1],phase[2],octaveSeed(forms.seed,SEED_PLAYA)))*(1-smooth(PLAYA_AMP[0],PLAYA_AMP[1],amp))
 if(!(lake>0))return h
 const level=-PLAYA_LEVEL*amp,d=h-level,k=PLAYA_JOIN
 // a smooth maximum of the ground and the floor
 const held=d>k?h:d<-k?level:level+(d+k)*(d+k)/(4*k)
 return h+lake*(held-h)
}
// Yardangs: streamlined ridges the wind carves out of soft dry ground, parallel to the wind, in fields of
// hulls a few metres to tens of metres high and a few hundred metres long (Ward and Greeley 1984; Mars and
// the Lut desert). A train of ridges across the wind on the relief's 192 m lattice, two a cell (96 m apart),
// each wave's phase a lattice corner's so ridges run long and bend; a slower wave along the wind breaks them
// into hulls. They stand on bare low ground: none under a sand sea, none on rough or high ground.
//  YARDANG  [the relief's octave, ridges a cell, height (m), a ridge's half-width as a share of the spacing]
export const YARDANG=[5,2,8,.22],YARDANG_HULL=.5,YARDANG_WANDER=.1,YARDANG_FADE=[.1,.5]
const SEED_YARD=263
const TAU=2*Math.PI
// The relief's turn between octaves (relief.js's RELIEF_ROT), and the frame of octave k: the turn k times.
function turn(){
 const [x,y,z]=[.48,.6,.64],c=Math.cos(.83),s=Math.sin(.83),t=1-c
 return [t*x*x+c,t*x*y-s*z,t*x*z+s*y, t*x*y+s*z,t*y*y+c,t*y*z-s*x, t*x*z-s*y,t*y*z+s*x,t*z*z+c].map(v=>Math.fround(v))
}
function frameOf(k){
 const R=turn();let F=[1,0,0,0,1,0,0,0,1]
 for(let i=0;i<k;i++){const G=[];for(let r=0;r<3;r++)for(let c=0;c<3;c++)G.push(R[r*3]*F[c]+R[r*3+1]*F[3+c]+R[r*3+2]*F[6+c]);F=G}
 return F
}
export const YARDANG_FRAME=frameOf(YARDANG[0])
const mul=(F,v)=>[F[0]*v[0]+F[1]*v[1]+F[2]*v[2],F[3]*v[0]+F[4]*v[1]+F[5]*v[2],F[6]*v[0]+F[7]*v[1]+F[8]*v[2]]
// A ridge across the wind at t (0..1 across one spacing, the crest at the middle): 0..1.
export function yardangProfile(t){const u=(t-.5)/YARDANG[3];if(Math.abs(u)>=1)return 0;const c=Math.cos(.5*Math.PI*u);return c*c}
// The yardangs' height in metres at a point (the relief's per-octave lattice positions) on ground whose
// outward normal is up, for a world's forms (yardang: its share of bare ground carved, 0..1).
//  amp   the relief's amplitude there, metres at its 6 km octave: none on rough ground
//  sand  the sand sea's share there (relief.js's duneShare): none under the sand
export function yardangAt(phase,up,forms,amp,sand=0,footprint=0){
 const share=forms?.yardang||0
 if(!(share>0))return 0
 const el=Math.hypot(up[2],up[0]),polar=1-smooth(.9,.985,Math.abs(up[1]))
 if(el<1e-6||polar<=0)return 0
 const [k,crests,height]=YARDANG,spacing=6144/2**k/crests
 const see=1-smooth(.5*spacing,1.1*spacing,2*footprint),ground=(1-smooth(.05,.3,sand))*(1-smooth(30,60,amp))
 if(see<=0||ground<=0)return 0
 // the wind along the parallels (as the dunes'), and across it: up x wind
 const e=[up[2]/el,0,-up[0]/el],a=[up[1]*e[2],up[2]*e[0]-up[0]*e[2],-up[1]*e[0]]
 const s=mul(YARDANG_FRAME,a),w=mul(YARDANG_FRAME,e)
 const px=phase[k*3],py=phase[k*3+1],pz=phase[k*3+2],ix=floor(px),iy=floor(py),iz=floor(pz),fx=px-ix,fy=py-iy,fz=pz-iz
 const u0=fx*fx*(3-2*fx),u1=fy*fy*(3-2*fy),u2=fz*fz*(3-2*fz)
 const k1=TAU*crests,k2=TAU*YARDANG_HULL,b1=k1*(fx*s[0]+fy*s[1]+fz*s[2]),b2=k2*(fx*w[0]+fy*w[1]+fz*w[2])
 const seed=octaveSeed(forms.seed,SEED_YARD)
 let C1=0,S1=0,C2=0,S2=0,field=0
 for(let j=0;j<8;j++){
  const cx=j&1,cy=(j>>1)&1,cz=j>>2,g=hashCorner(ix+cx,iy+cy,iz+cz,seed)
  const wt=(cx?u0:1-u0)*(cy?u1:1-u1)*(cz?u2:1-u2)
  const a1=b1-k1*(cx*s[0]+cy*s[1]+cz*s[2])+TAU*2*YARDANG_WANDER*((g&255)/255-.5)
  const a2=b2-k2*(cx*w[0]+cy*w[1]+cz*w[2])+TAU*(((g>>>8)&255)/255)
  C1+=wt*Math.cos(a1);S1+=wt*Math.sin(a1);C2+=wt*Math.cos(a2);S2+=wt*Math.sin(a2);field+=wt*(g>>>16)/65535
 }
 const t=Math.atan2(S1,C1)/TAU+.5,strength=Math.min(1,Math.hypot(C1,S1))
 const hull=smooth(-.2,.6,Math.cos(Math.atan2(S2,C2)))
 const province=smooth(1-share-.1,1-share+.1,field)
 return see*polar*ground*province*height*smooth(YARDANG_FADE[0],YARDANG_FADE[1],strength)*hull*yardangProfile(t-floor(t))
}
// The shader's uniform for a world's dry forms: x the share of dry lakes, y of bare ground carved to yardangs.
export const drylandUniform=d=>[d&&d.playa>0?d.playa:0,d&&d.yardang>0?d.yardang:0,0,0]
const f=v=>{const s=String(Math.fround(v));return /[.e]/.test(s)?s:s+'.'}
// The shader twin: placed after landforms.js's text (it uses trFormHash and uLandform's seed).
export const drylandGLSL=/* glsl */`
// x: the share of dry lakes, y: of bare ground carved to yardangs.
uniform vec4 uDryland;
float trHashField(vec3 p,uint seed){
  vec3 cf=floor(p),fr=p-cf,u=fr*fr*(3.-2.*fr);
  ivec3 c=ivec3(cf);
  float v=0.;
  for(int j=0;j<8;j++){
    ivec3 o=ivec3(j&1,(j>>1)&1,j>>2);
    vec3 m=mix(1.-u,u,vec3(o));
    v+=m.x*m.y*m.z*float(trFormHash(c+o,seed)>>16)/65535.;
  }
  return v;
}
// h: the relief's coarse sum; rel as trReliefDetail takes it. The same as drylandAt.
float trDryland(float h,vec3 rel,float amp){
  if(uDryland.x<=0.)return h;
  float lake=smoothstep(${f(1-PLAYA_EDGE)}-uDryland.x,${f(1+PLAYA_EDGE)}-uDryland.x,trHashField(uReliefPhase[0]+rel/${f(6144)},uint(uLandform.z)+${SEED_PLAYA}u*1664525u))*(1.-smoothstep(${f(PLAYA_AMP[0])},${f(PLAYA_AMP[1])},amp));
  if(lake<=0.)return h;
  float level=-${f(PLAYA_LEVEL)}*amp,d=h-level,k=${f(PLAYA_JOIN)};
  float held=d>k?h:d<-k?level:level+(d+k)*(d+k)/(4.*k);
  return h+lake*(held-h);
}
// The yardangs: the same sum as yardangAt. rel, up as trReliefDetail takes them; sand: the dunes' share there.
float trYardangs(vec3 rel,vec3 up,float amp,float sand,float footprint){
  if(uDryland.y<=0.)return 0.;
  float el=length(up.zx),polar=1.-smoothstep(.9,.985,abs(up.y));
  if(el<1e-6||polar<=0.)return 0.;
  float see=1.-smoothstep(${f(.5*6144/2**YARDANG[0]/YARDANG[1])},${f(1.1*6144/2**YARDANG[0]/YARDANG[1])},2.*footprint);
  float ground=(1.-smoothstep(.05,.3,sand))*(1.-smoothstep(30.,60.,amp));
  if(see<=0.||ground<=0.)return 0.;
  const mat3 frame=mat3(${[0,3,6,1,4,7,2,5,8].map(i=>f(YARDANG_FRAME[i])).join(',')});
  vec3 e=vec3(up.z,0.,-up.x)/el,a=vec3(up.y*e.z,up.z*e.x-up.x*e.z,-up.y*e.x);
  vec3 s=frame*a,w=frame*e;
  vec3 r=rel/${f(6144)};
  for(int k=0;k<${YARDANG[0]};k++)r=2.*(trReliefTurn*r);
  vec3 p=uReliefPhase[${YARDANG[0]}]+r,cf=floor(p),fr=p-cf,u=fr*fr*(3.-2.*fr);
  ivec3 c=ivec3(cf);
  float k1=${f(TAU*YARDANG[1])},k2=${f(TAU*YARDANG_HULL)},b1=k1*dot(fr,s),b2=k2*dot(fr,w),C1=0.,S1=0.,C2=0.,S2=0.,field=0.;
  uint seed=uint(uLandform.z)+${SEED_YARD}u*1664525u;
  for(int j=0;j<8;j++){
    ivec3 o=ivec3(j&1,(j>>1)&1,j>>2);
    vec3 m=mix(1.-u,u,vec3(o));
    uint g=trFormHash(c+o,seed);
    float wt=m.x*m.y*m.z;
    float a1=b1-k1*dot(vec3(o),s)+${f(TAU*2*YARDANG_WANDER)}*(float(g&255u)/255.-.5);
    float a2=b2-k2*dot(vec3(o),w)+${f(TAU)}*(float((g>>8)&255u)/255.);
    C1+=wt*cos(a1);S1+=wt*sin(a1);C2+=wt*cos(a2);S2+=wt*sin(a2);field+=wt*float(g>>16)/65535.;
  }
  float t=fract(atan(S1,C1)/${f(TAU)}+.5),strength=min(1.,length(vec2(C1,S1)));
  float hull=smoothstep(-.2,.6,cos(atan(S2,C2)));
  float province=smoothstep(.9-uDryland.y,1.1-uDryland.y,field);
  float uu=(t-.5)/${f(YARDANG[3])},ridge=abs(uu)<1.?pow(cos(${f(.5*Math.PI)}*uu),2.):0.;
  return see*polar*ground*province*${f(YARDANG[2])}*smoothstep(${f(YARDANG_FADE[0])},${f(YARDANG_FADE[1])},strength)*hull*ridge;
}
float trYardangBound(){return uDryland.y>0.?${f(YARDANG[2])}:0.;}
`
