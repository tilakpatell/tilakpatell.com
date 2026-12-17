// An engine's plume as it was solved ahead of time (scripts/houdini/ships/plume_bake.py): which bakes there are,
// and the arithmetic the raymarch (lib/three/plumeVolume.js and its node twin) does on them, pure and tested.
// The page: docs/architecture/engines.md; the design: docs/superpowers/specs/2026-12-17-engine-plumes-design.md.
//
// A bake is one kind of engine (engineKinds.js) in one medium, vacuum or air, solved at three thrusts. Its mean
// is (s along the axis from the mouth, r out from it, in nozzle radii) for each thrust; its detail the boost's
// turbulence as a ratio to the mean, round the axis, out in the plume's own half-widths and down a window of the
// plume that is periodic, so it scrolls down the plume for ever with no seam.
//
// PLUME_LEVELS: the thrusts each bake holds (engineKinds.js's LEVELS: idle, cruise, boost)
// BAKED: { [kind]: [medium] }: the bakes there are
// bakeOf(kind, medium) → { kind, medium, mean, detail, meta } (the files' paths), or null
// levelPair(thrust) → { lo, hi, k, fade }: the two baked thrusts it falls between (indices into PLUME_LEVELS),
//   how far from the first to the second, and how much of the idle's plume under idle (to nothing at 0)
// share(byte) → what a stored byte holds (the bake keeps the square root of each share, for the dark end)
// mediumMix(air) → how much of the air's bake, against the vacuum's: the pressure's square root (0 vacuum …
//   1 sea level), as engineKinds.js's plumeAt takes a plume's edge
// scrollsAt(t, speed, window) → [u, u2]: the detail's two scrolls down its window at a time, each 0 … 1; the
//   second slower and so out of step, so the turbulence changes as it goes rather than slides as one picture
// detailAt({ s, r, theta, halfWidth, scroll }, { from, window, rMax }) → { u, v, w }: where a point of the plume
//   is in the detail, each 0 … 1 (u round, v out, w down), scrolled by `scroll` of the window

import { LEVELS } from './engineKinds.js';

export const PLUME_LEVELS = Object.freeze([LEVELS.idle, LEVELS.cruise, LEVELS.boost]);

export const BAKED = Object.freeze({ ion: Object.freeze(['vacuum', 'air']) });

export function bakeOf(kind, medium) {
  if (!Object.hasOwn(BAKED, kind) || !BAKED[kind].includes(medium)) return null;
  const base = `/plumes/${kind}-${medium}`;
  return { kind, medium, mean: `${base}-mean.webp`, detail: `${base}-detail.webp`, meta: `${base}.json` };
}

export function levelPair(thrust) {
  const t = Number.isFinite(thrust) ? thrust : 0;
  const [idle] = PLUME_LEVELS;
  const top = PLUME_LEVELS.length - 1;
  if (t <= idle) return { lo: 0, hi: 0, k: 0, fade: Math.max(0, t / idle) };
  if (t >= PLUME_LEVELS[top]) return { lo: top, hi: top, k: 0, fade: 1 };
  let lo = 0;
  while (lo < top - 1 && t >= PLUME_LEVELS[lo + 1]) lo++;
  return { lo, hi: lo + 1, k: (t - PLUME_LEVELS[lo]) / (PLUME_LEVELS[lo + 1] - PLUME_LEVELS[lo]), fade: 1 };
}

export const share = (byte) => (byte / 255) ** 2;

export const mediumMix = (air) => Math.sqrt(Math.max(0, Math.min(1, Number.isFinite(air) ? air : 0)));

const fract = (x) => x - Math.floor(x);
// (the second scroll's speed against the first's, and where it starts: any pair not in a small ratio)
export const SECOND = Object.freeze({ speed: 0.61, from: 0.37 });

export function scrollsAt(t, speed, window) {
  const a = (t * speed) / window;
  return [fract(a), fract(a * SECOND.speed + SECOND.from)];
}

export function detailAt({ s, r, theta, halfWidth, scroll }, { from, window, rMax }) {
  return {
    u: fract(theta / (2 * Math.PI)),
    v: Math.min(1, r / Math.max(halfWidth, 1e-6) / rMax),
    // (down the window, scrolled: the gas moves away from the mouth, so the pattern it carries is found further up)
    w: fract((s - from) / window - scroll),
  };
}
