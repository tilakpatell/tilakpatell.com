// Where the ship parks at a generated place, and how far off. Pure (no React,
// DOM or three.js). The nav has it through its caller's lookup (resolve.js's
// lookupOf, the scene's places), not by import, so the pages that load the
// nav don't carry it. All the same it takes only the ship, the ids and the
// expanse's light face: never the generator or the resolver.
//
// A planet or moon is parked at reach + 4 (PARK_GAP.near), a system, a
// thing or a wonder at reach + 16 (PARK_GAP.deep), level with its middle
// (a planet's and a moon's a little above, at SHIP.height), facing it. Of 32
// level ways in, the one that scores best, as ship.js's parkAt scores: the
// way the ship comes from, +3 on a planet's or moon's day side, and +6 where
// every one of a planet's moons goes by no nearer than clearOf its radius
// (clearPark's margin, so a passing moon never shoves the autopilot's stop
// mid-settle). Where no way in at reach + 4 is clear of them all, it parks
// just past its furthest moon, where every way is. And +20 where it is clear
// of the ring the autopilot keeps round a gargantuan's part (parkPlace).
//
// A system parks in a gap between its planets' orbits, not at a fixed ring:
// a giant on a small star's first orbit can sweep through any ring near the
// star. A moon's gap is worked out exactly, not sampled: 64 points round its
// circle miss up to a tenth of its orbit between them.
//
// gapRadius(system, least, margin) → the least r ≥ least outside every
//   planet's periapsis-to-apoapsis band by its extent and the margin
// moonGap(offset, moon) → the least distance from a point (offset from the
//   planet's middle) to the moon's whole circle
// parkDistance(dest) → how far from the place's middle it parks (dest needs
//   only { place, reach, deep, src: { row } }, so a row round the ship does)
// parkPlace(dest, from: [x, z], t) → Park | null, where Park is { x, y, z,
//   heading, offset: [dx, dy, dz] } and offset is the park less where the
//   place is at t. dest.solids (its sector's gargantuan's solid parts,
//   resolve.js's) are what the scene hands the autopilot to steer round, and
//   its clearPark moves a stop out of the ring round each (clearOf its radius
//   round its middle, as wide as that is at the stop's height, seen from
//   above). So a way in whose park is clear of every ring scores +20 over
//   any that isn't, and where none is, the park goes out of them, past the
//   ship's step pushing it onto a part's skin away from the place too: level,
//   out from the middle of the part whose ring holds the place through the
//   place as seen from above (through the park, for the part's own middle or
//   a place no ring holds), facing the place and the part, a unit past the
//   ring and on past any other the line meets. A trip there stops where a
//   link starts: every park is one clearPark leaves be
// parkZone(dest) → { at: [x, y, z] | null, park }: where a ship parked there
//   is at the place from (around.js's here-zone), and its park distance.
//   As a rule at null, from its middle, and park parkDistance(dest). Where
//   every way in is out past a ring, the same park from each (out from the
//   part's middle through the place), at that park, so the zone goes out
//   with it; where they differ (Tempest itself, whose middle is its part's),
//   from its middle out to the furthest. A place that moves keeps the rule:
//   none is in a ring, as the lists keep off a gargantuan
// followPark(dest, park, t) → the park at t: the same offset and heading
// A place with a stand (dest.stand: { at, reach }, cards.js's, a ringworld's
//   band) is parked at that, not at its middle, which is empty space a ring's
//   radius from anything: stand.reach + 16 off stand.at, level with it and
//   facing it, the way in scored the same, and its zone is from there. Its
//   offset is still the park less the place's middle, so followPark holds
// An asteroid or ice field (FIELD_KINDS) is parked outside its rocks, not in its middle among them:
//   FIELD_EDGE × its size (things/layout.js's fieldRocks lays every rock within its size of the
//   middle, each at most a twentieth of it across) + PARK_GAP.deep, level with its middle and
//   facing in, on the best way in as any place's (the way the ship comes from first). So a trip
//   there, the autopilot's or a jump's (trips.js's outOfJump comes out at this park), stops at the
//   field's edge, the field in front of it and no rock within PARK_GAP.deep of the ship
// A lone rock or ice shard of the lattice (LONE_KINDS) is parked PARK_GAP.near off the face it's drawn with, the
//   way the ship parks from its middle (expanse/shared/loneShape.js's faceSoon: the most that face stands out over
//   the next minute, as it turns): the face its solid meets the ship at (ship.js's step), inside its card's r
//   (twice its size), so the course arrives ready to mine, inside E's reach (things/rules.js's near, 2.3 sizes,
//   and cargo/rocks.js's ROCKS.reach past it), and never in a lump. parkDistance is r + PARK_GAP.near, the most it can be
// placeSpace(space, dest) → space with the place among its goals ({ id, at,
//   r, reach }, at its own copy of where it is, which a trip moves in place);
//   every other goal as it was, as pilotGoal.js's pilotSpace has it

