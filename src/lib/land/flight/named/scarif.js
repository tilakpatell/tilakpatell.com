// scarif: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// Scarif: a warm ocean world of low islands and reefs, 9,000 km across. Its base is a temperate ocean world of a
// G star, 4,497 km in radius at 311 K and 1.69 bar.
export default Object.freeze({
  id: 'scarif',
  on: false,
  ground: 1,
  base: 'u1:mw:13333:3',
  astra: Object.freeze({ r: 4500, cloud: 0.35, spin: 1.0, tilt: 9 }),
  spot: Object.freeze({ lat: 10, lon: -170 }),
  style: null,
  needs: Object.freeze(['shallow clear sea over sand and reef, and palms (the sea lane; the ground and cover lane)']),
});
