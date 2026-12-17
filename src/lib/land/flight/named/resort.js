// resort: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// The Immortality Field Resort: a cool, mild world of lawns and water. Its base is a temperate ocean world of an
// M star with one moon, 6,630 km in radius at 279 K and 0.98 bar.
export default Object.freeze({
  id: 'resort',
  on: false,
  ground: 1,
  base: 'u1:mw:5932:4',
  astra: Object.freeze({ r: 6630 }),
  spot: Object.freeze({ lat: 12, lon: -170 }),
  style: 'rick-and-morty',
  needs: Object.freeze(['the show\'s style layer on Astra\'s ground: its palette, its shapes and its own plants as real materials under real light (the named worlds lane)']),
});
