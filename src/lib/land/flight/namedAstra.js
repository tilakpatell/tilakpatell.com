// The named worlds drawn by Astra: one authored row a world (the owner, 2026-12-15: "draw the custom planets with
// astra too for rick and morty worlds. and star wars planets"). Data alone; ./namedSpec.js makes a world and a
// spec of a row. docs/superpowers/specs/2026-12-15-named-worlds-on-astras-ground-design.md has the shape's reasons.
//
// A row:
//   id      the site's id (planetTables.js's WORLDS): routes, saves and builds keep it
//   on      this world's own switch: off, its spec is the hand-made one, to the byte
//   ground  this world's ground version once on (builds made on an older ground take their height again)
//   base    the Astra world it rides on, chosen by hand and written here, never a seed's luck: its star, orbit,
//           moons and what follows from its mass are that world's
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
]);

const BY_ID = new Map(NAMED_ASTRA.map((r) => [r.id, r]));
export const namedRow = (id) => BY_ID.get(id) ?? null;
