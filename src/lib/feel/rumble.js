// A pad's rumble: the feel table's rumble (./events.js) as the Gamepad API's
// dual-rumble effects, one a pulse, and a thin player that plays them on every
// pad with a motor and does nothing where there is none. The general form of
// what C-137's feedback does for its own events (rickmorty/world/feedback.js).
// effectsOf is pure; the player touches only the pads it is handed.
//
//   effectsOf(rumble) → [{ startDelay, duration, strongMagnitude, weakMagnitude }] (none for null or a silent one)
//   createRumble({ pads }) → { play(rumble), stop() }
//     pads: a list, or a way to read one (padsInUse, or () => navigator.getGamepads()); none: nothing is played
//   padsInUse() → the browser's pads while one is flying (lib/padInUse.js), else none: read only as an event
//     plays, never a frame, so the maps' own reading of the pad (games/pad.js) stays the one poll

import { padInUse } from '../padInUse.js';

const unit = (v) => (v > 0 ? (v < 1 ? v : 1) : 0);
const ms = (v) => (v > 0 ? Math.round(v) : 0);

export function effectsOf(r) {
  if (!r) return [];
  const strongMagnitude = unit(r.strong);
  const weakMagnitude = unit(r.weak);
  const duration = ms(r.ms);
  if ((strongMagnitude === 0 && weakMagnitude === 0) || duration === 0) return [];
  const n = Math.max(1, Math.floor(r.pulses) || 1);
  const gap = ms(r.gap);
  const out = [];
  for (let i = 0; i < n; i++) out.push({ startDelay: i * (duration + gap), duration, strongMagnitude, weakMagnitude });
  return out;
}

// (a pad that can rumble: plugged in, with a motor that plays the dual-rumble)
const motorOf = (p) => (p && p.connected !== false && typeof p.vibrationActuator?.playEffect === 'function' ? p.vibrationActuator : null);
const quiet = () => {};

export function createRumble({ pads = null } = {}) {
  const list = () => (typeof pads === 'function' ? pads() : pads) ?? [];
  return {
    play(r) {
      const fx = effectsOf(r);
      if (!fx.length) return;
      for (const p of list()) {
        const m = motorOf(p);
        if (!m) continue;
        for (const e of fx) m.playEffect('dual-rumble', e)?.catch?.(quiet); // (a pad busy or gone refuses: nothing to do)
      }
    },
    stop() {
      for (const p of list()) motorOf(p)?.reset?.()?.catch?.(quiet);
    },
  };
}

export function padsInUse() {
  if (!padInUse() || typeof navigator === 'undefined') return [];
  try {
    return navigator.getGamepads?.() ?? [];
  } catch {
    return []; // (blocked by a permissions policy)
  }
}
