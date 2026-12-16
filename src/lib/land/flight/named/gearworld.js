// gearworld: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// Gear World: a city of gears over rust-red ground. Its base is a desert planet of a K star, 6,112 km in radius
// at 300 K and 1.75 bar, hazy; no generated world is a city of gears, so the gears are its places and its materials.
export default Object.freeze({
  id: 'gearworld',
  on: false,
  ground: 1,
  base: 'u1:mw:2869:4',
  astra: Object.freeze({ r: 6112 }),
  spot: Object.freeze({ lat: 12, lon: -170 }),
  style: 'rick-and-morty',
  needs: Object.freeze(['the show\'s style layer on Astra\'s ground: its palette, its shapes and its own plants as real materials under real light (the named worlds lane)', 'a ground of plate and gear teeth as its own materials (the ground and cover lane, a world\'s `materials`)']),
});
