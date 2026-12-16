// naboo: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// Naboo: a green world of 12,120 km across, grass plains, lakes and swamp under a mild sky, three moons. Its base
// is a temperate ocean world of a G star with three moons, 6,064 km in radius at 300 K and 1.15 bar.
export default Object.freeze({
  id: 'naboo',
  on: false,
  ground: 1,
  base: 'u1:mw:17546:1',
  astra: Object.freeze({ r: 6060, cloud: 0.42, spin: 1.08, tilt: 12 }),
  spot: Object.freeze({ lat: 24, lon: -70 }),
  style: null,
  needs: Object.freeze(['grass plains and lake shores as cover that holds at eye level (the ground and cover lane)']),
});
