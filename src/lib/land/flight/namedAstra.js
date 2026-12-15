// The named worlds drawn by Astra: one authored row a world (the owner, 2026-12-15: "draw the custom planets with
// astra too for rick and morty worlds. and star wars planets"). Data alone; ./namedSpec.js makes a world and a
// spec of a row. docs/superpowers/specs/2026-12-15-named-worlds-on-astras-ground-design.md has the shape's reasons.
//
// A row:
//   id      the site's id (planetTables.js's WORLDS): routes, saves and builds keep it
//   on      this world's own switch: off, its spec is the hand-made one, to the byte
//   ground  this world's ground version once on (builds made on an older ground take their height again)
//   base    the Astra world it rides on, chosen by hand and written here, never a seed's luck: its star, orbit,
//           moons and what follows from its mass are that world's. A moon of a giant for a world that is one
//           (Endor, Yavin 4): the giant in its sky is the base's own
//   astra   what is this planet's own, over the base, in Astra's names and units: r (km), tint, cloud, spin (days),
//           tilt (degrees), temp and eq (K), ocean, ice, air, ray, pressure, world: { haze, … }
//   spot    { lat, lon } in degrees: where the world's origin, the visitor's old (0, 0), stands on the sphere
//   style   a style layer's name (./worldStyles.js, when a world has an art style), or null: photoreal
//   needs   what Astra cannot draw yet for it, each a line naming the lane: a world with a need stays off
//
// NAMED_ASTRA → the rows; namedRow(id) → a world's row, or null

export const NAMED_ASTRA = Object.freeze([
  // Tatooine: a dry world of 10,465 km across under a thin, dusty air, three moons, one hot season all year.
  // Its base is a desert planet of a K star with three moons, 5,450 km in radius at 321 K and 0.97 bar.
  Object.freeze({
    id: 'tatooine',
    on: false,
    ground: 1,
    base: 'u1:mw:3360:6',
    astra: Object.freeze({ r: 5232, tint: 0xd9b47a, cloud: 0.03, spin: 0.96, tilt: 12 }),
    spot: Object.freeze({ lat: 18, lon: -32 }),
    style: null,
    needs: Object.freeze(['a second sun in Astra\'s sky and light: Astra draws one star a system (the sky lane)']),
  }),
  // Geonosis: a hot, dry, rust-red world of 11,370 km across, rock spires and canyons under a thin air. Its base
  // is a desert planet of an F star, 5,686 km in radius at 338 K and 0.78 bar, two moons. Its rings of rock are
  // not drawn: Astra rings its giants alone.
  Object.freeze({
    id: 'geonosis',
    on: false,
    ground: 1,
    base: 'u1:mw:14150:1',
    astra: Object.freeze({ r: 5685, tint: 0xb5603a, cloud: 0.02, spin: 1.25, tilt: 13 }),
    spot: Object.freeze({ lat: 11, lon: 42 }),
    style: null,
    needs: Object.freeze(['rings of rock round a dry world: Astra rings its giants alone (the sky lane)', 'spires and canyon walls with strata (the ground and cover lane)']),
  }),
  // Mandalore: a pale desert of 9,200 km across, its plains burnt to glass, two moons. Its base is a desert planet
  // of a G star with two moons, 4,591 km in radius at 298 K and 0.46 bar.
  Object.freeze({
    id: 'mandalore',
    on: false,
    ground: 1,
    base: 'u1:mw:28027:1',
    astra: Object.freeze({ r: 4600, tint: 0xd9d4c4, cloud: 0.04, spin: 0.79, tilt: 19 }),
    spot: Object.freeze({ lat: -8, lon: 115 }),
    style: null,
    needs: Object.freeze(['glassed plains, pale and half mirror, as a ground material of its own (the ground and cover lane)']),
  }),
  // Naboo: a green world of 12,120 km across, grass plains, lakes and swamp under a mild sky, three moons. Its base
  // is a temperate ocean world of a G star with three moons, 6,064 km in radius at 300 K and 1.15 bar.
  Object.freeze({
    id: 'naboo',
    on: false,
    ground: 1,
    base: 'u1:mw:17546:1',
    astra: Object.freeze({ r: 6060, cloud: 0.42, spin: 1.08, tilt: 12 }),
    spot: Object.freeze({ lat: 24, lon: -70 }),
    style: null,
    needs: Object.freeze(['grass plains and lake shores as cover that holds at eye level (the ground and cover lane)']),
  }),
  // Lothal: a world of open grassland and stone cones, 11,814 km across, two moons. Its base is a temperate ocean
  // world of a G star with two moons, 5,907 km in radius at 296 K and 0.67 bar.
  Object.freeze({
    id: 'lothal',
    on: false,
    ground: 1,
    base: 'u1:mw:16656:4',
    astra: Object.freeze({ r: 5907, cloud: 0.3, spin: 1.0, tilt: 9 }),
    spot: Object.freeze({ lat: -12, lon: 3 }),
    style: null,
    needs: Object.freeze(['tall grass as cover that holds at eye level, and its stone cones (the ground and cover lane)']),
  }),
  // Endor: the forest moon, 4,900 km across, under a ringed giant. Its base is the third moon of a ringed gas
  // giant of a K star, 2,622 km in radius at 285 K and 1.7 bar; it turns once in 18 hours where its base is locked.
  Object.freeze({
    id: 'endor',
    on: false,
    ground: 1,
    base: 'u1:mw:16774:2:2',
    astra: Object.freeze({ r: 2450, cloud: 0.4, spin: 0.75, tilt: 3 }),
    spot: Object.freeze({ lat: 20, lon: 30 }),
    style: null,
    needs: Object.freeze(['a forest of trees tens of metres tall as cover that holds at eye level (the ground and cover lane)', 'a second sun in Astra\'s sky and light (the clouds and weather lane)']),
  }),
  // Yavin 4: the jungle moon of the red giant Yavin, 10,200 km across. No moon of a giant in the 40,000 systems
  // searched is that large and warm: its base is the largest wet moon found, 3,050 km in radius at 283 K under a
  // gas giant of an A star, drawn at Yavin 4's own radius, so its gravity and air are the smaller moon's until a
  // better base is found.
  Object.freeze({
    id: 'yavin',
    on: false,
    ground: 1,
    base: 'u1:mw:15803:3:3',
    astra: Object.freeze({ r: 5100, cloud: 0.5, spin: 1.0, tilt: 2 }),
    spot: Object.freeze({ lat: 0, lon: 96 }),
    style: null,
    needs: Object.freeze(['jungle canopy as cover that holds at eye level (the ground and cover lane)', 'a base of its own size: a named world\'s mass and air set in its row, not borrowed (the named worlds lane)']),
  }),
]);

const BY_ID = new Map(NAMED_ASTRA.map((r) => [r.id, r]));
export const namedRow = (id) => BY_ID.get(id) ?? null;
