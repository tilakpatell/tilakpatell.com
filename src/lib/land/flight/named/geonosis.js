// geonosis: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// Geonosis: a hot, dry, rust-red world of 11,370 km across, rock spires and canyons under a thin air. Its base
// is a desert planet of an F star, 5,686 km in radius at 338 K and 0.78 bar, two moons. Its rings of rock are
// not drawn: Astra rings its giants alone.
export default Object.freeze({
  id: 'geonosis',
  on: false,
  ground: 1,
  base: 'u1:mw:14150:1',
  astra: Object.freeze({ r: 5685, tint: 0xb5603a, cloud: 0.02, spin: 1.25, tilt: 13 }),
  spot: Object.freeze({ lat: 11, lon: 42 }),
  style: null,
  needs: Object.freeze(['rings of rock round a dry world: Astra rings its giants alone (the sky lane)', 'spires and canyon walls with strata (the ground and cover lane)']),
});
