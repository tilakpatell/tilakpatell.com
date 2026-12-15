// A ship's turret, as plain numbers: where it sits, which way it may point,
// how fast it swings and how hot its guns run. The gunner's seat (two to a
// ship: docs/superpowers/specs/2026-12-09-ship-interiors-and-crewed-ships-
// design.md, B4) aims with it, and the pilot's ship turns its guns by it.
// Pure (no three.js), tested in Node, its maths proved in
// proofs/Proofs/Crew.lean.
//
// An aim is { y, p }: the yaw round from the nose (0 dead ahead, growing to
// the left, as a heading does: orient.js) and the pitch up from level, both
// radians and in the ship's own frame. An arc is { yaw: [lo, hi] | null
// (null: all the way round), pitch: [lo, hi] }.
//
//   wrap(a) → a in (−π, π]
//   clampAim(aim, arc) → the nearest aim the arc allows (an aim in it, as is)
//   blocked(aim, arc) → whether the arc stops short of it (the hull is there)
//   stepAim(aim, want, arc, slew, dt) → the turret dt seconds on: toward the
//     arc's nearest to `want`, each axis by no more than slew × dt, never past
//   turnWant(want, dx, dy, arc) → the aim wanted after a look of dx, dy
//     radians (right, down): free in yaw, so a want past the arc shows Blocked;
//     its pitch held a little short of straight up and down
//   dirOf(aim) → the unit way it points, in the ship's frame (−z ahead, +y up)
//   aimOf(dir) → and back
//   stepHeat(heat, shots, dt, gun) → { v, locked } dt seconds on with `shots`
//     fired: each adds gun.perShot, it cools at gun.cool a second, at the top
//     it locks, and only under gun.vent does it open again (a latch)
//   MOUNTS: each ship's turret: { at (in the ship's frame, map units: the
//     ship is 0.3 across), arc, slew, cadence (seconds between shots), gun }

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function wrap(a) {
  const r = a - TAU * Math.floor((a + Math.PI) / TAU);
  return r === -Math.PI ? Math.PI : r;
}

// the arc's nearest yaw: inside, as is; outside, whichever end is the
// shorter way round to it
function clampYaw(y, yaw) {
  const w = wrap(y);
  if (!yaw) return w;
  const [lo, hi] = yaw;
  if (w >= lo && w <= hi) return w;
  return Math.abs(wrap(w - lo)) <= Math.abs(wrap(w - hi)) ? lo : hi;
}

export function clampAim(aim, arc) {
  return { y: clampYaw(aim.y, arc.yaw), p: clamp(aim.p, arc.pitch[0], arc.pitch[1]) };
}

const EDGE = 1e-6;
export function blocked(aim, arc) {
  const c = clampAim(aim, arc);
  return Math.abs(wrap(c.y - aim.y)) > EDGE || Math.abs(c.p - aim.p) > EDGE;
}

// one axis toward `to` by no more than `most`, never past it
const toward = (from, d, most) => from + clamp(d, -most, most);

export function stepAim(aim, want, arc, slew, dt) {
  const goal = clampAim(want, arc);
  const most = Math.max(0, slew * dt);
  // all the way round: the shorter way; held in an arc: straight there, never through the blocked part
  const dy = arc.yaw ? goal.y - aim.y : wrap(goal.y - aim.y);
  const y = toward(aim.y, dy, most);
  return { y: arc.yaw ? y : wrap(y), p: toward(aim.p, goal.p - aim.p, most) };
}

const UPRIGHT = Math.PI / 2 - 0.02;
export function turnWant(want, dx, dy, arc) {
  // (the yaw kept within a turn of the arc's middle, so it never runs away from it)
  const mid = arc.yaw ? (arc.yaw[0] + arc.yaw[1]) / 2 : 0;
  const y = mid + wrap(want.y - dx - mid);
  return { y, p: clamp(want.p - dy, -UPRIGHT, UPRIGHT) };
}

export function dirOf(aim) {
  const c = Math.cos(aim.p);
  return [-Math.sin(aim.y) * c, Math.sin(aim.p), -Math.cos(aim.y) * c];
}

export function aimOf(dir) {
  const l = Math.hypot(dir[0], dir[1], dir[2]) || 1;
  return { y: Math.atan2(-dir[0], -dir[2]), p: Math.asin(clamp(dir[1] / l, -1, 1)) };
}

export const COLD = Object.freeze({ v: 0, locked: false });

export function stepHeat(heat, shots, dt, gun) {
  let v = clamp(heat.v + shots * gun.perShot, 0, 1);
  let locked = heat.locked || v >= 1;
  v = clamp(v - gun.cool * dt, 0, 1);
  if (locked && v <= gun.vent) locked = false;
  return { v, locked };
}

// What each ship's gunner sits behind. The Falcon's dorsal quad-laser well and
// the X-wing's dorsal turret (the site's own: Artoo slews it) see all the way
// round above; the cruiser's belly turret all the way round below; the RV's
// ring mount on the roof turns 300°, not back through the exhaust stacks
// behind the hatch. Heavier guns swing slower and run hotter. Held down, each
// gun heats a third of the way faster than it cools (perShot / cadence − cool
// about 0.3 a second), so it locks in three seconds or so and vents in two.
export const MOUNTS = Object.freeze({
  falcon: Object.freeze({ at: [0, 0.075, 0.03], arc: { yaw: null, pitch: [-0.12, 1.45] }, slew: 3.2, cadence: 0.16, gun: { perShot: 0.1, cool: 0.32, vent: 0.4 } }),
  xwing: Object.freeze({ at: [0, 0.06, 0.07], arc: { yaw: null, pitch: [-0.08, 1.4] }, slew: 3.8, cadence: 0.2, gun: { perShot: 0.13, cool: 0.36, vent: 0.4 } }),
  cruiser: Object.freeze({ at: [0, -0.06, -0.01], arc: { yaw: null, pitch: [-1.45, 0.22] }, slew: 3.4, cadence: 0.18, gun: { perShot: 0.115, cool: 0.34, vent: 0.4 } }),
  rv: Object.freeze({ at: [0, 0.085, 0.02], arc: { yaw: [-2.62, 2.62], pitch: [-0.25, 1.2] }, slew: 2.6, cadence: 0.24, gun: { perShot: 0.145, cool: 0.3, vent: 0.38 } }),
});
// (four of the five ships you fly: the Star Destroyer has no mount, on purpose. A mount is a gunner's seat, and a
// seat is a station built in code (cockpit/stations/), which nobody has built for it: universe/ride/pairs.js's
// hasGunSeat reads this table, and the crew pack offers no seat in a ship without one)

export const mountOf = (kind) => MOUNTS[kind] ?? null;

// A ship's gun wells, walked to on foot (universe/aboard/): the seat at each fires that well's guns. The Falcon has
// two, over and under its middle: the upper one is the mount above, the lower its mirror, seeing all the way round
// below the hull. A ship walked aboard with no table here has no well to sit at.
export const WELLS = Object.freeze({
  falcon: Object.freeze({
    dorsal: MOUNTS.falcon,
    ventral: Object.freeze({ ...MOUNTS.falcon, at: [0, -0.075, 0.03], arc: { yaw: null, pitch: [-1.45, 0.12] } }),
  }),
});
export const wellOf = (kind, well) => WELLS[kind]?.[well] ?? null;
