// Drylands: layered rock on a dry world, behind the 'landforms' elevation (landforms.js says what a world
// carries; this is what a desert's ground does with it). Three forms, each the same sum on the CPU
// (drylandAt) and in the shader (trDryland), read from the relief's own lattice positions so a form stays
// put at every distance:
//
// - Strata. A dry plateau is flat-lying beds of unequal hardness: a hard bed (sandstone, a lava cap)
//   stands as a cliff, a soft one (shale) weathers back to a slope, and the top of each hard bed is a
//   bench. So the relief's coarse height is laid as a staircase: each bed of a world's thickness has a
//   bench that keeps a share of its rise and a riser that takes the rest; a bed's hardness (a hash of the
//   bed's index) sets how much of the rise is cliff. Rolling ground becomes mesas, buttes and benches
//   (the Colorado Plateau: USGS, "Colorado Plateau Province"; the stair-step profile of the Grand
//   Staircase, NPS, "Grand Staircase"). Only the octaves of 100 m and up are laid: the metre-scale
//   roughness stays on the benches and the cliffs, as on real rock.
// - Canyons. Where the beds stand, the relief's own valleys (its coarse sum under the plateau's level) are
//   incised: sunk by up to CANYON_DEPTH beds before the ground is laid as beds, steepest at the rim, so a
//   valley becomes a canyon that follows the ground's own fall and every wall steps down in the same beds
//   as the mesas (the Grand Canyon's profile: alternating cliffs and slopes). Following the relief's
//   valleys keeps them a network; a hash field's zero lines would close into rings no river cuts.
// - Playas. In the low provinces of a dry world the coarse ground's hollows fill with silt and salt to a
//   flat floor (Badwater, Bonneville): under a level set by the relief's amplitude the ground is held
//   flat, joined to the slopes round it by a smooth minimum.
//
// Nothing here reads a texture: corners are hashed as landforms.js hashes them (exact in JavaScript and in
// GLSL ES 3). A world without strata (strata 0) is not touched, to the bit.
// A corner's 32 random bits, as landforms.js's hashCorner (the lattice wraps at 512 cells): written again
// here so the two modules do not import each other.
function hashCorner(x,y,z,seed){
 let h=Math.imul(x&511,73856093)^Math.imul(y&511,19349663)^Math.imul(z&511,83492791)^seed
 h^=h>>>16;h=Math.imul(h,0x7feb352d);h^=h>>>15;h=Math.imul(h,0x846ca68b);h^=h>>>16
 return h>>>0
}
const {floor,abs,min,max,sqrt}=Math
const smooth=(a,b,x)=>{const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
// The octave under which the relief is left as it is (metres of a lattice cell): the beds lay the coarse sum.
export const STRATA_FINE=100
// A bed's bench keeps BENCH[0]..BENCH[0]+BENCH[1] of its rise; its cliff is CLIFF[0]..CLIFF[0]+CLIFF[1]
// of the bed's run, hard beds (small) likelier: the cube of a uniform draw.
export const BENCH=[.06,.2],CLIFF=[.03,.3]
// The strata's province: a blended hash at the relief's 6 km lattice over 1 less the world's share.
export const STRATA_EDGE=.12
// Uplift: a plateau's relief is a dissected one, hundreds of metres from rim to floor where the relief's
// coarse sum has tens: on bedded ground the sum is raised by UPLIFT times itself, up to UPLIFT_REACH beds
// each way, before it is incised and laid.
export const UPLIFT=1.5,UPLIFT_REACH=4
// Canyons: the deepest incision, in beds, and the depth of the old valley (in incisions) over which it is reached.
export const CANYON_DEPTH=4,CANYON_SPAN=.8
// Playas: hollows deeper than this share of the relief's 6 km amplitude are filled flat; the join's width (metres).
export const PLAYA_LEVEL=.55,PLAYA_JOIN=6
// Seed offsets, so each field is its own.
const SEED_PROVINCE=211,SEED_PLAYA=239,SEED_BED=251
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
// One bed's shape: f 0..1 up the bed's run, to 0..1 of its rise. A bench rises a share b over 1-c of
// the run, then a cliff takes the rest over c. Continuous, 0 at 0 and 1 at 1, so the beds join.
export function bedProfile(f,bench,cliff){
 const top=1-cliff
 if(f<top)return bench*f/top
 const s=(f-top)/cliff
 return bench+(1-bench)*s*s*(3-2*s)
}
// A bed's bench and cliff from its index and the world.
export function bedOf(i,seed,out=[0,0]){
 const g=hashCorner(i,i>>9,7,octaveSeed(seed,SEED_BED)),hard=(g&65535)/65535,soft=1-hard
 out[0]=BENCH[0]+BENCH[1]*((g>>>16)/65535);out[1]=CLIFF[0]+CLIFF[1]*soft*soft*soft
 return out
}
const bed=[0,0]
// The coarse ground laid as beds: h metres to metres, for a bed thickness T and a strength 0..1.
export function stratify(h,T,seed,strength){
 if(!(strength>0))return h
 const q=h/T,i=floor(q)
 bedOf(i,seed,bed)
 return h+strength*(T*(i+bedProfile(q-i,bed[0],bed[1]))-h)
}
// What a dry world's ground carries, from what its height is asked with (formsOf reads it):
//  strata   the share of its provinces that are bedded rock, 0..1
//  bed      a bed's thickness, metres
//  canyon   how strongly its plateaus are cut, 0..1
//  playa    the share of its low provinces that hold a dry lake floor, 0..1
// Zeros on a world that is not a dry rocky world with air.
// A named world says its own (setWorldDrylands, by its seed, when its row is registered: module data, the
// same on every machine), as dunes.js's setWorldSand says its sand: a level plain of shelves and mesas, say,
// with no dunes, is {strata:.9, bed:35, canyon:.2, playa:.3} here and a sand share of 0 there.
const hash01=seed=>{const x=Math.sin(seed*12.9898+78.233)*43758.5453;return x-floor(x)}
const named=new Map()
export function setWorldDrylands(seed,style){
 const {strata,bed,canyon,playa}=style||{}
 for(const [name,v,lo,hi] of [['strata',strata,0,1],['bed',bed,5,200],['canyon',canyon,0,1],['playa',playa,0,1]])
  if(!(v>=lo&&v<=hi))throw new Error(`drylands: a world's ${name} is ${lo} to ${hi}`)
 named.set(seed,{strata,bed,canyon,playa})
}
export function drylandsOf(kind,seed,radiusKm,climate){
 if(kind!==2||climate>1100||radiusKm<1000)return {strata:0,bed:0,canyon:0,playa:0}
 const own=named.get(seed)
 if(own)return {...own}
 return {strata:.3+.5*hash01(seed+41.3),bed:22+28*hash01(seed+43.9),canyon:.4+.6*hash01(seed+47.1),playa:.25+.5*hash01(seed+53.7)}
}
// The most the forms move the relief, metres (the march's bound): a bed's rise, every canyon's cut.
export function drylandBound(forms){
 if(!forms||!(forms.strata>0))return 0
 return forms.bed*(1+UPLIFT*UPLIFT_REACH+forms.canyon*CANYON_DEPTH)
}
// The relief's coarse sum h (octaves of STRATA_FINE and up), laid as the world's dry forms, metres.
//  phase      the relief's per-octave lattice positions (relief.js's reliefPhase)
//  amp        the relief's amplitude there, metres at its 6 km octave
//  sand       the share of sand sea there (relief.js's duneShare): an erg buries the beds
//  footprint  metres a pixel covers: beds and cuts under two pixels fade to the ground they stand on
export function drylandAt(h,phase,forms,amp,sand=0,footprint=0){
 if(!forms||!(forms.strata>0))return h
 const seed=forms.seed,T=forms.bed
 // The province: bedded rock on the plateaus and plains, buried under the ergs, worn out of the high mountains.
 const field=hashField(phase[0],phase[1],phase[2],octaveSeed(seed,SEED_PROVINCE))
 const province=smooth(1-forms.strata-STRATA_EDGE,1-forms.strata+STRATA_EDGE,field)*(1-smooth(.05,.35,sand))*(1-smooth(80,140,amp))
 // Playas, in the provinces the beds leave: the hollows filled flat.
 if(forms.playa>0&&province<1){
  const lake=smooth(1-forms.playa-.1,1-forms.playa+.1,hashField(phase[0],phase[1],phase[2],octaveSeed(seed,SEED_PLAYA)))*(1-province)*(1-smooth(30,60,amp))
  if(lake>0){
   const level=-PLAYA_LEVEL*amp,d=h-level,k=PLAYA_JOIN
   // a smooth maximum of the ground and the floor
   const held=d>k?h:d<-k?level:level+(d+k)*(d+k)/(4*k)
   h+=lake*(held-h)
  }
 }
 if(province<=0)return h
 const see=1-smooth(T,3*T,footprint)
 if(see<=0)return h
 // Uplift, then canyons: the valleys incised before the beds are laid, so their walls step.
 const C=UPLIFT_REACH*T,up=h+UPLIFT*min(C,max(-C,h))
 const D=forms.canyon*CANYON_DEPTH*T,cut=D>0?D*smooth(0,CANYON_SPAN*D,-up):0
 return h+see*province*(stratify(up-cut,T,seed,1)-h)
}
// The shader's uniform for a world's dry forms.
export const drylandUniform=d=>d&&d.strata>0?[d.strata,d.bed,d.canyon,d.playa]:[0,1,0,0]
const f=v=>{const s=String(Math.fround(v));return /[.e]/.test(s)?s:s+'.'}
// The shader twin: placed after landforms.js's text (it uses trFormHash). r0: the point's place on the
// relief's 6 km lattice relative to uReliefPhase[0], as trForms builds it (rel/6144).
export const drylandGLSL=/* glsl */`
// x: the share of bedded provinces, y: a bed's thickness (m), z: canyon strength, w: the share of playas.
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
float trBedProfile(float f,float bench,float cliff){
  float top=1.-cliff;
  if(f<top)return bench*f/top;
  float s=(f-top)/cliff;
  return bench+(1.-bench)*s*s*(3.-2.*s);
}
float trStratify(float h,float T,uint seed){
  float q=h/T,i=floor(q);
  int b=int(i);
  uint g=trFormHash(ivec3(b,b>>9,7),seed+${SEED_BED}u*1664525u);
  float soft=1.-float(g&65535u)/65535.;
  return T*(i+trBedProfile(q-i,${f(BENCH[0])}+${f(BENCH[1])}*float(g>>16)/65535.,${f(CLIFF[0])}+${f(CLIFF[1])}*soft*soft*soft));
}
// h: the relief's coarse sum; rel, up as trReliefDetail takes them; sand: the dunes' share there.
float trDryland(float h,vec3 rel,float amp,float sand,float footprint){
  if(uDryland.x<=0.)return h;
  uint world=uint(uLandform.z);
  float T=uDryland.y;
  vec3 p0=uReliefPhase[0]+rel/${f(6144)};
  float field=trHashField(p0,world+${SEED_PROVINCE}u*1664525u);
  float province=smoothstep(${f(1-STRATA_EDGE)}-uDryland.x,${f(1+STRATA_EDGE)}-uDryland.x,field)*(1.-smoothstep(.05,.35,sand))*(1.-smoothstep(80.,140.,amp));
  if(uDryland.w>0.&&province<1.){
    float lake=smoothstep(.9-uDryland.w,1.1-uDryland.w,trHashField(p0,world+${SEED_PLAYA}u*1664525u))*(1.-province)*(1.-smoothstep(30.,60.,amp));
    if(lake>0.){
      float level=-${f(PLAYA_LEVEL)}*amp,d=h-level,k=${f(PLAYA_JOIN)};
      float held=d>k?h:d<-k?level:level+(d+k)*(d+k)/(4.*k);
      h+=lake*(held-h);
    }
  }
  if(province<=0.)return h;
  float see=1.-smoothstep(T,3.*T,footprint);
  if(see<=0.)return h;
  float C=${f(UPLIFT_REACH)}*T,up=h+${f(UPLIFT)}*clamp(h,-C,C);
  float D=uDryland.z*${f(CANYON_DEPTH)}*T,cut=D>0.?D*smoothstep(0.,${f(CANYON_SPAN)}*D,-up):0.;
  return h+see*province*(trStratify(up-cut,T,world)-h);
}
// The most the dry forms move the relief, metres.
float trDrylandBound(){
  return uDryland.x>0.?uDryland.y*(1.+${f(UPLIFT*UPLIFT_REACH)}+uDryland.z*${f(CANYON_DEPTH)}):0.;
}
`
