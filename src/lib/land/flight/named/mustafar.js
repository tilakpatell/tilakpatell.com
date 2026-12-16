// mustafar: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// Mustafar: a small lava world, rivers of fire under a black sky. Its base is a lava world of a K star, 2,777 km
// in radius at 1,584 K, airless; Mustafar itself is 4,200 km across with a thin ash air.
export default Object.freeze({
  id: 'mustafar',
  on: false,
  ground: 1,
  base: 'u1:mw:17801:0',
  astra: Object.freeze({ r: 2100, cloud: 0.1 }),
  spot: Object.freeze({ lat: 10, lon: -170 }),
  style: null,
  needs: Object.freeze(['lava rivers and falls on black basalt, lit air and fume (the lava lane)', 'a thin ash air on an airless base: a named world\'s air set in its row (the named worlds lane)']),
});
