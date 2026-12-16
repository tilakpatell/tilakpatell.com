// kelvane: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// Kelvane: a world new to the site and the site's own, of the ice kind (frigid, glaciers that have set to crystal,
// ice plains under mountains, one small station for its people). 8,760 km across, a hard blue sky over blue-white
// ice. Its base is a frozen ocean world of a G star with no moon, 4,414 km in radius at 213 K and 0.50 bar, its
// shell nine-tenths ice; its spot is a level ice plain 758 m up at 24° S 60° E with 1,015 m of mountain in view
// (`node scripts/named-astra-spot.mjs --base u1:mw:13233:4 --r 4380`: the steepest fall across 300 m is 0.027,
// and across each place's own width 0.035, 0.037 and 0.033).
// Its people cut ice: what stands on it is a survey station on stilts and a quarry works of sawn blue blocks under a
// block crane, both made for it (Meshy), and a garden of real ice pillars scanned in New York (Sketchfab, CC BY:
// public/games/credits.json has each).
const G = 'models/gen3d/atlas-kelvane';
const model = (name, metres, more = {}) => Object.freeze({ url: `/${G}-${name}.glb`, hq: `${G}-${name}.hq.glb`, metres, along: 'max', count: 1, ...more });

export default Object.freeze({
  id: 'kelvane',
  on: false,
  ground: 1,
  base: 'u1:mw:13233:4',
  astra: Object.freeze({ r: 4380, tint: 0x9cc9e0, cloud: 0.28, world: Object.freeze({ haze: 0.08 }) }),
  spot: Object.freeze({ lat: -24, lon: 60 }),
  style: null,
  needs: Object.freeze(['snow and blue glacier ice as its own materials, wind-cut drifts that hold at eye level (the ground and cover lane)', 'its pictures on a real GPU: seen so far in software drawing alone (the named worlds lane)']),
  site: Object.freeze({
    name: 'Kelvane',
    type: 'ice',
    pois: Object.freeze([
      Object.freeze({ id: 'lantern-station', name: 'Lantern Station', at: Object.freeze([700, 450]), r: 140, edge: 70 }),
      Object.freeze({ id: 'cutting-works', name: 'The Cutting Works', at: Object.freeze([-1500, -900]), r: 240, edge: 90 }),
      Object.freeze({ id: 'glass-garden', name: 'The Glass Garden', at: Object.freeze([-600, -2400]), r: 160, edge: 70 }),
    ]),
    palette: Object.freeze({ low: '#cfdde8', high: '#f2f6fa', rock: '#6f8296', accent: '#a9d3ea', skyLow: '#dfeaf4', skyHigh: '#3f7fc4' }),
    clutter: Object.freeze([Object.freeze({ kind: 'rock', perKm2: 26 }), Object.freeze({ kind: 'spire', perKm2: 5, size: 0.5 })]),
    landmarks: Object.freeze([
      Object.freeze({ id: 'lantern-station', at: 'lantern-station', parts: Object.freeze([model('station', 46, { centre: true, ultra: `${G}-station.ultra.glb` })]) }),
      Object.freeze({ id: 'cutting-works', at: 'cutting-works', parts: Object.freeze([model('icecut', 48, { centre: true, ultra: `${G}-icecut.ultra.glb` }), model('ice-forms', 40, { count: 3, inner: 0.4, outer: 0.85 })]) }),
      Object.freeze({ id: 'glass-garden', at: 'glass-garden', parts: Object.freeze([model('ice-forms', 72, { centre: true }), model('ice-forms', 56, { count: 6, inner: 0.35, outer: 0.9 })]) }),
    ]),
  }),
});
