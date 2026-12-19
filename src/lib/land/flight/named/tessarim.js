// tessarim: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// Tessarim: a world new to the site and the site's own, of the desert kind (hot, desolate, long ridges over a dry
// valley, the monuments of a people long gone). 9,580 km across, iron-red under a dusty amber sky. Its base is a
// desert planet of a K star with two moons, 4,797 km in radius at 343 K and 0.93 bar, no cloud, its air scattering
// red most (haze 0.76); its spot is a valley floor 915 m up at 36° S 51° E, a ridge climbing 470 m within 3 km to
// its north-west and 969 m of relief within 6 km (`node scripts/named-astra-spot.mjs --base u1:mw:10064:1 --r 4790`:
// the steepest fall across 300 m is 0.036, across each place's own width 0.018, 0.019 and 0.022).
// Its people measured the sky and are gone. Each of its three places is laid out by hand as the ruin of somewhere
// that was used: the Gnomon Court, a colossal sundial whose gnomon is a leaning blade of sandstone, ringed by four
// roofless colonnades where the readings were kept; the Fallen Ring, a stepped observatory with its bronze ring
// fallen against the steps, between three more; the Cairns, heaps of boulders the wind has left. The sundial and
// the observatory were made for it (Meshy); the colonnades and the boulders are credited Sketchfab models, CC BY:
// public/games/credits.json has each, docs/assets/own-worlds.md says how they were made.
const G = 'models/gen3d/atlas-tessarim';
// (a model's four cuts: the one every level may load, the finer one for High, the lightest for Low)
const model = (name, metres, more = {}) => Object.freeze({ url: `/${G}-${name}.glb`, hq: `${G}-${name}.hq.glb`, lo: `${G}-${name}.lo.glb`, metres, along: 'max', count: 1, ...more });
// `spots` stand a thing at fixed places, [east, south, yaw] from its place's middle
const at = (name, metres, spots, more = {}) => model(name, metres, { spots: Object.freeze(spots.map((p) => Object.freeze(p))), ...more });
// (a boulder heap's scan stands on the sand it was scanned on: sunk into the ground by its apron's depth)
const heap = (metres, spots) => at('outcrop', metres, spots, { lift: -metres * 0.05 });

const COURT = Object.freeze([
  at('gnomon', 110, [[0, 0, 0]], { ultra: `${G}-gnomon.ultra.glb` }),
  at('colonnade', 24, [[92, 0, 0.1], [0, 92, 1.6], [-92, 0, 3.2], [0, -92, 4.7]]),
  heap(36, [[150, -95, 0.3], [-140, 110, 2.1], [115, 130, 4]]),
]);
const RING = Object.freeze([
  at('ring', 84, [[0, 0, 0]], { ultra: `${G}-ring.ultra.glb` }),
  at('colonnade', 24, [[-82, 62, 0.4], [88, -52, 1.2], [18, 108, 2.9]]),
  heap(40, [[-125, -100, 1], [140, 92, 3.3]]),
]);
const CAIRNS = Object.freeze([heap(64, [[0, 0, 0]]), heap(36, [[-98, 42, 1], [92, 62, 2.5], [30, -112, 4], [-72, -92, 5.2]])]);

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
      Object.freeze({ id: 'the-cairns', name: 'The Cairns', at: Object.freeze([-500, 1500]), r: 220, edge: 80 }),
    ]),
    palette: Object.freeze({ low: '#a8573a', high: '#c98a5c', rock: '#7a3f2c', accent: '#d9a877', skyLow: '#e6b98a', skyHigh: '#a8694a' }),
    clutter: Object.freeze([Object.freeze({ kind: 'rock', perKm2: 34 }), Object.freeze({ kind: 'debris', perKm2: 8 })]),
    landmarks: Object.freeze([
      Object.freeze({ id: 'gnomon-court', at: 'gnomon-court', parts: COURT }),
      Object.freeze({ id: 'fallen-ring', at: 'fallen-ring', parts: RING }),
      Object.freeze({ id: 'the-cairns', at: 'the-cairns', parts: CAIRNS }),
    ]),
  }),
});
