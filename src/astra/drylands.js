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
 const own=named.get(seed),rills=radiusKm<2000?0:DRY_RILLS[0]+DRY_RILLS[1]*hash01(seed+61.1)
 if(own)return {rills,...own}
 return {strata:radiusKm<2000?0:smooth(.2,.75,hash01(seed+17.3)),playa:.25+.5*hash01(seed+53.7),rills}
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
// The shader's uniform for a world's dry forms: x the share of dry lakes.
export const drylandUniform=d=>[d&&d.playa>0?d.playa:0,0,0,0]
const f=v=>{const s=String(Math.fround(v));return /[.e]/.test(s)?s:s+'.'}
// The shader twin: placed after landforms.js's text (it uses trFormHash and uLandform's seed).
export const drylandGLSL=/* glsl */`
// x: the share of dry lakes.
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
`
