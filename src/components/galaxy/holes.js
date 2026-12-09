// The galaxy's black holes, flown on the universe map's own rules: the two the
// atlas marks between the systems (landmarks.js's 'blackhole's), each hung out
// in the open space of the system beside it, the way the atlas has it from
// there. The Maw at Kessel (the Kessel Run cut short past it); the Endor Gate
// at Endor. Their pull, the point of no return, the fall, breaking free and the
// trace of their light are the map's (universe/shared/holes.js: maw.js,
// escape.js, holeTrace.js), each at its own size; what's the galaxy's is where
// they are, their names, and where a fall comes out: of the other
// one, as a fall into one of the generated universe's comes out of the nearest
// other (universe/farSide.js). Pure numbers, tested in Node: holeDraw.js draws
// one, the scene pulls by it and flies the fall through to the other.
//
// HOLES: { id, sys, r (its shadow's radius), disk (its disk's outer edge, in
//   shadows), tilt (its disk's Euler turn, XYZ, as blackHole.js's tilt group),
//   far (from its system's planet), out (the hole a fall into it comes out of) }
// holeIn(sys) → { id, name, sys, out, at, r, disk, tilt, axis, well, solid } | null:
//   the system's black hole, where it hangs: along the atlas's way from the
//   system to it, on the plane a little to its side of the system's height,
//   swung round to the nearest way clear of the system's places, its space
//   level and its Death Star; its well (maw.js's wellOf) and its solid
//   (ship.js's: swallows; out to `reach` it's somewhere to fly to, parked at
//   in the edge of its pull as the map's Maw is; `drive`, where the drive is
//   down, a little past its point of no return: deep.js's HOLE_DRIVE)
// holeOf(id) → the same, by the hole's id
// outOf(hole) → { x, y, z, heading }: where a fall into the other comes out
//   of this one: past its pull, on its planet's side of it, facing the planet
// HOLE_ROOM: how far clear of the system's places and pieces its pull keeps

import { HOLE_DRIVE, diskNormal, wellOf } from '../universe/shared/holes';
import { LANDMARKS } from './landmarks';
import { SPACE_LEVELS, placesOf } from './places';
import { bearing, hazardsOf, liftOf, systemById } from './systems';

// (each in the system its landmark names, `sys`)
export const HOLES = [
  { id: 'maw', sys: LANDMARKS.find((l) => l.id === 'maw').sys, r: 40, disk: 12, tilt: [0.36, 0.5, -0.18], far: 1100, out: 'endorgate' },
  { id: 'endorgate', sys: LANDMARKS.find((l) => l.id === 'endorgate').sys, r: 26, disk: 12, tilt: [-0.3, 0.2, 0.25], far: 1650, out: 'maw' },
];
export const HOLE_ROOM = 60;
// (the map's Maw parks the autopilot at 0.9 of its pull's reach, where it barely has you: maw.js's parkNear)
const PARK = 9;
// how high off the plane it hangs, the other way from the system's own height (the atlas's black holes are on
// the galaxy's plane), held well under the ceiling (space.js's CEILING) so all of its pull can be flown into
const RISE = { per: 100, most: 120 };

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// what its pull keeps clear of: the places to find, the game's space level, the Death Star and its tractor beam
const keepOf = (sys) => [...placesOf(sys).map((p) => ({ at: p.at, r: p.reach })), ...(SPACE_LEVELS[sys.id] ? [SPACE_LEVELS[sys.id]] : []), ...hazardsOf(sys)];

const built = new Map();
function build(h) {
  const sys = systemById(h.sys);
  const mark = LANDMARKS.find((l) => l.id === h.id);
  if (!sys || !mark) return null;
  const [bx, , bz] = bearing(sys, { pos: mark.pos });
  const y = clamp(-liftOf(sys) * RISE.per, -RISE.most, RISE.most);
  const reach = h.r * 10; // (maw.js's: where its pull starts)
  const keep = keepOf(sys);
  const a0 = Math.atan2(bz, bx);
  let at = null;
  for (let i = 0; i < 32 && !at; i++) {
    const a = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 16);
    const p = [Math.cos(a) * h.far, y, Math.sin(a) * h.far];
    if (keep.every((k) => dist(k.at, p) > k.r + reach + HOLE_ROOM)) at = p.map((v) => Math.round(v * 10) / 10);
  }
  if (!at) return null;
  const axis = diskNormal(h.tilt);
  const well = wellOf({ id: h.id, at, r: h.r, axis });
  const solid = { id: h.id, name: mark.name, kind: 'blackhole', at, r: h.r * 1.5, reach: h.r * PARK, drive: h.r * HOLE_DRIVE, swallow: true, goal: true, hole: true };
  return { id: h.id, name: mark.name, sys: h.sys, out: h.out, at, r: h.r, disk: h.r * h.disk, tilt: h.tilt, axis, well, solid };
}
export function holeOf(id) {
  if (!built.has(id)) {
    const h = HOLES.find((x) => x.id === id);
    built.set(id, h ? build(h) : null);
  }
  return built.get(id);
}
export function holeIn(sys) {
  const h = sys && HOLES.find((x) => x.sys === sys.id);
  return h ? holeOf(h.id) : null;
}

export function outOf(hole) {
  const [x, , z] = hole.at;
  const l = Math.hypot(x, z) || 1;
  const d = hole.well.reach + 10;
  // (heading as ship.js's: its forward is [-sin, -cos], toward the planet)
  return { x: x - (x / l) * d, y: hole.at[1], z: z - (z / l) * d, heading: Math.atan2(x, z) };
}
