// kelvane: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// Kelvane: a world new to the site and the site's own, of the ice kind (frigid, glaciers that have set to crystal,
// ice plains under mountains, one settlement of its people). 8,760 km across, a hard blue sky over blue-white ice.
// Its base is a frozen ocean world of a G star with no moon, 4,414 km in radius at 213 K and 0.50 bar, its shell
// nine-tenths ice. Its spot is a bench on a hillside, 615 m up on the equator at 176° W: the ice climbs 290 m to
// the north within 3 km and falls 250 m to the south, so the camp looks up at a ridge and down a valley
// (`node scripts/named-astra-spot.mjs --base u1:mw:13233:4 --r 4380 --view 2`: the steepest fall across 250 m is
// 0.034; across each place's own width, see ./kelvane.test.js).
// Its people cut ice. The Cutting Works is their camp, laid out by hand as a place that is lived in: the quarry
// face under its block crane at the uphill edge, the block yard with its saw rig below it, a crawler with three
// sledges on the haul road, two rows of cabins, the stores yard, the meltwater tower, a windbreak of ice blocks
// to the west with its gate, and a lamp mast every thirty metres, all inside 130 m of its middle. All made for it (Meshy), to one set of materials:
// sawn blue-white ice, grey timber, rusted steel, tin, faded orange paint, amber lamps. Beside the camp, Lantern
// Station (the survey's cabins on stilts), and to the west the Glass Garden, real ice pillars scanned in New York
// (Sketchfab, CC BY). public/games/credits.json has each; docs/assets/own-worlds.md says how they were made.
const G = 'models/gen3d/atlas-kelvane';
// (a model's four cuts: the one every level may load, the finer one for High, the lightest for Low)
const model = (name, metres, more = {}) => Object.freeze({ url: `/${G}-${name}.glb`, hq: `${G}-${name}.hq.glb`, lo: `${G}-${name}.lo.glb`, metres, along: 'max', count: 1, ...more });
// a made model has its ultra cut; `spots` stand it at fixed places in the camp, [east, south, yaw] from its middle
const made = (name, metres, spots, more = {}) => model(name, metres, { ultra: `${G}-${name}.ultra.glb`, spots: Object.freeze(spots.map((s) => Object.freeze(s))), ...more });

const CAMP = Object.freeze([
  made('icecut', 48, [[0, -85, 0]]),
  made('blockyard', 38, [[-48, -38, 0.3]]),
  made('stores', 34, [[52, -40, -0.4]]),
  made('haul', 34, [[10, 8, 1.4]]),
  made('cabins', 28, [[-58, 30, 0.2], [48, 42, 3.3], [-8, 62, 0]]),
  made('watertower', 15, [[-22, 28, 1]], { along: 'y' }),
  made('windwall', 48, [[-105, -30, 1.45], [-100, 45, 1.75], [-60, 100, 2.6]]),
  made('lampmast', 9, [[-25, -5, 0], [10, -18, 1], [38, 8, 2], [-40, 55, 3], [18, 60, 4], [70, 10, 5], [-75, 0, 0.5], [0, -50, 1.5], [35, -70, 2.5], [-30, -75, 3.5], [80, 60, 4.5], [-80, 75, 5.5]], { along: 'y' }),
  model('ice-forms', 40, { spots: Object.freeze([Object.freeze([95, -95, 0.4]), Object.freeze([-115, -100, 2]), Object.freeze([110, 95, 4])]) }),
]);

export default Object.freeze({
  id: 'kelvane',
  on: false,
  ground: 1,
  base: 'u1:mw:13233:4',
  astra: Object.freeze({ r: 4380, tint: 0x9cc9e0, cloud: 0.28, world: Object.freeze({ haze: 0.08 }) }),
  spot: Object.freeze({ lat: 0, lon: -176 }),
  style: null,
  needs: Object.freeze(['snow and blue glacier ice as its own materials, wind-cut drifts that hold at eye level (the ground and cover lane)', 'its pictures on a real GPU and on foot: seen so far in software drawing alone (the named worlds lane)']),
  site: Object.freeze({
    name: 'Kelvane',
    type: 'ice',
    pois: Object.freeze([
      Object.freeze({ id: 'cutting-works', name: 'The Cutting Works', at: Object.freeze([0, -250]), r: 170, edge: 90 }),
      Object.freeze({ id: 'lantern-station', name: 'Lantern Station', at: Object.freeze([500, 0]), r: 140, edge: 70 }),
      Object.freeze({ id: 'glass-garden', name: 'The Glass Garden', at: Object.freeze([-1500, 0]), r: 160, edge: 70 }),
    ]),
    palette: Object.freeze({ low: '#cfdde8', high: '#f2f6fa', rock: '#6f8296', accent: '#a9d3ea', skyLow: '#dfeaf4', skyHigh: '#3f7fc4' }),
    // (no kit clutter: its rocks are brown boulders of a temperate world, seen at 4K on the ice sheet; what lies
    // on this ice is the Glass Garden's forms and Astra's own)
    clutter: Object.freeze([]),
    landmarks: Object.freeze([
      Object.freeze({ id: 'cutting-works', at: 'cutting-works', parts: CAMP }),
      Object.freeze({ id: 'lantern-station', at: 'lantern-station', parts: Object.freeze([model('station', 40, { centre: true, ultra: `${G}-station.ultra.glb` }), made('lampmast', 9, [[30, 25, 0], [-28, 22, 2]], { along: 'y' })]) }),
      Object.freeze({ id: 'glass-garden', at: 'glass-garden', parts: Object.freeze([model('ice-forms', 72, { centre: true }), model('ice-forms', 56, { count: 6, inner: 0.35, outer: 0.9 })]) }),
    ]),
  }),
});
