// Lava fields: the ground of a molten world between its volcanoes, behind the 'lavafields' elevation
// (it rides the relief's lattices, so it needs 'relief'). Until now a world of kind 2 over 1,100 K drew no
// relief at all: between its vents (volcano.js) and its lava seas its ground was the base's 400 m octaves,
// smooth from there down to a metre.
//
// A lava field is the roughest ground there is at a metre and among the flattest at a kilometre: flows
// spread until they freeze, so the land is a plain of overlapping sheets, and their crust breaks into
// rubble (aa: clinker blocks of tens of centimetres to metres, slopes of loose rubble) or folds into ropes
// and tumuli (pahoehoe: smoother, metre-scale pressure ridges). USGS HVO, "Volcano Watch" on aa and
// pahoehoe; Kilauea's 1969-74 and 2018 fields. So the relief's character on molten ground is:
//  amp     low at the 6 km octave by province (sheets lie flat), with the mountain share of the base
//  crease  a little negative: ridges sharper than the hollows, as pressure ridges and flow fronts are
//  fine   high: under 100 m the rubble keeps its roughness where soil and sand would smooth
// The melt must stay level: at and under the lava seas' level (the shading's `pool` in terrain.js, which
// rises with the world's heat) and over a volcano's apron (volcano.js shapes its own ground), the relief is
// held to nothing, so a sea's shore and a caldera's floor are not moved.
const {min,max}=Math
const smooth=(a,b,x)=>{const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
// The lava seas are where the shading puts them: terrain.js's lava ground takes s = -z + .105*plate +
// .061*geology + .22*heat (z the base ground over the relief unit, plate and geology its value noises, the
// same texture the CPU's noise reads) and floods from s = .09 (`sea`) and .159 (`pool`), with a detail term
// of up to .031 more. The relief is full where s is under LAVA_SHORE[0] and gone from LAVA_SHORE[1], below
// the sea's first touch even with the detail term, so every shore the shading draws stands on level ground
// and the open crust round it keeps its relief.
export const LAVA_SEA_PLATE=.105,LAVA_SEA_GEOLOGY=.061,LAVA_SEA_HEAT=.22
export const LAVA_SHORE=[0,.05]
// Over a volcano's apron (its reach, 0 at the vent and 1 at the apron's edge) the relief rises from this to 1.
export const LAVA_APRON=.7
// The character's numbers: amp = province*AMP[0]+mountain*AMP[1], crease, fine.
export const LAVA_AMP=[14,34],LAVA_CREASE=-.3,LAVA_FINE=1.5
export const lavaHeat=climate=>smooth(1100,2490,climate)
// The shading's sea field from its two noises (plate: N(5.43); geology: .53 N(27) + .26 N(83) + .17 N(201)).
export const lavaSeaNoise=(plate,geology)=>LAVA_SEA_PLATE*plate+LAVA_SEA_GEOLOGY*geology
// How much of the relief a point keeps, 0..1: none where the shading draws a lava sea or its shore, none on a
// volcano's apron.
//  z      the base ground's height over the relief unit
//  sea    lavaSeaNoise there (0 is the noises' mean)
//  reach  volcano.js's volcanoReach there (Infinity away from any volcano)
export function lavaHold(z,climate,reach=Infinity,sea=0){
 const s=-z+sea+LAVA_SEA_HEAT*lavaHeat(climate)
 return (1-smooth(LAVA_SHORE[0],LAVA_SHORE[1],s))*smooth(LAVA_APRON,1,reach)
}
// The relief's character on molten ground (relief.js's reliefCharacter for other kinds).
//  z, mountain, region  as reliefCharacter takes them; reach, sea as lavaHold takes them
export function lavaCharacter(z,mountain,region,climate,reach=Infinity,sea=0){
 const province=.3+2.3*smooth(-.45,.55,region)
 return {amp:(province*LAVA_AMP[0]+LAVA_AMP[1]*mountain)*lavaHold(z,climate,reach,sea),crease:LAVA_CREASE,fine:LAVA_FINE}
}
const f=v=>{const s=String(Math.fround(v));return /[.e]/.test(s)?s:s+'.'}
// The shader twin, placed in relief.js's text before trReliefCharacter. trVentHold is set by terrain.js's
// trHeight from the vent it finds (vcVent; lavaVentHoldGLSL below, placed there because vcApron comes after
// this text), so a character asked for at a point trHeight has just been asked for carries that point's
// volcano.
export const lavafieldsGLSL=/* glsl */`
float trVentHold=1.,trLavaSea=0.;
vec3 trLavaCharacter(float z,float mountain,float region){
  float province=.3+2.3*smoothstep(-.45,.55,region);
  float s=-z+trLavaSea+${f(LAVA_SEA_HEAT)}*smoothstep(1100.,2490.,uClimate);
  float hold=(1.-smoothstep(${f(LAVA_SHORE[0])},${f(LAVA_SHORE[1])},s))*trVentHold;
  return vec3((province*${f(LAVA_AMP[0])}+${f(LAVA_AMP[1])}*mountain)*hold,${f(LAVA_CREASE)},${f(LAVA_FINE)});
}
`
// trHeight's lines: the shading's sea noise at the point, and the vent hold from vcVent's answer (x, y the point in the vent's chart, z > 0 where a
// vent is, w its type). The same as smooth(LAVA_APRON,1,reach) on the CPU.
export const lavaVentHoldGLSL=`  trVentHold=vent.z>0.?smoothstep(${f(LAVA_APRON)},1.,length(vent.xy)/vcApron(vent.w)):1.;
  if(volcanic)trLavaSea=${f(LAVA_SEA_PLATE)}*trN(n*5.43+off)+${f(LAVA_SEA_GEOLOGY)}*(trN(n*27.+off)*.53+trN(n*83.+off)*.26+trN(n*201.+off)*.17);
`
