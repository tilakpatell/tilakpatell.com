// endor: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// Endor: the forest moon, 4,900 km across, under a ringed giant. Its base is the third moon of a ringed gas
// giant of a K star, 2,622 km in radius at 285 K and 1.7 bar; it turns once in 18 hours where its base is locked.
export default Object.freeze({
  id: 'endor',
  on: false,
  ground: 1,
  base: 'u1:mw:16774:2:2',
  astra: Object.freeze({ r: 2450, cloud: 0.4, spin: 0.75, tilt: 3 }),
  spot: Object.freeze({ lat: 20, lon: 30 }),
  style: null,
  needs: Object.freeze(['a forest of trees tens of metres tall as cover that holds at eye level (the ground and cover lane)', 'a second sun in Astra\'s sky and light (the clouds and weather lane)']),
});
