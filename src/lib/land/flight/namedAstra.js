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
//   afloat  true for a world whose origin and places stand over open water (Kamino's platforms): none is moved
//           to land, and its spot is chosen over the sea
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
  // Hoth: an ice world of 7,200 km across, snow plains and glaciers under a hard blue sky, three moons. Its base is
  // a frozen ocean world of a G star with three moons, 3,640 km in radius at 200 K and 0.69 bar. The multiplayer fly
  // check flies Hoth: its switch is told to the orchestrator before it turns.
  Object.freeze({
    id: 'hoth',
    on: false,
    ground: 1,
    base: 'u1:mw:27563:2',
    astra: Object.freeze({ r: 3600, cloud: 0.35, spin: 0.96, tilt: 13 }),
    spot: Object.freeze({ lat: 10, lon: -170 }),
    style: null,
    needs: Object.freeze(['snow and blue glacier ice as its own materials, wind-cut drifts that hold at eye level (the ground and cover lane)']),
  }),
  // Sorgan: a quiet world of forest and shallow ponds, 9,000 km across. Its base is a temperate ocean world of an
  // F star, 4,504 km in radius at 285 K and 1.24 bar.
  Object.freeze({
    id: 'sorgan',
    on: false,
    ground: 1,
    base: 'u1:mw:23030:2',
    astra: Object.freeze({ r: 4500, cloud: 0.4, spin: 1.1, tilt: 12 }),
    spot: Object.freeze({ lat: 10, lon: -170 }),
    style: null,
    needs: Object.freeze(['forest and reed ponds as cover that holds at eye level (the ground and cover lane)']),
  }),
  // Scarif: a warm ocean world of low islands and reefs, 9,000 km across. Its base is a temperate ocean world of a
  // G star, 4,497 km in radius at 311 K and 1.69 bar.
  Object.freeze({
    id: 'scarif',
    on: false,
    ground: 1,
    base: 'u1:mw:13333:3',
    astra: Object.freeze({ r: 4500, cloud: 0.35, spin: 1.0, tilt: 9 }),
    spot: Object.freeze({ lat: 10, lon: -170 }),
    style: null,
    needs: Object.freeze(['shallow clear sea over sand and reef, and palms (the sea lane; the ground and cover lane)']),
  }),
  // Kashyyyk: a forest world of 12,765 km across, three moons, its trees hundreds of metres tall. Its base is a
  // temperate ocean world of a K star with three moons, 6,423 km in radius at 302 K and 1.09 bar.
  Object.freeze({
    id: 'kashyyyk',
    on: false,
    ground: 1,
    base: 'u1:mw:13216:7',
    astra: Object.freeze({ r: 6382, cloud: 0.5, spin: 1.08, tilt: 21 }),
    spot: Object.freeze({ lat: 10, lon: -170 }),
    style: null,
    needs: Object.freeze(['wroshyr trees hundreds of metres tall as cover (the ground and cover lane)']),
  }),
  // Dagobah: a swamp world of 8,900 km across under cloud and mist. Its base is a temperate ocean world of an M
  // star, 4,448 km in radius at 297 K and 1.76 bar.
  Object.freeze({
    id: 'dagobah',
    on: false,
    ground: 1,
    base: 'u1:mw:18311:4',
    astra: Object.freeze({ r: 4450, cloud: 0.9, spin: 0.96, tilt: 4, world: Object.freeze({ haze: 0.8 }) }),
    spot: Object.freeze({ lat: 10, lon: -153 }),
    style: null,
    needs: Object.freeze(['marsh, standing water and gnarled trees as cover, and mist that sits in the hollows (the ground and cover lane; the clouds and weather lane)']),
  }),
  // Kamino: a storm-covered ocean of 19,490 km across, its cities on stilts. Its base is an ocean super-Earth of a K
  // star, 9,741 km in radius at 283 K and 1.51 bar.
  Object.freeze({
    id: 'kamino',
    on: false,
    ground: 1,
    base: 'u1:mw:16672:2',
    astra: Object.freeze({ r: 9744, cloud: 0.95, spin: 1.1, tilt: 6 }),
    spot: Object.freeze({ lat: -35, lon: 150 }),
    afloat: true,
    style: null,
    needs: Object.freeze(['a storm sea with breaking swell and rain to the horizon (the sea lane; the clouds and weather lane)']),
  }),
  // Mustafar: a small lava world, rivers of fire under a black sky. Its base is a lava world of a K star, 2,777 km
  // in radius at 1,584 K, airless; Mustafar itself is 4,200 km across with a thin ash air.
  Object.freeze({
    id: 'mustafar',
    on: false,
    ground: 1,
    base: 'u1:mw:17801:0',
    astra: Object.freeze({ r: 2100, cloud: 0.1 }),
    spot: Object.freeze({ lat: 10, lon: -170 }),
    style: null,
    needs: Object.freeze(['lava rivers and falls on black basalt, lit air and fume (the lava lane)', 'a thin ash air on an airless base: a named world\'s air set in its row (the named worlds lane)']),
  }),
  // Nevarro: a volcanic world gone quiet, black flows and steam, 8,000 km across, two moons. Its base is a desert
  // planet of a G star with two moons, 4,001 km in radius at 370 K and 0.54 bar.
  Object.freeze({
    id: 'nevarro',
    on: false,
    ground: 1,
    base: 'u1:mw:10419:3',
    astra: Object.freeze({ r: 4000, tint: 0x3a3532, cloud: 0.08, spin: 1.2, tilt: 28 }),
    spot: Object.freeze({ lat: 10, lon: -170 }),
    style: null,
    needs: Object.freeze(['cooled black flows, crust plates and steam vents (the lava lane)']),
  }),
]);

const BY_ID = new Map(NAMED_ASTRA.map((r) => [r.id, r]));
export const namedRow = (id) => BY_ID.get(id) ?? null;
