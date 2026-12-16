// kashyyyk: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// Kashyyyk: a forest world of 12,765 km across, three moons, its trees hundreds of metres tall. Its base is a
// temperate ocean world of a K star with three moons, 6,423 km in radius at 302 K and 1.09 bar.
export default Object.freeze({
  id: 'kashyyyk',
  on: false,
  ground: 1,
  base: 'u1:mw:13216:7',
  astra: Object.freeze({ r: 6382, cloud: 0.5, spin: 1.08, tilt: 21 }),
  spot: Object.freeze({ lat: 10, lon: -170 }),
  style: null,
  needs: Object.freeze(['wroshyr trees hundreds of metres tall as cover (the ground and cover lane)']),
});