import { PARK_GAP, SHIP, clearOf, headingTo } from '../ship';
import { faceRadius, faceSoon } from '../../expanse/shared/loneShape';
import { extentOf } from '../../expanse/shared/orbits';
import { atTime } from './ids';

export const FIELD_KINDS = new Set(['field', 'icefield']);
export const FIELD_EDGE = 1.1;
const fieldOf = (dest) => (FIELD_KINDS.has(dest?.src?.row?.kind) && dest.src.row.size > 0 ? dest.src.row : null);
// (a lone rock or ice shard of the lattice: mined at its skin, parked just off it, inside E's reach)
export const LONE_KINDS = new Set(['rock', 'ice']);
const loneOf = (dest) => LONE_KINDS.has(dest?.src?.row?.kind) && dest.r > 0;
const WAYS = 32;
const SYSTEM_MARGIN = PARK_GAP.deep + 40; // past each planet's extent, either side of its orbit

const TAU = 2 * Math.PI;
const way = (i) => [Math.cos((i / WAYS) * TAU), Math.sin((i / WAYS) * TAU)];
const offsetOf = ([dx, dz], d, deep) => [dx * d, deep ? 0 : SHIP.height, dz * d];
const moonsOf = (dest) => (dest?.place === 'planet' ? (dest.src?.row?.moonList ?? []) : []);
const clearOfMoons = (offset, moons) => moons.every((m) => moonGap(offset, m) >= clearOf(m.radius));
const RING_GAP = 1; // (how far past a part's ring a park goes, so clearPark leaves it be, and the line out meets the next)
// (the ring clearPark keeps a stop out of round a part: clearOf its radius, as wide as that is at height y)
const ringAt = (k, y) => Math.sqrt(Math.max(0, clearOf(k.r) ** 2 - (y - k.at[1]) ** 2));
const ringing = (p, solids) => solids.find((k) => Math.hypot(p[0] - k.at[0], p[2] - k.at[2]) < ringAt(k, p[1]));
const parkAt = (at, o) => [at[0] + o[0], at[1] + o[1], at[2] + o[2]];
// (the parts whose ring a park d off the place could be in: an arc's many parts, a sector's rows many)
const ringsNear = (at, d, solids) => solids.filter((k) => Math.hypot(at[0] - k.at[0], at[1] - k.at[1], at[2] - k.at[2]) < clearOf(k.r) + d + SHIP.height + 1);
const moves = (dest) => dest.place === 'planet' || dest.place === 'moon' || typeof dest.move === 'function';

export function gapRadius(system, least, margin) {
  let r = least;
  // (each planet keeps r out of its band; pushed past one, r may land in
  // another, so round again until none moves it. r only grows, so it ends)
  for (let moved = true; moved; ) {
    moved = false;
    for (const p of system.planets ?? []) {
      const need = extentOf(p) + margin;
      const periapsis = p.orbit * (1 - (p.inwardShare ?? 0));
      if (r > periapsis - need && r < p.orbit + need) {
        r = p.orbit + need;
        moved = true;
      }
    }
  }
  return r;
}

