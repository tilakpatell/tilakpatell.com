// yavin: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// Yavin 4: the jungle moon of the red giant Yavin, 10,200 km across. No moon of a giant in the 40,000 systems
// searched is that large and warm: its base is the largest wet moon found, 3,050 km in radius at 283 K under a
// gas giant of an A star, drawn at Yavin 4's own radius, so its gravity and air are the smaller moon's until a
// better base is found.
export default Object.freeze({
  id: 'yavin',
  on: false,
  ground: 1,
  base: 'u1:mw:15803:3:3',
  astra: Object.freeze({ r: 5100, cloud: 0.5, spin: 1.0, tilt: 2 }),
  spot: Object.freeze({ lat: 0, lon: 96 }),
  style: null,
  needs: Object.freeze(['jungle canopy as cover that holds at eye level (the ground and cover lane)', 'a base of its own size: a named world\'s mass and air set in its row, not borrowed (the named worlds lane)']),
});
