// purge: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// The Purge Planet: dry farmland under a pale haze. Its base is a desert planet of an M star with one moon,
// 5,901 km in radius at 293 K and 0.79 bar.
export default Object.freeze({
  id: 'purge',
  on: false,
  ground: 1,
  base: 'u1:mw:18017:1',
  astra: Object.freeze({ r: 5901 }),
  spot: Object.freeze({ lat: 12, lon: -170 }),
  style: 'rick-and-morty',
  needs: Object.freeze(['the show\'s style layer on Astra\'s ground: its palette, its shapes and its own plants as real materials under real light (the named worlds lane)']),
});
