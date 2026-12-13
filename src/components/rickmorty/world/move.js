// Morty's feet (./rules.js's stepMorty, through the walker's `steer`): his
// velocity goes towards what the stick or keys ask by at most `rate · dt` a
// frame, never past it and never faster than the faster of the two; the
// rate is his acceleration, his braking when he's asked for less (or the
// other way: then he turns on the spot, facing the new way at once), and a
// share of it in the air. Turning to face where he's going eases by dt,
// never past it. Middle-earth's walkers keep their own easing
// (middleearth/towns/walker.js). The curves are proved in
// proofs/Proofs/RmMove.lean; the numbers are on ?debug (moveGroups).
import { damp } from '../../../lib/ease';

// m/s² speeding up and slowing down, the share of it in the air, the
// turn's rate (per s, lib/ease.js's damp), and how far round a reversal is (rad)
// the longest frame the sim or the scene steps by (s): a slower one is slowed, not skipped
export const DT_CAP = 0.05;
// the right stick: yaw and pitch at full tilt (rad/s), bent by padActs.js's stickCurve
export const STICK = { yaw: 2.4, pitch: 1.6 };
export const MOVE = { accel: 40, decel: 200, air: 0.6, turn: 16, spin: 2.4 };
const DEAD = 0.05;

// (vx, vz) moved towards (tx, tz) by at most `most`
export function approach(vx, vz, tx, tz, most) {
  const gap = Math.hypot(tx - vx, tz - vz);
  if (gap <= most) return { vx: tx, vz: tz };
  const s = most / gap;
  return { vx: vx + (tx - vx) * s, vz: vz + (tz - vz) * s };
}

// going one way and asked for (nearly) the other
const reversing = (vx, vz, tx, tz, M) => {
  const v = Math.hypot(vx, vz);
  const t = Math.hypot(tx, tz);
  return v > 0.5 && t > DEAD && (vx * tx + vz * tz) / (v * t) < Math.cos(M.spin);
};

export function rateFor({ vx, vz, tx, tz, air = false }, M = MOVE) {
  const slowing = reversing(vx, vz, tx, tz, M) || Math.hypot(tx, tz) < Math.hypot(vx, vz);
  return (slowing ? M.decel : M.accel) * (air ? M.air : 1);
}

// One step: `move` is { x, z } (turned to the world, up to length 1), `top`
// the speed asked for (a walk or a run) and `air` whether he's off the ground
export function steerMorty(h, { x = 0, z = 0, top = 0, air = false }, dt, M = MOVE) {
  const len = Math.hypot(x, z);
  const tx = x * top;
  const tz = z * top;
  const spin = !air && reversing(h.vx, h.vz, tx, tz, M);
  let { vx, vz } = approach(h.vx, h.vz, tx, tz, rateFor({ vx: h.vx, vz: h.vz, tx, tz, air }, M) * Math.max(0, dt));
  if (len < DEAD && Math.hypot(vx, vz) < DEAD) vx = vz = 0;
  let face = h.face;
  if (len > DEAD) {
    let d = Math.atan2(-z, x) - face;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    face += spin ? d : d * damp(M.turn, dt);
  }
  return { vx, vz, face };
}

// the ?debug panel's group (lib/debugPanel): each number, live
export function moveGroups(M = MOVE) {
  const item = (key, label, min, max, step) => ({ key, label, type: 'range', min, max, step, get: () => M[key], set: (v) => (M[key] = v) });
  return [{ name: 'Morty’s feet', items: [item('accel', 'accel (m/s²)', 8, 60, 1), item('decel', 'brake (m/s²)', 8, 80, 1), item('air', 'air control', 0, 1, 0.05), item('turn', 'turn (/s)', 4, 30, 0.5)] }];
}
