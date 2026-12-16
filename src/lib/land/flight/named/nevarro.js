// nevarro: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// Nevarro: a volcanic world gone quiet, black flows and steam, 8,000 km across, two moons. Its base is a desert
// planet of a G star with two moons, 4,001 km in radius at 370 K and 0.54 bar.
export default Object.freeze({
  id: 'nevarro',
  on: false,
  ground: 1,
  base: 'u1:mw:10419:3',
  astra: Object.freeze({ r: 4000, tint: 0x3a3532, cloud: 0.08, spin: 1.2, tilt: 28 }),
  spot: Object.freeze({ lat: 10, lon: -170 }),
  style: null,
  needs: Object.freeze(['cooled black flows, crust plates and steam vents (the lava lane)']),
});
