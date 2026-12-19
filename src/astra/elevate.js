// Elevations: optional lifts above Astra's baseline picture. Every one is off
// unless the page asks for it, and with all off the assembled shader text and
// the CPU height function are those of the baseline commit (a9405ee); the
// test tests/elevate-baseline.mjs holds that.
//
// Asking: the page's ?elevate=plates,relief (or ?elevate=all), or a host that
// sets globalThis.__ASTRA_ELEVATE__ (a comma list or an array) before Astra's
// modules load. Both are read once, here, when this module is first imported.
//
// Using: choose text or a code path in JavaScript,
//   elevated('relief') ? NEW : OLD
// never with a preprocessor switch, so the off text stays byte-equal.
// Shader strings built when a module loads see the switches as they stood at
// that moment: a test that wants a module's elevated text sets
// globalThis.__ASTRA_ELEVATE__ before its first import of that module (or
// imports it again under a new query string). setElevations() changes what
// elevated() answers from then on, which is enough for per-call CPU paths.
//
// Height is a world property. An elevation that moves the ground changes it
// on every quality level and in the CPU twin together, and adds its name to
// TERRAIN_ELEVATIONS so terrainVersion() names the ground a save stands on.
// 'weather' lifts the weather near the ground: snow lying on the ground drifts and blows in the wind,
// falling or not (weather.js, drawn from render.js). It changes no height.
// 'host-depth' writes the depth of what Astra draws between the planes of a host's camera, when a host gives
// them as v.depth (depthplanes.js), so the host's things drawn into Astra's frame are hidden by Astra's ground,
// trees and stones with no ground of their own. Without a host it changes nothing; it changes no height.
// 'variants' changes no picture: the ground program compiled for one world's kind and one level's
// quality (render.js's variant), so a world builds only the shader it draws.
// 'exact-taps' changes no height on the CPU: the shader's own height reads its noise interpolated in full
// precision (texelFetch) and not through the GPU's filter, whose 8-bit weights drew another ground on every
// machine that has them (terrain.js's trN, trTriH and the watershed's grit; tests/height-gpu.mjs). It moves
// the picture onto the CPU's ground, so it is not in TERRAIN_ELEVATIONS.
export const ELEVATIONS=Object.freeze(['plates','relief','drainage','cache','cover','plants','air','clouds','sea-optics','sea-spectrum','stars','lava','variants','dunes','weather','landforms','streams','lavafields','dunefields','true-ground','exact-taps','gullies','host-depth'])
// Elevations that change the height function. A lane adds its name here in
// the commit that first moves the ground.
// 'dunes' lays wind-blown sand over the relief of a dry world's flat provinces (relief.js); it rides the
// relief's lattices, so it does nothing without 'relief'.
// 'landforms' lays forms with a cause over the relief (landforms.js: craters by a size law, ice ridges and
// cracks); it rides the relief's lattices too, so it does nothing without 'relief'.
// 'streams' cuts the levels of drainage below the network's (streams.js) into a wet world's land; it
// ends its coarsest rivers on the network's floors, so it does nothing without 'drainage'.
// 'gullies' gates the relief's water-cut gullies on the ground's real slope in metres a metre (relief.js),
// so a plain carries none and a hillside its share; it moves the ground and needs 'relief'.
// 'lavafields' gives a molten world's ground the relief's detail (lavafields.js), held flat at and under its
// lava seas' level and over its volcanoes' aprons; it rides the relief's lattices, so it needs 'relief'.
// 'dunefields' rides on 'dunes': its sand seas as fields whose crests break, fork and turn with a regional
// wind (relief.js's dunefieldAt), in place of the two trains; with it off 'dunes' is as it was.
export const TERRAIN_ELEVATIONS=['plates','relief','drainage','dunes','landforms','streams','lavafields','dunefields','gullies']
const on=Object.create(null)
for(const name of ELEVATIONS)on[name]=false
function names(value){
 if(value==null||value===false)return []
 const list=(Array.isArray(value)?value:String(value).split(',')).map(v=>String(v).trim().toLowerCase()).filter(Boolean)
 if(list.includes('all'))return [...ELEVATIONS]
 const known=list.filter(v=>ELEVATIONS.includes(v))
 if(known.length<list.length&&globalThis.console)console.warn('Astra: unknown elevation ignored: '+list.filter(v=>!ELEVATIONS.includes(v)).join(', '))
 return known
}
export function setElevations(list){
 const next=names(list)
 for(const name of ELEVATIONS)on[name]=next.includes(name)
 return elevations()
}
export function elevated(name){
 const state=on[name]
 if(state===undefined)throw new Error('Unknown elevation: '+name)
 return state
}
export function elevations(){return ELEVATIONS.filter(name=>on[name])}
// 0 is the baseline ground. Any other value names the set of ground-moving
// elevations in force, so two players compare one number.
export function terrainVersion(){
 let version=0
 for(const name of TERRAIN_ELEVATIONS)if(on[name])version|=1<<ELEVATIONS.indexOf(name)
 return version
}
function requested(){
 const out=[]
 try{out.push(...names(globalThis.__ASTRA_ELEVATE__))}catch{}
 try{
  const search=globalThis.location&&globalThis.location.search
  if(search)for(const v of new URLSearchParams(search).getAll('elevate'))out.push(...names(v))
 }catch{}
 return out
}
setElevations(requested())
