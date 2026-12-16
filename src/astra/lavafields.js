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
// The lava seas reach up to this height over the relief unit (z) on a world of heat 0, and this much higher
// at heat 1 (heat: 1,100 K to 2,490 K). terrain.js's `pool` is smoothstep(.159,.32,-z+.22*heat+...) with
// its plate, geology and detail noises adding up to .197 (mean 0): the melt comes in at z = .22*heat-.159
// on average, and the relief starts .159 over that, where all but the noisiest reach of a sea has ended (at
// that reach, z = .038+.22*heat, a quarter of the relief shows). Hot worlds are mostly sea: about 12% of a
// 1,500 K world's ground is open, 1% of a 2,200 K one's (tests/lavafields.mjs's world, 2,000 points).
export const LAVA_SEA=[0,.22]
// Over this much z above the seas' highest reach the relief rises to its full height.
export const LAVA_SHORE=.12
// Over a volcano's apron (its reach, 0 at the vent and 1 at the apron's edge) the relief rises from this to 1.
export const LAVA_APRON=.7
// The character's numbers: amp = province*AMP[0]+mountain*AMP[1], crease, fine.
export const LAVA_AMP=[14,34],LAVA_CREASE=-.3,LAVA_FINE=1.5
export const lavaHeat=climate=>smooth(1100,2490,climate)
// How much of the relief a point keeps, 0..1: none at or under the lava seas, none on a volcano's apron.
//  z      the base ground's height over the relief unit
//  reach  volcano.js's volcanoReach there (Infinity away from any volcano)
export function lavaHold(z,climate,reach=Infinity){
 const top=LAVA_SEA[0]+LAVA_SEA[1]*lavaHeat(climate)
 return smooth(top,top+LAVA_SHORE,z)*smooth(LAVA_APRON,1,reach)
}
// The relief's character on molten ground (relief.js's reliefCharacter for other kinds).
//  z, mountain, region  as reliefCharacter takes them
export function lavaCharacter(z,mountain,region,climate,reach=Infinity){
 const province=.3+2.3*smooth(-.45,.55,region)
 return {amp:(province*LAVA_AMP[0]+LAVA_AMP[1]*mountain)*lavaHold(z,climate,reach),crease:LAVA_CREASE,fine:LAVA_FINE}
}
const f=v=>{const s=String(Math.fround(v));return /[.e]/.test(s)?s:s+'.'}
// The shader twin, placed in relief.js's text before trReliefCharacter. trVentHold is set by terrain.js's
// trHeight from the vent it finds (vcVent; lavaVentHoldGLSL below, placed there because vcApron comes after
// this text), so a character asked for at a point trHeight has just been asked for carries that point's
// volcano.
export const lavafieldsGLSL=/* glsl */`
float trVentHold=1.;
vec3 trLavaCharacter(float z,float mountain,float region){
  float province=.3+2.3*smoothstep(-.45,.55,region);
  float top=${f(LAVA_SEA[0])}+${f(LAVA_SEA[1])}*smoothstep(1100.,2490.,uClimate);
  float hold=smoothstep(top,top+${f(LAVA_SHORE)},z)*trVentHold;
  return vec3((province*${f(LAVA_AMP[0])}+${f(LAVA_AMP[1])}*mountain)*hold,${f(LAVA_CREASE)},${f(LAVA_FINE)});
}
`
// trHeight's line: the vent hold from vcVent's answer (x, y the point in the vent's chart, z > 0 where a
// vent is, w its type). The same as smooth(LAVA_APRON,1,reach) on the CPU.
export const lavaVentHoldGLSL=`  trVentHold=vent.z>0.?smoothstep(${f(LAVA_APRON)},1.,length(vent.xy)/vcApron(vent.w)):1.;
`
