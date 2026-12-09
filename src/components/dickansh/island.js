// The island, as plain numbers (no three.js): where each exhibit stands on
// it, and its floor plan for walking it (./walk.js). ./universe.js builds
// what these numbers stand for: Exhibit Zero in the middle, twice the size,
// the others in a ring round it, each a glass case on a pedestal with its
// plaque on a lectern in front, facing out.
//
// exhibitSpot(i, count) → { x, z, yaw, s }: where exhibit i stands, the way
//   it faces (three.js's rotation.y: its plaque is that side) and its scale
// islandPlan(count) → the plan: the floor inside the gold lip, each case and
//   each lectern in the way, and where a walker comes in
// exhibitNear(count, x, z) → the exhibit a walker at (x, z) is standing at
//   (close enough to read its plaque), or −1
// underFloor(eye, { x, z, r, h }) → true when the island's floor hides all
//   of an upright drum standing on it (r its reach, h its height) from an
//   eye under the floor's level: from a station under the rim, the exhibits
//   are behind the floor, and needn't be drawn
// nearestLamps(eye, spots, k, held) → the k cases nearest the eye ([indices],
//   nearest first): the ones whose lids hold a real lamp on the high tier.
//   A case already lit (`held`) keeps its lamp until another is nearer by
//   more than a metre, so lamps don't hop between two cases as you move

import { box, round } from './walk';

export const RING = 17; // metres from the centre to each exhibit
export const ISLAND = 27;
const CASE = 0.98; // a case's reach from its middle, to scale: its pedestal, and all but the corners of its glass
const CASE_TOP = 2.45; // pedestal and case
const LECTERN = { off: 2.0, hw: 0.98, hd: 0.36, top: 1.6 }; // its plaque's middle is 1.15 scales and this much less 1.15 out
const START_OUT = 23; // where a walker comes in, metres from the middle
const READ = 3.4; // metres from a case's edge within which its plaque is read

export function exhibitSpot(i, count) {
  if (i === 0) return { x: 0, z: 0, yaw: 0, s: 1.9 };
  const a = ((i - 1) / Math.max(1, count - 1)) * Math.PI * 2 + Math.PI / 2;
  const dx = Math.cos(a);
  const dz = Math.sin(a);
  return { x: dx * RING, z: dz * RING, yaw: Math.atan2(dx, dz), s: 1 };
}

// how far out from its middle an exhibit's lectern stands
const lecternOut = (s) => 1.15 * s + LECTERN.off - 1.15;

export function islandPlan(count) {
  const solids = [];
  for (let i = 0; i < count; i++) {
    const { x, z, yaw, s } = exhibitSpot(i, count);
    solids.push(round(x, z, CASE * s, CASE_TOP * s));
    const out = lecternOut(s);
    solids.push(box(x + Math.sin(yaw) * out, z + Math.cos(yaw) * out, LECTERN.hw, LECTERN.hd, LECTERN.top, yaw));
  }
  // in from the near side, by the gap between the first two cases (Exhibit 01
  // stands square on the middle of that side), looking at Exhibit Zero
  const a = Math.PI / 2 + (count > 2 ? Math.PI / (count - 1) : 0);
  const start = { x: Math.cos(a) * START_OUT, z: Math.sin(a) * START_OUT, yaw: Math.atan2(Math.cos(a), Math.sin(a)) };
  return { floor: ISLAND - 0.75, start, solids };
}

export function exhibitNear(count, x, z) {
  let best = -1;
  let least = Infinity;
  for (let i = 0; i < count; i++) {
    const at = exhibitSpot(i, count);
    const d = Math.hypot(x - at.x, z - at.z) - CASE * at.s;
    if (d < READ && d < least) {
      least = d;
      best = i;
    }
  }
  return best;
}

// (the floor is solid out to its gold lip: a metre in from the rim, to be sure)
const SOLID = ISLAND - 1;
export function underFloor(eye, { x, z, r, h }) {
  if (!(eye.y < 0)) return false;
  // A line from the eye to the drum's top crosses the floor's level a share k
  // of the way from the eye; the top's circle crosses as a circle k times its
  // size, there. The drum's foot is on the floor, inside it. Everything else
  // of it crosses between the two (lines through a solid, crossing a plane,
  // make a solid), so it's hidden if that circle is inside the floor.
  const k = -eye.y / (h - eye.y);
  const cx = eye.x + (x - eye.x) * k;
  const cz = eye.z + (z - eye.z) * k;
  return Math.hypot(cx, cz) + r * k <= SOLID && Math.hypot(x, z) + r <= SOLID;
}

export function nearestLamps(eye, spots, k, held = []) {
  const keep = new Set(held);
  const away = (i) => Math.hypot(spots[i].x - eye.x, spots[i].z - eye.z) - (keep.has(i) ? 1 : 0);
  return spots
    .map((_, i) => i)
    .sort((a, b) => away(a) - away(b) || a - b)
    .slice(0, Math.min(k, spots.length));
}