export function moonGap(offset, moon) {
  // (the circle's normal, as moonAt lays it: the x-z plane tilted about x)
  const nx = 0;
  const ny = Math.cos(moon.tilt);
  const nz = Math.sin(moon.tilt);
  const qn = offset[0] * nx + offset[1] * ny + offset[2] * nz;
  const rho = Math.hypot(offset[0] - qn * nx, offset[1] - qn * ny, offset[2] - qn * nz);
  return Math.hypot(rho - moon.orbit, qn);
}

export function parkDistance(dest) {
  if (dest.stand) return dest.stand.reach + PARK_GAP.deep;
  if (loneOf(dest)) return dest.r + PARK_GAP.near;
  const d = dest.reach + (dest.deep ? PARK_GAP.deep : PARK_GAP.near);
  const field = fieldOf(dest);
  if (field) return Math.max(d, field.size * FIELD_EDGE + PARK_GAP.deep);
  if (dest.place === 'system') return gapRadius(dest.src.row, d, SYSTEM_MARGIN);
  const moons = moonsOf(dest);
  if (!moons.length) return d;
  for (let i = 0; i < WAYS; i++) if (clearOfMoons(offsetOf(way(i), d, dest.deep), moons)) return d;
  // (no way in clear: out past the furthest moon, where the distance to each
  // circle is at least the distance to its middle less its orbit)
  return Math.max(d, ...moons.map((m) => m.orbit + clearOf(m.radius)));
}

export function parkPlace(dest, from, t) {
  const mid = dest ? atTime(dest, t) : null;
  if (!mid) return null;
  const at = dest.stand?.at ?? mid;
  const d = parkDistance(dest);
  const moons = moonsOf(dest);
  const solids = dest.solids ?? [];
  const rings = ringsNear(at, d, solids);
  const star = dest.place === 'planet' || dest.place === 'moon' ? dest.src?.system?.at : null;
  const sl = star ? Math.hypot(star[0] - at[0], star[2] - at[2]) || 1 : 1;
  const al = Math.hypot(from[0] - at[0], from[1] - at[2]) || 1;
  const ax = (from[0] - at[0]) / al;
  const az = (from[1] - at[2]) / al;
  let best = null;
  for (let i = 0; i < WAYS; i++) {
    const [dx, dz] = way(i);
    // (a lone rock parks off its face, nearer than d: where a part's ring is near, it's scored there)
    const o = offsetOf([dx, dz], rings.length && loneOf(dest) ? loneGap(dest, at, { dx, dz }, t, true) : d, dest.deep);
    const day = star ? (dx * (star[0] - at[0]) + dz * (star[2] - at[2])) / sl : 0;
    const score = dx * ax + dz * az + (star && day >= -1e-9 ? 3 : 0) + (clearOfMoons(o, moons) ? 6 : 0) + (rings.length && !ringing(parkAt(at, o), rings) ? 20 : 0);
    if (!best || score > best.score) best = { score, dx, dz };
  }
  const [ox, oy, oz] = offsetOf([best.dx, best.dz], loneOf(dest) ? loneGap(dest, at, best, t) : d, dest.deep);
  const { x, y, z, heading } = outOfSolids({ x: at[0] + ox, y: at[1] + oy, z: at[2] + oz, heading: headingTo(-best.dx, -best.dz) }, at, solids);
  // (the offset as the park less the place, so the park is the place plus it exactly)
  return { x, y, z, heading, offset: [x - mid[0], y - mid[1], z - mid[2]] };
}

