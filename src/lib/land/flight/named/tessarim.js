// tessarim: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// Tessarim: a world new to the site and the site's own, of the desert kind (hot, desolate, long ridges over a dry
// valley, the monuments of a people long gone). 9,580 km across, iron-red under a dusty amber sky. Its base is a
// desert planet of a K star with two moons, 4,797 km in radius at 343 K and 0.93 bar, no cloud, its air scattering
// red most (haze 0.76); its spot is a valley floor 915 m up at 36° S 51° E, a ridge climbing 470 m within 3 km to
// its north-west and 969 m of relief within 6 km (`node scripts/named-astra-spot.mjs --base u1:mw:10064:1 --r 4790`:
// the steepest fall across 300 m is 0.036, across each place's own width 0.018, 0.019 and 0.022).
// Its people measured the sky and are gone: a colossal sundial, its gnomon a leaning blade of sandstone, and a
// stepped observatory with its bronze ring fallen (both made for it, Meshy), and the Anvil, a real rock formation
// scanned in the Judean Desert (Sketchfab, CC BY-NC-SA: public/games/credits.json has each).
const G = 'models/gen3d/atlas-tessarim';
const model = (name, metres, more = {}) => Object.freeze({ url: `/${G}-${name}.glb`, hq: `${G}-${name}.hq.glb`, lo: `${G}-${name}.lo.glb`, metres, along: 'max', count: 1, ...more });

export default Object.freeze({
  id: 'tessarim',
  on: false,
  ground: 1,
  base: 'u1:mw:10064:1',
  astra: Object.freeze({ r: 4790, tint: 0xb8643c }),
  spot: Object.freeze({ lat: -36, lon: 51 }),
  style: null,
  needs: Object.freeze(['strata, talus and blown sand as its own materials, dust in the air that reddens with distance (the ground and cover lane; the Astra air)', 'its pictures on a real GPU: seen so far in software drawing alone (the named worlds lane)']),
  site: Object.freeze({
    name: 'Tessarim',
    type: 'desert',
    pois: Object.freeze([
      Object.freeze({ id: 'gnomon-court', name: 'The Gnomon Court', at: Object.freeze([500, 0]), r: 200, edge: 80 }),
      Object.freeze({ id: 'fallen-ring', name: 'The Fallen Ring', at: Object.freeze([0, 1000]), r: 200, edge: 80 }),
      Object.freeze({ id: 'the-anvil', name: 'The Anvil', at: Object.freeze([-500, 1500]), r: 220, edge: 80 }),
    ]),
    palette: Object.freeze({ low: '#a8573a', high: '#c98a5c', rock: '#7a3f2c', accent: '#d9a877', skyLow: '#e6b98a', skyHigh: '#a8694a' }),
    clutter: Object.freeze([Object.freeze({ kind: 'rock', perKm2: 34 }), Object.freeze({ kind: 'debris', perKm2: 8 })]),
    landmarks: Object.freeze([
      Object.freeze({ id: 'gnomon-court', at: 'gnomon-court', parts: Object.freeze([model('gnomon', 110, { centre: true, ultra: `${G}-gnomon.ultra.glb` })]) }),
      Object.freeze({ id: 'fallen-ring', at: 'fallen-ring', parts: Object.freeze([model('ring', 84, { centre: true, ultra: `${G}-ring.ultra.glb` })]) }),
      Object.freeze({ id: 'the-anvil', at: 'the-anvil', parts: Object.freeze([model('anvil', 120, { centre: true }), model('anvil', 60, { count: 4, inner: 0.5, outer: 0.95 })]) }),
    ]),
  }),
});
