// The regions' gas as it lies from a place: lib/space/gas.js's bodies, the
// ones that count from there, written round the place for ./gasPass.js to
// march. Pure numbers: the same place gives the same bodies on every
// machine, so every pilot there sees the same sky.
//
// The place is snapped to a step before anything is worked out from it, and
// the step is small in thick gas (where a little way moves the picture) and
// wide in the open: the snapped place is the key, and a sky is made again
// only when the key changes.
//
// GAS_MOST → the most bodies a sky is made from
// gasFor([x, y, z]) → { key, bodies: [{ centre: [x, y, z] (its middle less the place, in sectors),
//   r (sectors), colours: [hex × 3], seed, form, fine, dust, glow }] }, nearest first
// gasSize({ small, level }) → a face of the gas's cube, in pixels
// WITHIN, withinOf(dist, r) → the share of its glow a body gives from `dist` off its middle: all of it from
//   outside, WITHIN.least from inside

import { SECTOR } from '../../../lib/space/address';
import { REGION_SPAN, gasNear } from '../../../lib/space/gas';

export const GAS_MOST = 16;

// a sky's step: a fortieth of the way to the nearest body's edge, within these
const STEP = Object.freeze([2000, 12000]);
// far gas is faint (the dust between), and gone before the bodies that count
// from here stop being looked for (gasNear's ring), so none comes or goes at a blink
const FAR = Object.freeze([REGION_SPAN * 1.6, REGION_SPAN * 2.8]);

// A body the place is inside lies all round it: marched, its light is a lift over the whole frame and no
// longer a cloud (the owner, 2026-12-14: "Astras background looks so much better"; an empty square of sky
// beside Astra's was three times as bright, and magenta). So a body gives its whole glow only from outside
// itself, and WITHIN.least of it from inside, eased across its edge: gas is seen as clouds with dark sky
// between, and from inside one the sky is the stars' (proofs/Proofs/SkyGas.lean: within_bounds, within_mono).
export const WITHIN = Object.freeze({ least: 0.02, from: 0.7, to: 1.3 });
export const withinOf = (dist, r) => WITHIN.least + (1 - WITHIN.least) * smooth(WITHIN.from * r, WITHIN.to * r, dist);

const SIZE = { ultra: 768, high: 576, mid: 384, low: 192 };
export const gasSize = ({ small = false, level = null } = {}) => (small ? SIZE.low : (SIZE[level] ?? SIZE.mid));

const num = (v) => (Number.isFinite(v) ? v : 0);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export function gasFor(point) {
  const at = [num(point?.[0]), num(point?.[1]), num(point?.[2])];
  // the step from where the ship is, then everything from the snapped place
  const edge = gasNear(at, GAS_MOST).reduce((m, b) => Math.min(m, Math.abs(b.dist - b.r)), Infinity);
  const step = clamp(Math.round(edge / 40 / 1000) * 1000, STEP[0], STEP[1]);
  const p = at.map((v) => Math.round(v / step) * step + 0);
  const found = [];
  for (const b of gasNear(p, GAS_MOST)) {
    const glow = b.glow * (1 - smooth(FAR[0], FAR[1], b.dist)) * withinOf(b.dist, b.r);
    if (glow <= 0) continue;
    found.push({ near: b.dist - b.r, body: { centre: [0, 1, 2].map((i) => (b.at[i] - p[i]) / SECTOR), r: b.r / SECTOR, colours: b.colours, seed: b.seed, form: b.form, fine: b.fine, dust: b.dust, glow } });
  }
  found.sort((a, b) => a.near - b.near);
  return { key: found.length ? `${step}:${p.join(',')}` : 'none', bodies: found.map((f) => f.body) };
}
