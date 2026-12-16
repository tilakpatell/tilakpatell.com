// thalmere: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// Thalmere: a world new to the site and the site's own, of the ocean kind (a sea round the whole planet, low
// islands, temperate, its people's town standing in the water). 13,600 km across under broken cloud. Its base is a
// temperate ocean world of a G star with two moons, 6,806 km in radius at 284 K and 1.82 bar, 78 % sea; its spot is
// open water at 12° N 98° W, no land within 2.5 km and islands up to 124 m high on half the horizon at 7.5 km
// (`node scripts/named-astra-spot.mjs --base u1:mw:10189:2 --r 6800 --sea --view 2.5`). Afloat: Astra's sea is its
// datum, so each place stands at the waterline, exactly where it is written.
// Its people harvest the tides. The Sailhalls is their harbour town, laid out by hand as a place that is lived in:
// four halls roofed with upturned hulls in verdigris copper scales, each with its rotor-sail towers, standing in
// the water at its middle; a waterfront of fish-houses on stilts with their jetties along its north side, skiffs
// moored off them; tall timber houses on piles green with weed round its edge; log rafts out on the harvest grounds.
// Beside it a tide beacon of coral-stone drums, and a field of real sea stacks scanned in Donegal. The halls and the
// beacon were made for it (Meshy); the rest are credited Sketchfab models, CC BY: public/games/credits.json has
// each, docs/assets/own-worlds.md says how they were made.
const G = 'models/gen3d/atlas-thalmere';
// (a model's four cuts: the one every level may load, the finer one for High, the lightest for Low)
const model = (name, metres, more = {}) => Object.freeze({ url: `/${G}-${name}.glb`, hq: `${G}-${name}.hq.glb`, lo: `${G}-${name}.lo.glb`, metres, along: 'max', count: 1, ...more });
// `spots` stand a thing at fixed places in the harbour, [east, south, yaw] from its middle; `lift` sinks it to its
// waterline (a hall's lowest course, a house's piles, a hull's draught)
const at = (name, metres, spots, more = {}) => model(name, metres, { spots: Object.freeze(spots.map((p) => Object.freeze(p))), ...more });

const HARBOUR = Object.freeze([
  at('sailhall', 64, [[0, 0, 0]], { lift: -1.2, ultra: `${G}-sailhall.ultra.glb` }),
  at('sailhall', 46, [[-76, 24, 0.2], [76, 20, -0.15], [-8, 84, 0.05]], { lift: -1.2, ultra: `${G}-sailhall.ultra.glb` }),
  at('fishhouse', 18, [[-82, -64, 0.1], [-56, -71, -0.05], [-30, -75, 0.08], [-4, -71, 0], [22, -75, -0.1], [49, -69, 0.05], [75, -60, 0.15], [-68, 82, 3.2], [56, 79, 3]], { lift: -1.5 }),
  at('lakehouse', 16, [[-112, -22, 1.2], [112, -15, -1], [-105, 52, 0.5], [105, 60, 2.2], [34, 105, 1.6]], { along: 'y', lift: -1.8 }),
  at('skiff', 6, [[-81, -84, 1.5], [-52, -92, 1.45], [-27, -94, 1.65], [2, -92, 1.55], [27, -95, 1.4], [52, -88, 1.6], [-45, 45, 0.4], [38, 45, 2.8], [-98, 8, 0.1], [106, 36, 3], [0, 41, 1.57], [-19, 112, 0.9]], { lift: -0.35 }),
  at('raft', 8, [[-45, -131, 0.3], [15, -142, 1.1], [68, -124, 2.2], [-128, -90, 0.7], [131, -82, 2.5], [120, 112, 1.9]], { lift: -0.25 }),
]);

export default Object.freeze({
  id: 'thalmere',
  on: false,
  ground: 1,
  base: 'u1:mw:10189:2',
  astra: Object.freeze({ r: 6800, cloud: 0.45, world: Object.freeze({ haze: 0.12 }) }),
  spot: Object.freeze({ lat: 12, lon: -98 }),
  afloat: true,
  style: null,
  needs: Object.freeze(['a sea that breaks round what stands in it: swell, foam at a quay’s foot, a wake (the sea lane)', 'its pictures on a real GPU: seen so far in software drawing alone (the named worlds lane)']),
  site: Object.freeze({
    name: 'Thalmere',
    type: 'ocean',
    pois: Object.freeze([
      Object.freeze({ id: 'sailhalls', name: 'The Sailhalls', at: Object.freeze([500, 300]), r: 260, edge: 0, h: 0 }),
      Object.freeze({ id: 'tide-beacon', name: 'The Tide Beacon', at: Object.freeze([-900, -500]), r: 70, edge: 0, h: 0 }),
      Object.freeze({ id: 'the-stacks', name: 'The Stacks', at: Object.freeze([1500, -1100]), r: 220, edge: 0, h: 0 }),
    ]),
    palette: Object.freeze({ low: '#2f6f7e', high: '#4fa3b8', rock: '#cfc6b0', accent: '#3f8f78', skyLow: '#dbe8ee', skyHigh: '#4a86c2' }),
    clutter: Object.freeze([]),
    landmarks: Object.freeze([
      // (each a little into the water: a quay's lowest course is under it)
      Object.freeze({ id: 'sailhalls', at: 'sailhalls', parts: HARBOUR }),
      Object.freeze({ id: 'tide-beacon', at: 'tide-beacon', parts: Object.freeze([model('beacon', 74, { centre: true, along: 'y', lift: -1.5, ultra: `${G}-beacon.ultra.glb` })]) }),
      // (the stacks' scan carries the sea bed it was scanned on, up to about 7.5 % of its width: sunk below that)
      Object.freeze({ id: 'the-stacks', at: 'the-stacks', parts: Object.freeze([model('stacks', 150, { centre: true, lift: -12 }), model('stacks', 90, { count: 4, inner: 0.4, outer: 0.95, lift: -7 })]) }),
    ]),
  }),
});
