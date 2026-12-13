// Where a hunters' pack comes in, and a point moved out of anything solid:
// plain rules, moved out of hunterRules.js (which still exports them) to
// keep that file within the measure. Pure (no three.js), tested in
// hunterRules.test.js and lanes.test.js.

import { alongNose } from './lanes';

// a point moved out of anything solid it's inside (or too near): to `gap`
// past the surface, the way it already is from the middle
export function clearOf(p, solids, gap = 2) {
  // (out of one may be into its neighbour: round again, a few times at most)
  for (let pass = 0, moved = true; moved && pass < 4; pass++) {
    moved = false;
    for (const o of solids) {
      const dx = p.x - o.at[0];
      const dy = p.y - o.at[1];
      const dz = p.z - o.at[2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const r = o.r + gap;
      if (d >= r - 1e-9) continue;
      moved = true;
      if (d < 1e-6) {
        p.y = o.at[1] + r;
        continue;
      }
      const k = r / d;
      p.x = o.at[0] + dx * k;
      p.y = o.at[1] + dy * k;
      p.z = o.at[2] + dz * k;
    }
  }
  return p;
}

// Where the `i`th of `n` comes in: behind you, spread out, a little above
// and below; `ahead` of you (an ambush, across your way, where you see them
// coming: `lead` further along, where you'll be by the time they have the
// pulse drive down, ship.js's holdReach); out of `portal`s opening ahead of
// you; one after another out of a hangar (`from`: { x, y, z }); or waiting
// round a point (`at`: { x, y, z }, the node you're coming off a lane at,
// or where you've stopped: never in the lane itself). Never inside anything
// solid. Behind, ahead and the portals are along the nose of a ship that's
// climbing or diving: a level ship's places, laid along it (lanes.js).
// How far out each way in starts (lane B of the living cast): past their
// guns' reach (FIGHT.range) and inside yours, so the first shot is a choice
// on both sides and the jump's flash comes before it, not with it
export const ENTRY = { behind: 36, ahead: 46, portal: 22 };
export function entryPoint(ship, i, n, { portal = false, from = null, ahead = false, lead = 0, at = null, rand = Math.random, solids = [] } = {}) {
  if (ship.pitch && !at && !from) {
    const [p] = alongNose(ship, [], (level) => {
      const q = entryPoint(level, i, n, { portal, ahead, lead, rand });
      return [[q.x, q.y, q.z]];
    });
    return clearOf({ x: p[0], y: p[1], z: p[2] }, solids);
  }
  const fx = -Math.sin(ship.heading);
  const fz = -Math.cos(ship.heading);
  let p;
  if (at) {
    // (round it, evenly, a little above and below)
    const a = (i / Math.max(1, n)) * Math.PI * 2 + rand() * 0.4;
    const d = 14 + rand() * 8;
    p = { x: at.x + Math.cos(a) * d, y: at.y + (rand() - 0.5) * 6, z: at.z + Math.sin(a) * d };
  } else if (from) p = { x: from.x + (rand() - 0.5) * 3, y: from.y - i * 0.6, z: from.z + (rand() - 0.5) * 3 };
  else if (ahead) {
    const d = ENTRY.ahead + i * 4 + lead;
    const side = (i - (n - 1) / 2) * 5;
    p = { x: ship.x + fx * d - fz * side, y: ship.y + (rand() - 0.5) * 6, z: ship.z + fz * d + fx * side };
  } else if (portal) {
    const a = ship.heading + (i - (n - 1) / 2) * 0.32;
    const d = ENTRY.portal + i * 1.5;
    p = { x: ship.x - Math.sin(a) * d, y: ship.y + 0.6 + (i % 2 ? 1 : -0.4), z: ship.z - Math.cos(a) * d };
  } else {
    const back = ENTRY.behind + i * 2.5;
    const side = (i - (n - 1) / 2) * 2.2;
    p = { x: ship.x - fx * back - fz * side, y: ship.y + (rand() - 0.5) * 3, z: ship.z - fz * back + fx * side };
  }
  // (a hangar's mouth is the big ship's own business: it isn't a solid here)
  return from ? p : clearOf(p, solids);
}
