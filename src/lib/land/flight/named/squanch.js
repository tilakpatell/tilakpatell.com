// squanch: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// Planet Squanch: warm sea and soft green land. Its base is a temperate ocean world of an M star with one moon,
// 6,079 km in radius at 300 K and 0.81 bar.
export default Object.freeze({
  id: 'squanch',
  on: false,
  ground: 1,
  base: 'u1:mw:13483:3',
  astra: Object.freeze({ r: 6079 }),
  spot: Object.freeze({ lat: 12, lon: -147 }),
  style: 'rick-and-morty',
  needs: Object.freeze(['the show\'s style layer on Astra\'s ground: its palette, its shapes and its own plants as real materials under real light (the named worlds lane)']),
});
