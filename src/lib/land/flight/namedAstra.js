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
//   style   a style layer's name (when a world has an art style: 'rick-and-morty'), or null: photoreal. The
//           layer itself is not built yet: a world that names one says so in its needs
//   needs   what Astra cannot draw yet for it, each a line naming the lane: a world with a need stays off
//   site    for a world new to the site, one Astra alone draws (no row in planetTables.js's WORLDS): its own
//           hand-made half, { name, type, pois, palette, clutter?, pits?, landmarks?, hero?, suns? } as a WORLDS row
//           writes them. Off, the site has no such world (its id flies nothing); on, or asked for, it is Astra's
//
// A world is its own file, ./named/<id>.js (its default export the row); ./named/index.js gathers them, made by
// `node scripts/named-index.mjs`, never by hand. So adding a world edits no shared line.
//
// NAMED_ASTRA → the rows, sorted by id; namedRow(id) → a world's row, or null
// namedSiteOf(id) → { id, ...site } for a world that carries its own site half, or null
import { ROWS } from './named/index.js';

export const NAMED_ASTRA = ROWS;

const BY_ID = new Map(NAMED_ASTRA.map((r) => [r.id, r]));
export const namedRow = (id) => BY_ID.get(id) ?? null;
export const namedSiteOf = (id) => (BY_ID.get(id)?.site ? { id, ...BY_ID.get(id).site } : null);
