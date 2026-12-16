// sorgan: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// Sorgan: a quiet world of forest and shallow ponds, 9,000 km across. Its base is a temperate ocean world of an
// F star, 4,504 km in radius at 285 K and 1.24 bar.
export default Object.freeze({
  id: 'sorgan',
  on: false,
  ground: 1,
  base: 'u1:mw:23030:2',
  astra: Object.freeze({ r: 4500, cloud: 0.4, spin: 1.1, tilt: 12 }),
  spot: Object.freeze({ lat: 10, lon: -170 }),
  style: null,
  needs: Object.freeze(['forest and reed ponds as cover that holds at eye level (the ground and cover lane)']),
});
