// nuptia: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// Nuptia 4: a clear, temperate world. Its base is a temperate ocean world of a G star, 5,955 km in radius at
// 290 K and 1.0 bar, its air the clearest of the ten; wetter than the atlas says.
export default Object.freeze({
  id: 'nuptia',
  on: false,
  ground: 1,
  base: 'u1:mw:3966:5',
  astra: Object.freeze({ r: 5955 }),
  spot: Object.freeze({ lat: 12, lon: -147 }),
  style: 'rick-and-morty',
  needs: Object.freeze(['the show\'s style layer on Astra\'s ground: its palette, its shapes and its own plants as real materials under real light (the named worlds lane)']),
});
