// kamino: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// Kamino: a storm-covered ocean of 19,490 km across, its cities on stilts. Its base is an ocean super-Earth of a K
// star, 9,741 km in radius at 283 K and 1.51 bar.
export default Object.freeze({
  id: 'kamino',
  on: false,
  ground: 1,
  base: 'u1:mw:16672:2',
  astra: Object.freeze({ r: 9744, cloud: 0.95, spin: 1.1, tilt: 6 }),
  spot: Object.freeze({ lat: -35, lon: 150 }),
  afloat: true,
  style: null,
  needs: Object.freeze(['a storm sea with breaking swell and rain to the horizon (the sea lane; the clouds and weather lane)']),
});