// (a lone rock's park along the way chosen: its face that way, at its most over the next minute, and the gap past it;
// read again on the line to the park it gives, which tips up with it, and moved out, never in, till that line is clear.
// `now`, scoring the ways: the face at that moment alone, a look a way, not sixty)
const LONE_LOOKS = 6;
function loneGap(dest, at, { dx, dz }, t, now = false) {
  const h = offsetOf([0, 0], 0, dest.deep)[1];
  const kind = dest.src.row.kind;
  const face = (g) => {
    const l = Math.hypot(g, h);
    const dir = [(dx * g) / l, h / l, (dz * g) / l];
    return dest.r * (now ? faceRadius(kind, at, t ?? 0, dir) : faceSoon(kind, at, t ?? 0, dir));
  };
  let g = face(dest.r) + PARK_GAP.near;
  for (let i = 0; i < LONE_LOOKS && !now; i++) {
    const f = face(g);
    if (Math.hypot(g, h) - f >= PARK_GAP.near) break;
    g = Math.min(dest.r + PARK_GAP.near, f + PARK_GAP.near + 1e-6);
  }
  return g;
}

export function parkZone(dest) {
  const d = parkDistance(dest);
  const solids = dest.solids ?? [];
  const stand = dest.stand?.at ?? null;
  const at = stand ?? (solids.length && !moves(dest) ? atTime(dest, dest.t ?? 0) : null);
  const rings = at ? ringsNear(at, d, solids) : [];
  if (!rings.length) return { at: stand, park: d };
  const parks = [];
  for (let i = 0; i < WAYS; i++) {
    const [x, y, z] = parkAt(at, offsetOf(way(i), d, dest.deep));
    if (!ringing([x, y, z], rings)) return { at: stand, park: d };
    parks.push(outOfSolids({ x, y, z, heading: 0 }, at, solids));
  }
  const [a] = parks;
  if (parks.every((q) => Math.hypot(q.x - a.x, q.y - a.y, q.z - a.z) < 1e-6)) return { at: [a.x, a.y, a.z], park: d };
  return { at: stand, park: Math.max(d, ...parks.map((q) => Math.hypot(q.x - at[0], q.y - at[1], q.z - at[2]))) };
}

// (out along one level line, past every ring on it: a line leaves each ring at its height once, so a hulk's
// overlapping spheres down its spine, or an arc's down its band, are passed in as many steps as there are parts at most)
function outOfSolids(park, at, solids) {
  const start = [park.x, park.y, park.z];
  const first = ringing(start, solids);
  if (!first) return park;
  const held = ringing([at[0], park.y, at[2]], solids);
  const o = held ?? first;
  let v = held ? [at[0] - o.at[0], at[2] - o.at[2]] : [park.x - o.at[0], park.z - o.at[2]];
  if (Math.hypot(...v) < 1e-6) v = [park.x - o.at[0], park.z - o.at[2]];
  if (Math.hypot(...v) < 1e-6) v = [1, 0];
  const l = Math.hypot(...v);
  v = [v[0] / l, v[1] / l];
  let p = start;
  for (let n = 0, k = o; k && n < solids.length; n++, k = ringing(p, solids)) {
    // (where the line leaves k's ring, at the park's height, as clearPark measures it, and a unit on)
    const c = [k.at[0] - o.at[0], k.at[2] - o.at[2]];
    const b = v[0] * c[0] + v[1] * c[1];
    const w = ringAt(k, park.y) + RING_GAP;
    const t = b + Math.sqrt(Math.max(0, b * b - (c[0] * c[0] + c[1] * c[1] - w * w)));
    p = [o.at[0] + v[0] * t, park.y, o.at[2] + v[1] * t];
  }
  const h = Math.hypot(at[0] - p[0], at[2] - p[2]);
  return { x: p[0], y: p[1], z: p[2], heading: h > 1e-6 ? headingTo(at[0] - p[0], at[2] - p[2]) : park.heading };
}

export function followPark(dest, park, t) {
  const at = atTime(dest, t);
  const [dx, dy, dz] = park.offset;
  return { x: at[0] + dx, y: at[1] + dy, z: at[2] + dz, heading: park.heading, offset: park.offset };
}

export function placeSpace(space, dest) {
  return { ...space, goals: { ...space.goals, [dest.id]: { id: dest.id, at: [...dest.at], r: dest.r, reach: dest.reach } } };
}
