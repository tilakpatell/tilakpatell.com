// cronenberg: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// Earth C-137, the Cronenberg world: an Earth. Its base is a temperate ocean world of an M star, 6,000 km in
// radius at 288 K and 0.96 bar; the atlas gives it one moon and a G-type sun, which the base has not.
export default Object.freeze({
  id: 'cronenberg',
  on: true,
  ground: 1,
  base: 'u1:mw:16470:3',
  astra: Object.freeze({ r: 6371 }),
  spot: Object.freeze({ lat: 12, lon: -170 }),
  style: 'rick-and-morty',
  // (on since 2026-12-16: what it still lacks, a G-type sun and one moon, is in
  // docs/superpowers/left/c137/earth-c-137-on-astra.md)
  needs: Object.freeze([]),
});
