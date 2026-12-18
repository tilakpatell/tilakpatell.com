// Where the Star Destroyer flown on the map is, as her windows show it when the pilot goes below
// (aboard/ShipLift.jsx): the sun and the world biggest in her sky, in her own frame (bow −z,
// starboard +x, up +y; runtime/imperial/outsideState.js's), for `setOutside`. Pure, no three.js.
//
// A world's size in her windows is its true angular size, not the map's: the map draws a world's
// distance from it in its radii by lib/space/milkyway.js's law (moonOrbitOf: radii^POWER), so the
// true distance in radii is the map's raised to 1/POWER, and the sine of the angle is its inverse.
//
//   trueSine(r, d) → the sine of a world's true angular radius, r its radius and d its distance on the map
//   LEAST → the least sine her windows show a world at (smaller, open space)
//   outsideHere({ ship, sun, bodies }) → { sun, world } | null
//     ship: the map's { x, y, z, heading, pitch, bank }; sun: [x, y, z] on the map;
//     bodies: [{ id, at: [x, y, z], r, swatch?, air? }] ('#rrggbb'); world: { id, dir, radius, sea,
//     cloud, air } (outsideState.js's, colours as outsideOf takes them) or null

import { POWER } from '../../../lib/space/milkyway';
import { conj, fromAngles, rotate } from '../../../lib/flight/orient';
import { normal, outsideOf } from '../../../runtime/imperial/outsideState';

export const LEAST = 0.002; // (about a ninth of a degree across: a point of light, not a world in the glass)

export const trueSine = (r, d) => (d > r ? (r / d) ** (1 / POWER) : 1);

export function outsideHere({ ship, sun, bodies = [] } = {}) {
  if (!ship) return null;
  const back = conj(fromAngles(ship.heading || 0, ship.pitch || 0, ship.bank || 0));
  const inHer = (at) => rotate(back, [at[0] - ship.x, at[1] - ship.y, at[2] - ship.z]);
  let best = null;
  let most = LEAST;
  for (const b of bodies) {
    const d = Math.hypot(b.at[0] - ship.x, b.at[1] - ship.y, b.at[2] - ship.z);
    const sine = trueSine(b.r, d);
    if (sine >= most) (most = sine), (best = b);
  }
  let world = null;
  if (best) {
    // (the colours as the tour's own windows take a world's: outsideOf's, from a place at its distance)
    const look = outsideOf({ ship: { at: [0, 2 * best.r, 0] }, body: { r: best.r }, swatch: best.swatch, air: best.air }).world;
    world = { id: best.id, dir: normal(inHer(best.at)), radius: most, sea: look.sea, cloud: look.cloud, air: look.air };
  }
  return { sun: normal(inHer(sun)), world };
}
