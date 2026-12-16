// lothal: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// Lothal: a world of open grassland and stone cones, 11,814 km across, two moons. Its base is a temperate ocean
// world of a G star with two moons, 5,907 km in radius at 296 K and 0.67 bar.
export default Object.freeze({
  id: 'lothal',
  on: false,
  ground: 1,
  base: 'u1:mw:16656:4',
  astra: Object.freeze({ r: 5907, cloud: 0.3, spin: 1.0, tilt: 9 }),
  spot: Object.freeze({ lat: -12, lon: 3 }),
  style: null,
  needs: Object.freeze(['tall grass as cover that holds at eye level, and its stone cones (the ground and cover lane)']),
});
