// birdworld: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// Bird World: a flooded basin of tall rock and nests. Its base is a temperate ocean world of an M star, 6,415 km
// in radius at 295 K and 1.48 bar; Astra makes no wet world under 55 % sea, so it is wetter than the atlas says.
export default Object.freeze({
  id: 'birdworld',
  on: false,
  ground: 1,
  base: 'u1:mw:7195:1',
  astra: Object.freeze({ r: 6415 }),
  spot: Object.freeze({ lat: 12, lon: -170 }),
  style: 'rick-and-morty',
  needs: Object.freeze(['the show\'s style layer on Astra\'s ground: its palette, its shapes and its own plants as real materials under real light (the named worlds lane)', 'one large pale banded moon twice its sun across: the base has none (the sky lane)']),
});
