// hoth: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// Hoth: an ice world of 7,200 km across, snow plains and glaciers under a hard blue sky, three moons. Its base is
// a frozen ocean world of a G star with three moons, 3,640 km in radius at 200 K and 0.69 bar. The multiplayer fly
// check flies Hoth: its switch is told to the orchestrator before it turns.
export default Object.freeze({
  id: 'hoth',
  on: false,
  ground: 1,
  base: 'u1:mw:27563:2',
  astra: Object.freeze({ r: 3600, cloud: 0.35, spin: 0.96, tilt: 13 }),
  spot: Object.freeze({ lat: 10, lon: -170 }),
  style: null,
  needs: Object.freeze(['snow and blue glacier ice as its own materials, wind-cut drifts that hold at eye level (the ground and cover lane)']),
});
