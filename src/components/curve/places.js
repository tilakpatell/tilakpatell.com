// The Central Finite Curve's places, in the Curve's own frame: the Citadel
// at nought, its sun over it, and the ten worlds where the universe map's
// pocket puts them (layout.js's POSITIONS) less the pocket's origin, so the
// Curve is the pocket it was, with the Citadel at its heart. Pure numbers.
//
// CURVE_EDGE: the wall's radius (the pocket's edge)
// PLACES: [{ id, label, at: [x, y, z], r, reach, to, big? }]
// SUN: { at, r }
// placeById(id) → place | null; startOf(id) → place (the Citadel for anything unknown)

import { MOONS } from '../universe/universes';
import { POSITIONS, SECTORS } from '../universe/layout';

const POCKET = SECTORS.rickmorty;
export const CURVE_EDGE = POCKET.edge;
const less = (at) => at.map((v, i) => v - POCKET.origin[i]);

// (a world's reach: how far round it counts as being at it, as the map's 1.4)
const REACH = 1.4;
const CITADEL = { id: 'citadel', label: 'The Citadel', at: [0, 0, 0], r: 60, reach: 60 * REACH, to: '/c-137/citadel' };

export const PLACES = Object.freeze([
  CITADEL,
  ...MOONS.map((m) => ({ id: m.id, label: m.label, at: less(POSITIONS[m.id]), r: m.size, reach: m.size * REACH, to: m.to, big: Boolean(m.big) })),
]);
export const SUN = Object.freeze({ at: [0, 1000, 0], r: 80 });

const BY_ID = new Map(PLACES.map((p) => [p.id, p]));
export const placeById = (id) => BY_ID.get(id) ?? null;
export const startOf = (id) => placeById(id) ?? CITADEL;
