// mandalore: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// Mandalore: a pale desert of 9,200 km across, its plains burnt to glass, two moons. Its base is a desert planet
// of a G star with two moons, 4,591 km in radius at 298 K and 0.46 bar.
export default Object.freeze({
  id: 'mandalore',
  on: false,
  ground: 1,
  base: 'u1:mw:28027:1',
  astra: Object.freeze({ r: 4600, tint: 0xd9d4c4, cloud: 0.04, spin: 0.79, tilt: 19 }),
  spot: Object.freeze({ lat: -8, lon: 115 }),
  style: null,
  needs: Object.freeze(['glassed plains, pale and half mirror, as a ground material of its own (the ground and cover lane)']),
});
