// thalmere: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// Thalmere: a world new to the site and the site's own, of the ocean kind (a sea round the whole planet, low
// islands, temperate, its people's town standing in the water). 13,600 km across under broken cloud. Its base is a
// temperate ocean world of a G star with two moons, 6,806 km in radius at 284 K and 1.82 bar, 78 % sea; its spot is
// open water at 12° N 98° W, no land within 2.5 km and islands up to 124 m high on half the horizon at 7.5 km
// (`node scripts/named-astra-spot.mjs --base u1:mw:10189:2 --r 6800 --sea --view 2.5`). Afloat: Astra's sea is its
// datum, so each place stands at the waterline, exactly where it is written.
// Its people harvest the tides: a harbour of halls roofed with upturned hulls in verdigris copper scales, each with
// its rotor-sail towers, a tide beacon of coral-stone drums (both made for it, Meshy), and a field of real sea
// stacks scanned in Donegal (Sketchfab, CC BY: public/games/credits.json has each).
const G = 'models/gen3d/atlas-thalmere';
const model = (name, metres, more = {}) => Object.freeze({ url: `/${G}-${name}.glb`, hq: `${G}-${name}.hq.glb`, lo: `${G}-${name}.lo.glb`, metres, along: 'max', count: 1, ...more });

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
      Object.freeze({ id: 'sailhalls', at: 'sailhalls', parts: Object.freeze([model('sailhall', 96, { centre: true, lift: -1.2, ultra: `${G}-sailhall.ultra.glb` }), model('sailhall', 62, { count: 5, inner: 0.42, outer: 0.95, lift: -0.8, ultra: `${G}-sailhall.ultra.glb` })]) }),
      Object.freeze({ id: 'tide-beacon', at: 'tide-beacon', parts: Object.freeze([model('beacon', 74, { centre: true, along: 'y', lift: -1.5, ultra: `${G}-beacon.ultra.glb` })]) }),
      Object.freeze({ id: 'the-stacks', at: 'the-stacks', parts: Object.freeze([model('stacks', 150, { centre: true, lift: -4 }), model('stacks', 90, { count: 4, inner: 0.4, outer: 0.95, lift: -2.5 })]) }),
    ]),
  }),
});
