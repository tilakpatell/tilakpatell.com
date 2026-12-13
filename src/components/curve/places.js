// The Central Finite Curve's places, in the Curve's own frame: the Citadel
// at nought, its sun over it, and the ten worlds where the universe map's
// pocket puts them (layout.js's POSITIONS) less the pocket's origin, so the
// Curve is the pocket it was, with the Citadel at its heart. Pure numbers.
//
// CURVE_EDGE: the wall's radius (the pocket's edge)
// PLACES: [{ id, label, at: [x, y, z], r, reach, to, big?, swatch }] (swatch: its colour on the chart, the map's own)
// SUN: { at, r }
// placeById(id) → place | null; startOf(id) → place (the Citadel for anything unknown)
// entryFrom(ship) → the place nearest where a ship came into the map's old pocket

import { MOONS } from '../universe/universes';
import { POSITIONS, SECTORS } from '../universe/layout';

const POCKET = SECTORS.rickmorty;
export const CURVE_EDGE = POCKET.edge;
const less = (at) => at.map((v, i) => v - POCKET.origin[i]);

// (a world's reach: how far round it counts as being at it, as the map's 1.4)
const REACH = 1.4;
const CITADEL = { id: 'citadel', label: 'The Citadel', at: [0, 0, 0], r: 60, reach: 60 * REACH, to: '/c-137/citadel', swatch: '#e8f3ef' };

export const PLACES = Object.freeze([
  CITADEL,
  ...MOONS.map((m) => ({ id: m.id, label: m.label, at: less(POSITIONS[m.id]), r: m.size, reach: m.size * REACH, to: m.to, big: Boolean(m.big), swatch: m.swatch })),
]);
export const SUN = Object.freeze({ at: [0, 1000, 0], r: 80 });

const BY_ID = new Map(PLACES.map((p) => [p.id, p]));
export const placeById = (id) => BY_ID.get(id) ?? null;
// ship.step has already distinguished an impact from a gentle bump.
export function crashPlace(events) {
  const impact = events.find((event) => event.type === 'crash' && BY_ID.has(event.id));
  return impact ? placeById(impact.id) : null;
}
export const startOf = (id) => placeById(id) ?? CITADEL;

// Where the Curve opens for a ship that came through into the map's old
// pocket (`ship`: where it came out, on the map's coordinates): the place
// nearest it there, the gun's world or the Citadel by the portal home.
// entryFrom(ship) → a place's id
export function entryFrom(ship) {
  if (!ship) return CITADEL.id;
  const x = ship.x - POCKET.origin[0];
  const y = ship.y - POCKET.origin[1];
  const z = ship.z - POCKET.origin[2];
  let best = CITADEL;
  let gap = Infinity;
  for (const p of PLACES) {
    const d = Math.hypot(x - p.at[0], y - p.at[1], z - p.at[2]) - p.r;
    if (d < gap) {
      gap = d;
      best = p;
    }
  }
  return best.id;
}
