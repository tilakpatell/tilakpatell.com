// snakeplanet: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// Snake Planet: hot jungle and river. Its base is a temperate ocean world of a K star with one moon, 6,647 km in
// radius at 305 K and 1.12 bar; wetter than the atlas says.
export default Object.freeze({
  id: 'snakeplanet',
  on: false,
  ground: 1,
  base: 'u1:mw:16206:2',
  astra: Object.freeze({ r: 6647 }),
  spot: Object.freeze({ lat: 12, lon: -147 }),
  style: 'rick-and-morty',
  needs: Object.freeze(['the show\'s style layer on Astra\'s ground: its palette, its shapes and its own plants as real materials under real light (the named worlds lane)', 'jungle as cover that holds at eye level (the ground and cover lane)']),
});
