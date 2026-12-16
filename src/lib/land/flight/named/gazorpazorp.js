// gazorpazorp: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// The Rick and Morty worlds (the weather lane's table, docs/superpowers/evidence/rm-astra-rows/: each the world in
// Astra's catalogue nearest its atlas entry). Each keeps its show's art direction as a style on Astra's ground.
// Gazorpazorp: a level dust plain with mesas under an amber sky. Its base is a desert planet of a K star, 5,768 km
// in radius at 304 K and 1.05 bar, hazy; its dust is the atlas's own orange.
export default Object.freeze({
  id: 'gazorpazorp',
  on: false,
  ground: 1,
  base: 'u1:mw:4091:4',
  astra: Object.freeze({ r: 5768, tint: 0xdc9030 }),
  spot: Object.freeze({ lat: 12, lon: -170 }),
  style: 'rick-and-morty',
  needs: Object.freeze(['the show\'s style layer on Astra\'s ground: its palette, its shapes and its own plants as real materials under real light (the named worlds lane)', 'its giant red-brown neighbour in the sky: the base has no such companion (the sky lane)']),
});
