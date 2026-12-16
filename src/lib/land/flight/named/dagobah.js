// dagobah: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// Dagobah: a swamp world of 8,900 km across under cloud and mist. Its base is a temperate ocean world of an M
// star, 4,448 km in radius at 297 K and 1.76 bar.
export default Object.freeze({
  id: 'dagobah',
  on: false,
  ground: 1,
  base: 'u1:mw:18311:4',
  astra: Object.freeze({ r: 4450, cloud: 0.9, spin: 0.96, tilt: 4, world: Object.freeze({ haze: 0.8 }) }),
  spot: Object.freeze({ lat: 10, lon: -153 }),
  style: null,
  needs: Object.freeze(['marsh, standing water and gnarled trees as cover, and mist that sits in the hollows (the ground and cover lane; the clouds and weather lane)']),
});
