// tatooine: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// Tatooine: a dry world of 10,465 km across under a thin, dusty air, three moons, one hot season all year.
// Its base is a desert planet of a K star with three moons, 5,450 km in radius at 321 K and 0.97 bar.
export default Object.freeze({
  id: 'tatooine',
  on: false,
  ground: 1,
  base: 'u1:mw:3360:6',
  astra: Object.freeze({ r: 5232, tint: 0xd9b47a, cloud: 0.03, spin: 0.96, tilt: 12 }),
  spot: Object.freeze({ lat: 18, lon: -32 }),
  style: null,
  needs: Object.freeze(['a second sun in Astra\'s sky and light: Astra draws one star a system (the sky lane)']),
});
