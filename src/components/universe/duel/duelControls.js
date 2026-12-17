// Your hands in a duel: the on-foot inputs as the fight's controls
// (lib/combat/sevenFormsAi.js's shape, the one the opponent's brain presses).
// F or a click is a light strike, held past HEAVY and let go a heavy one; the
// right button held is the guard; Q the form's special; Space a dodge; 1 to 7
// a form. Walking is the move stick or the keys, turned from the camera's way
// into the fight's ground (x, z), so forward is always where you look.
//
//   HEAVY → s
//   createStrike() → { down(t), up(t) → 'light' | 'heavy' | null }: one press read as a strike
//   duelControls({ move, strafe, run, strike, block, special, dodge, form, yaw }) → controls
//     move, strafe: −1…1 (+ forward, + right); yaw: the camera's, radians (the fight's: forward is (sin, cos))

import { idleControls } from '../../../lib/combat/sevenFormsAi';

export const HEAVY = 0.35;

export function createStrike() {
  let at = null;
  return {
    down(t) {
      if (at == null) at = t;
    },
    up(t) {
      if (at == null) return null;
      const held = t - at;
      at = null;
      return held >= HEAVY ? 'heavy' : 'light';
    },
  };
}

export function duelControls({ move = 0, strafe = 0, run = false, strike = null, block = false, special = false, dodge = false, form = -1, yaw = 0 } = {}) {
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
  return { ...c, wx, wz, run: Boolean(run), light: strike === 'light', heavy: strike === 'heavy', block: Boolean(block), special: Boolean(special), dodge: Boolean(dodge), form: Number.isInteger(form) && form >= 0 && form <= 6 ? form : -1 };
}
