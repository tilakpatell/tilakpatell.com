// The way in from the universe map. A Rick portal that would bring the ship
// out in the map's old pocket of the Curve (layout.js's SECTORS.rickmorty:
// the Curve Rift, or Rick's gun fired at home) takes the page to /curve
// instead, the Curve's own universe (pages/Curve.jsx), under the crossing's
// portal ride, which holds in its vortex till the Curve has drawn
// (pages/Universe.jsx, curve/ready.js). Pure.
//
// intoCurve(sector) → whether a crossing into the map's `sector` leaves for the Curve
// wayIn({ ship, then }) → '/curve?at=<a place's id>': the place a trip through
//   the portal was going on to (`then`, a map id the Curve has too: the
//   Citadel and the worlds), else the one nearest where the ship came out
//   (`ship`, map coordinates; places.js's entryFrom: the gun's world, or the
//   Citadel by the Rift's far end)
// fromSave(ship) → '/curve?at=…' for a ship saved in the map's old pocket
//   (`ship`, map coordinates; places.js's inOldPocket) before the Curve was
//   its own universe, by the place nearest; else null. The map no longer
//   flies its old pocket (pages/Universe.jsx)
// fromPick(id) → '/curve?at=…' for a link to one of the old pocket's places
//   (/universe/nuptia: a world's way back, a take-off, the palette's Fly to),
//   by its id: the Curve's own places, and the pocket's Curve's Sun and its
//   portal home by the Citadel, which open on the Citadel; else null

import { entryFrom, inOldPocket, placeById } from './places';

export const POCKET = 'rickmorty';

export const intoCurve = (sector) => sector === POCKET;

export function wayIn({ ship = null, then = null } = {}) {
  const at = then && placeById(then) ? then : entryFrom(ship);
  return `/curve?at=${encodeURIComponent(at)}`;
}

export const fromSave = (ship) => (inOldPocket(ship) ? wayIn({ ship }) : null);

// (the map's wonders in the old pocket that the Curve has no place of its own for)
const BY_THE_CITADEL = new Set(['curvesun', 'rmportal-back']);
export function fromPick(id) {
  const at = placeById(id) ? id : BY_THE_CITADEL.has(id) ? 'citadel' : null;
  return at ? `/curve?at=${encodeURIComponent(at)}` : null;
}
