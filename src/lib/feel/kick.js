// A kick: the camera pushed a little toward a hit or along a clash, and let
// back, a push with a direction that falls away as e^(−t/τ), so it is back to
// rest in about four τ (0.18 s) and never swings past it. It never grows
// between two steps and never passes its cap (proofs/Proofs/FeelTable.lean).
// Pure: the scene adds the offsets to its camera's yaw and pitch after placing
// it. With motion reduced (calm) it takes no kick.
//
//   createKick({ tau = KICK_TAU, cap = CAPS.kick, calm = false }) → { add(x, y, degrees), step(dt) → { yaw, pitch }, reset() }
//     add: a push of `degrees` along (x, y) (x across, y up; any length, only its way counts)
//     step: the offsets in degrees after dt seconds, one record filled in place; a kick that landed since the last
//       step is drawn whole on it (a late frame does not eat it before it is seen), and falls from there

import { CAPS } from './events.js';

export const KICK_TAU = 0.045;

export function createKick({ tau = KICK_TAU, cap = CAPS.kick, calm = false } = {}) {
  const out = { yaw: 0, pitch: 0 };
  let x = 0;
  let y = 0;
  let fresh = false; // (a kick landed since the last step: drawn whole on that step, whatever its length)
  return {
    add(dx, dy, degrees) {
      const n = Math.hypot(dx, dy);
      if (calm || !(n > 0) || !(degrees > 0) || !Number.isFinite(n)) return;
      x += (dx / n) * degrees;
      y += (dy / n) * degrees;
      fresh = true;
      // (held to its cap along its own way: a pile of kicks is one at the cap)
      const m = Math.hypot(x, y);
      if (m > cap) {
        x *= cap / m;
        y *= cap / m;
      }
    },
    step(dt) {
      // (the step a kick lands in falls by nought, as a step of no time: the proof's step_not_grow at dt = 0)
      const k = dt > 0 && !fresh ? Math.exp(-dt / tau) : 1;
      fresh = false;
      x *= k;
      y *= k;
      if (Math.abs(x) < 1e-5 && Math.abs(y) < 1e-5) x = y = 0;
      out.yaw = x;
      out.pitch = y;
      return out;
    },
    reset() {
      x = y = 0;
      fresh = false;
      out.yaw = 0;
      out.pitch = 0;
    },
  };
}
