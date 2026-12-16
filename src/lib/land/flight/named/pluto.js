// pluto: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// Pluto: 2,376 km across, nitrogen ice under a thread of air. Astra's smallest frozen planet is 2,864 km in radius;
// its base is that one, of a G star with one moon at 56 K, drawn at Pluto's own radius.
export default Object.freeze({
  id: 'pluto',
  on: false,
  ground: 1,
  base: 'u1:mw:11986:5',
  astra: Object.freeze({ r: 1188 }),
  spot: Object.freeze({ lat: 12, lon: -101 }),
  style: 'rick-and-morty',
  needs: Object.freeze(['the show\'s style layer on Astra\'s ground: its palette, its shapes and its own plants as real materials under real light (the named worlds lane)', 'a world\'s own mass and air in its row: Pluto borrows a planet two and a half times its radius (the named worlds lane)']),
});
