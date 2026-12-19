// The film's answer to a fight (./events.js's `film`), as the picture chain's numbers: a hit on the hull dips the
// exposure at once by its step and eases back over its length (an exposure multiplier, 2^EV), and while the fight is
// critical the picture's own vignette draws in and holds. Nothing changes colour (the owner, 2026-12-17: the red wash
// of a hit goes). Pure: the scene hands the chain `exposure` (times its own) and `vignette` (added to its own).
//
//   createFilm({ enterMs, leaveMs }) → { hit(film), hold(vignette), step(dt) → { exposure, vignette }, now(), reset() }
//     now(): the last step's record, unstepped (a second reader in the same frame)
//     hit: a row's film (or null: nothing); the deeper of two dips that overlap stands
//     hold: the vignette to draw in to (0: let it go), eased in over enterMs and out over leaveMs (150 and 400 by
//       default: runtime/hud/presence.js's ENTER_MS and LEAVE_MS, which runtime/hud/fightState.test.js holds them to)
//   dipAt(ev, ms, t) → the EV a dip of `ev` lasting `ms` leaves `t` ms in: ev × (1 − t/ms)², nought past its end

import { CAPS } from './events.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function dipAt(ev, ms, t) {
  if (!(ms > 0) || !(t < ms)) return 0;
  const k = 1 - Math.max(0, t) / ms;
  return ev * k * k;
}

export function createFilm({ enterMs = 150, leaveMs = 400 } = {}) {
  const out = { exposure: 1, vignette: 0 };
  let ev = 0; // (the dip running: its step, its length and how far in)
  let len = 0;
  let age = 0;
  let want = 0;
  let vig = 0;
  let span = 0; // (how far the vignette moves to reach what is wanted, from where it stood as the hold changed)
  return {
    hit(film) {
      if (!film || !(film.ev < 0) || !(film.ms > 0)) return;
      const e = clamp(film.ev, -CAPS.ev, 0);
      const ms = Math.min(film.ms, CAPS.filmMs);
      // (the deeper of the two, now: what is left of the running one against the new one's start)
      if (e < dipAt(ev, len, age)) {
        ev = e;
        len = ms;
        age = 0;
      }
    },
    hold(v) {
      const w = clamp(Number.isFinite(v) ? v : 0, 0, CAPS.vignette);
      if (w !== want) span = Math.abs(w - vig);
      want = w;
    },
    step(dt) {
      const ms = dt > 0 ? dt * 1000 : 0;
      age += ms;
      out.exposure = 2 ** dipAt(ev, len, age);
      if (age >= len) ev = len = age = 0;
      // (in over enterMs, out over leaveMs, in a straight line: a state's change by the property that draws it)
      if (vig < want) vig = enterMs > 0 ? Math.min(want, vig + (ms / enterMs) * span) : want;
      else if (vig > want) vig = leaveMs > 0 ? Math.max(want, vig - (ms / leaveMs) * span) : want;
      out.vignette = vig;
      return out;
    },
    now: () => out,
    reset() {
      ev = len = age = want = vig = span = 0;
      out.exposure = 1;
      out.vignette = 0;
    },
  };
}
