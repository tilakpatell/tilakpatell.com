// The odd things that happen near the map's two great gates, as rules
// (oddityScene.js makes them happen; tested in Node). Come within a gate's
// reach and, a moment later, something does: the Curve Rift's portal throws
// up a rush of somebody's things, a couch drifts by, a telly leaks another
// dimension's adverts onto the comms, little portals open round the ship;
// at the hyperspace gate the fleet that keeps it hails you, sweeps you with
// its sensors, and voices come up the lane from the war on the other side.
// One at a time, a breath apart, each once a visit: a gate has done all it
// does once it has gone through its list, till you have been away a while.
//
// ZONES: [{ id, event, at, reach, first, kinds }] (event: the id its crew
//   lines are said under, oddityLines.js, with the kind as `sub`)
// ODD: the timings
// createOddities({ rand }) → { step(dt, ship) → { zone, event, kind } | null }
//   ship: { x, y, z } or null (not flying)

import { POSITIONS } from './layout';
import { portalById } from './portals';

export const ZONES = Object.freeze([
  Object.freeze({ id: 'rift', event: 'riftodd', at: portalById('rmportal').at, reach: 3600, first: 'burp', kinds: Object.freeze(['couch', 'telly', 'pickle', 'meeseeks', 'bugs', 'zigerion', 'portals']) }),
  Object.freeze({ id: 'gate', event: 'gateodd', at: POSITIONS.starwars, reach: 7500, first: 'hail', kinds: Object.freeze(['scan', 'echo', 'tide']) }),
]);

export const ODD = Object.freeze({
  first: 1, // seconds inside before the first
  gap: Object.freeze([9, 15]), // and between one and the next
  away: 45, // seconds outside before a gate starts over
});

export function createOddities({ rand = Math.random } = {}) {
  const state = new Map(ZONES.map((z) => [z.id, { left: null, wait: 0, gone: Infinity }]));
  const shuffled = (list) => {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  return {
    step(dt, ship) {
      let fired = null;
      for (const zone of ZONES) {
        const s = state.get(zone.id);
        const inside = Boolean(ship) && Math.hypot(ship.x - zone.at[0], ship.y - zone.at[1], ship.z - zone.at[2]) < zone.reach;
        if (!inside) {
          s.gone += dt;
          if (s.gone > ODD.away) s.left = null;
          continue;
        }
        s.gone = 0;
        if (!s.left) {
          // a new visit: its first thing soon, then the rest in any order
          s.left = [zone.first, ...shuffled(zone.kinds)];
          s.wait = ODD.first;
        }
        s.wait -= dt;
        if (s.wait > 0 || !s.left.length || fired) continue;
        fired = { zone: zone.id, event: zone.event, kind: s.left.shift() };
        s.wait = ODD.gap[0] + rand() * (ODD.gap[1] - ODD.gap[0]);
      }
      return fired;
    },
  };
}
