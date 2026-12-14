// The way in from the universe map. A Rick portal onto the Curve (the Curve
// Rift, or Rick's gun fired at home: portals.js, gunPortal.js, which hold the
// ship at the way in rather than put it in the map's old pocket of the Curve)
// takes the page to /curve, the Curve's own universe (pages/Curve.jsx), under
// the crossing's portal ride, which holds in its vortex till the Curve has
// drawn (pages/Universe.jsx, curve/ready.js). Pure.
//
// wayIn({ ship, then }) → '/curve?at=<a place's id>': `then`, a place the
//   Curve has (where a trip through the portal was going on to, or the
//   gun's world), else the one nearest `ship` (map coordinates in the old
//   pocket: places.js's entryFrom, for a save made there), else the Citadel
// fromSave(ship) → '/curve?at=…' for a ship saved in the map's old pocket
//   (`ship`, map coordinates; places.js's inOldPocket) before the Curve was
//   its own universe, by the place nearest; else null. The map no longer
//   flies its old pocket (pages/Universe.jsx)
// fromPick(id) → '/curve?at=…' for a link to one of the old pocket's places
//   (/universe/nuptia: a world's way back, a take-off, the palette's Fly to),
//   by its id: the Curve's own places, and the pocket's Curve's Sun and its
//   portal home by the Citadel, which open on the Citadel; else null

import { entryFrom, inOldPocket, placeById } from './places';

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
