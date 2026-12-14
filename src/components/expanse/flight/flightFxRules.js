// The numbers behind ./flightFx.js, pure: how the air's streaks look at a
// speed, how hard the wash throws dust up at a height, and the dust's colour
// on a planet. No three.js, so it's tested in Node.
//
//   STREAK: { count, inner, outer, near, far } (metres round and along the camera's view)
//   DUST: { count, size, spread, out, rise, drag, life, alpha, reach, rate }
//   puffAlpha(u, v) → 0…1: a mote's soft round edge, u and v across its square 0…1
//   streakLook(speed) → { opacity 0…1, length m }: none slow, full on the burn
//   dustRate({ alt, speed, phase }) → motes a second: within DUST.reach of the ground, more the
//     lower, most from a hovering ship's jets or one setting down or lifting off; none parked
//   BURST: { count, out, rise, life }: the ring of dust the ship throws out as it sets down
//   burstOf(was, phase) → motes thrown this frame: BURST.count the frame a landing ('land')
//     becomes a ship down ('down'), else 0
//   VAPOUR: { rate, spread, life, alpha }: the cloud torn off the hull on the way down
//   vapourRate({ phase, speed, deck }) → motes a second: only arriving, by the planet's cloud
//     deck (src/lib/space/descentAir.js's, 0…1: none on an airless or a clear world) and the speed
//   lensKick(speed) → degrees the chase's lens widens by: a little at cruise, most on the burn
//   shakeOf(speed) → metres the chase camera trembles by on the burn (0 short of it)
//   dustColourOf(spec, wet) → '#rrggbb': the ground's low colour (its own palette's, then the
//     planet's), half way to a pale warm grey: dust; over water, spray

import { SHIP } from './flightRules';

export const STREAK = { count: 60, inner: 9, outer: 30, near: 1, far: 160 };
export const DUST = { count: 220, size: 2.4, spread: 14, out: 16, rise: 5, drag: 1.4, life: 1.6, alpha: 0.6, reach: 45, rate: 160 };

export const BURST = { count: 70, out: 34, rise: 3, life: 1.3 };
export const VAPOUR = { rate: 110, spread: 5, life: 0.9, alpha: 0.5, colour: '#eef2f6' };

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const FROM = 150; // m/s: where the streaks begin to show

export function streakLook(speed) {
  const v = Number(speed) || 0;
  const cruise = clamp01((v - FROM) / (SHIP.speedMax - FROM));
  const burn = clamp01((v - SHIP.speedMax) / (SHIP.burn - SHIP.speedMax));
  return { opacity: 0.12 * cruise + 0.2 * burn, length: 3 + 6 * cruise + 12 * burn };
}

export function lensKick(speed) {
  const v = Number(speed) || 0;
  return 4 * clamp01((v - FROM) / (SHIP.speedMax - FROM)) + 9 * clamp01((v - SHIP.speedMax) / (SHIP.burn - SHIP.speedMax));
}

export const shakeOf = (speed) => 0.18 * clamp01(((Number(speed) || 0) - SHIP.speedMax) / (SHIP.burn - SHIP.speedMax));

export function puffAlpha(u, v) {
  const d = Math.hypot(u - 0.5, v - 0.5) * 2;
  return d >= 1 ? 0 : (1 - d) * (1 - d);
}

const WASH = { fly: 0.35, land: 1, lift: 1 };

export function dustRate({ alt, speed, phase }) {
  if (!Number.isFinite(alt) || alt > DUST.reach || !(phase in WASH)) return 0;
  const near = clamp01(1 - Math.max(0, alt) / DUST.reach);
  const hover = clamp01(1 - (Number(speed) || 0) / SHIP.hover);
  // (a fast pass low throws a little; jets pushing straight down, the most)
  const push = phase === 'fly' ? WASH.fly + (1 - WASH.fly) * hover : WASH[phase];
  return DUST.rate * near * near * push;
}

export const burstOf = (was, phase) => (was === 'land' && phase === 'down' ? BURST.count : 0);

export function vapourRate({ phase, speed, deck }) {
  if (phase !== 'arrive' || !(deck > 0)) return 0;
  return VAPOUR.rate * clamp01(deck) * clamp01((Number(speed) || 0) / SHIP.speedMax);
}

const hex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
function rgbOf(s) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(s ?? ''));
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function dustColourOf(spec, wet) {
  if (wet) return '#e6f1fb';
  const c = rgbOf(spec?.ground?.palette?.low) ?? rgbOf(spec?.palette?.low) ?? [176, 160, 136];
  // (dust in the air is the ground lit and thinned: a third of the way to a pale warm grey)
  return hex(c.map((v, i) => v + ([232, 226, 214][i] - v) * 0.5));
}
