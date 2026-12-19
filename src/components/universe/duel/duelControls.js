// Your hands in a duel: the on-foot inputs as the fight's controls
// (lib/combat/sevenFormsAi.js's shape, the one the opponent's mind presses,
// with the Force's pull, slow and hold and the finisher beside it).
//
// A key or a click strikes the moment it goes down, so a chain of light
// strikes answers each press at once (the rules keep a press made 0.2 s
// early, so a quick second press joins the chain). A heavy strike has its own
// key and button. One button that does both, the tablet's, reads a tap as a
// light strike and a hold as a heavy one, and the heavy goes the moment the
// hold reaches HOLD_HEAVY, not when the finger lifts.
//
// Walking is the move stick or the keys, turned from the camera's way into
// the fight's ground (x, z), so forward is always where you look.
//
//   HOLD_HEAVY → s   how long the one button is held for a heavy strike
//   HEAVY → s        (the older name, kept for the checks that read it)
//   createStrike({ heavyAt }) → { down(t), held(t) → 'heavy' | null, up(t) → 'light' | null }:
//     one button that is both; held(t) once a frame while it is down
//   duelControls({ move, strafe, run, strike, block, special, dodge, form, pull, slow, hold, finish, yaw }) → controls
//     move, strafe: −1…1 (+ forward, + right); yaw: the camera's, radians (the fight's: forward is (sin, cos))
//     strike: 'light' | 'heavy' | null

import { idleControls } from '../../../lib/combat/sevenFormsAi';

export const HOLD_HEAVY = 0.24;
export const HEAVY = HOLD_HEAVY;

export function createStrike({ heavyAt = HOLD_HEAVY } = {}) {
  let at = null;
  let spent = false; // the hold already gave its heavy strike
  return {
    down(t) {
      if (at == null) {
        at = t;
        spent = false;
      }
    },
    held(t) {
      if (at == null || spent || t - at < heavyAt) return null;
      spent = true;
      return 'heavy';
    },
    up(t) {
      if (at == null) return null;
      const was = spent;
      const long = t - at >= heavyAt;
      at = null;
      spent = false;
      if (was) return null;
      return long ? 'heavy' : 'light';
    },
  };
}

export function duelControls({
  move = 0,
  strafe = 0,
  run = false,
  strike = null,
  block = false,
  special = false,
  dodge = false,
  form = -1,
  pull = false,
  slow = false,
  hold = false,
  finish = false,
  yaw = 0,
} = {}) {
  const c = idleControls();
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  // (right of forward on the fight's ground, drawn as three's x and z: a figure facing +z has its right at −x)
  const rx = -fz;
  const rz = fx;
  let wx = fx * move + rx * strafe;
  let wz = fz * move + rz * strafe;
  const l = Math.hypot(wx, wz);
  if (l > 1) {
    wx /= l;
    wz /= l;
  }
  return {
    ...c,
    wx,
    wz,
    run: Boolean(run),
    light: strike === 'light',
    heavy: strike === 'heavy',
    block: Boolean(block),
    special: Boolean(special),
    dodge: Boolean(dodge),
    form: Number.isInteger(form) && form >= 0 && form <= 6 ? form : -1,
    pull: Boolean(pull),
    slow: Boolean(slow),
    hold: Boolean(hold),
    finish: Boolean(finish),
  };
}
