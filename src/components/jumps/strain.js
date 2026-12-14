// A jump torn out of a black hole's grip, on the page's jump. The scene
// strains first (universe/escape.js's strainFor: the lens drawn in, the
// shaking, the glare), then the page's jump plays; this is the hole carried
// on into it, over whichever crew's overlay plays (StrainCover.jsx): its
// shadow in the middle of the view, its bright ring round it and the view
// shaking, held while the jump drifts, drawn in as it accelerates away, and
// torn open at the flash, a ring of the hole's light thrown out past the
// edges, gone by the tunnel. On the jump's own timeline (hyperspace3d/
// timeline.js's T), so it keeps time with every overlay. Pure.
//
// strainOf(v) → how hard the hole had the ship, 0 to 1, or 0 for none (the
//   scenes send it only for a jump that strained: no threshold of escape.js's
//   here, so the site's shell, which plays every jump, loads none of the universe)
// strainAt(k, ms) → { show (0 to 1, all of it), hole (its shadow's radius),
//   ring (its ring's brightness, 0 to 1), burst (the torn ring's radius, 0
//   till the flash), flare (its brightness), x, y (the shake), gone } — the
//   radii and the shake as shares of the view's shorter side

import { T, clamp, ease } from '../hyperspace3d/timeline';

export const STRAIN = Object.freeze({ hole: 0.05, more: 0.09, ring: 0.035, shake: 0.012, fadeIn: 120, burst: 1.1 });

export const strainOf = (v) => (Number.isFinite(v) && v > 0 ? clamp(v) : 0);

const NONE = Object.freeze({ show: 0, hole: 0, ring: 0, burst: 0, flare: 0, x: 0, y: 0, gone: true });

// (a shake that never repeats in a jump's length: two sines out of step)
const wobble = (ms, a, b) => Math.sin(ms * a) * 0.6 + Math.sin(ms * b + 1.7) * 0.4;

export function strainAt(k, ms) {
  const s = strainOf(k);
  if (!s || !Number.isFinite(ms) || ms >= T.tunnel) return NONE;
  const t = Math.max(0, ms);
  const show = clamp(t / STRAIN.fadeIn);
  // (held while it drifts, then drawn in as the jump accelerates: gone into a point at the flash)
  const away = ease(clamp((t - T.drift) / (T.flash - T.drift)));
  const hole = t < T.flash ? (STRAIN.hole + STRAIN.more * s) * (1 - away) : 0;
  const ring = t < T.flash ? (0.55 + 0.45 * s) * (1 - 0.5 * away) : 0;
  // (torn open at the flash: the ring thrown out, fading as the tunnel opens)
  const after = clamp((t - T.flash) / (T.tunnel - T.flash));
  const burst = t >= T.flash ? STRAIN.hole + STRAIN.burst * ease(after) : 0;
  const flare = t >= T.flash ? (0.6 + 0.4 * s) * (1 - after) ** 2 : 0;
  // (the shake, hardest held in the grip, eased off as it tears free)
  const amp = STRAIN.shake * (0.4 + 0.6 * s) * (t < T.flash ? 1 - 0.6 * away : 1 - after);
  return { show, hole, ring, burst, flare, x: amp * wobble(t, 0.071, 0.113), y: amp * wobble(t, 0.089, 0.057), gone: false };
}
