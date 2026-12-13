// The Curve as somewhere to fly: galaxy/space.js's space over the Curve's
// places and its sun, each place a goal. Its edge stands past the wall, so
// ship.js never turns the ship back: the wall's a ball, and rules.js's
// keepInside does that, the same everywhere round it.
//
// curveSpace() → the space universe/ship.js's step() and autopilot() fly through

import { makeSpace } from '../galaxy/space';
import { CURVE_EDGE, PLACES, SUN } from './places';

export function curveSpace() {
  const solids = [
    ...PLACES.map((p) => ({ id: p.id, at: p.at, r: p.r, reach: p.reach, goal: true, planet: p.id !== 'citadel' })),
    { id: 'sun', at: SUN.at, r: SUN.r, reach: SUN.r * 1.4 },
  ];
  return makeSpace(solids, { edge: CURVE_EDGE + 200, ceiling: CURVE_EDGE + 200 });
}
