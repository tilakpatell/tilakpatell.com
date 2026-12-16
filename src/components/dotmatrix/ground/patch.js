// The ground the gaming world stands on: a square of Astra's planet Pelara,
// read on the CPU through the one way into a generated world
// (src/lib/space/world.js; the design: docs/superpowers/specs/
// 2026-12-15-dot-matrix-gaming-world-design.md, "The ground"). The world and
// the place on it are pinned, so the ground never drifts.
//
// The page's frame: x east, z south (three's), y up, in metres, the origin
// at the anchor and at height 0. A point is the anchor's tangent plane
// pushed back onto the sphere, so the patch is Astra's own ground at its real
// size. Astra's noise holds no detail finer than about 100 m there (measured
// 2026-12-15: heights 4 m apart lie on a line to a centimetre), so a 12 m
// grid loses nothing; it costs about 17 µs a sample in Node.
//
// Pure: Astra's modules alone, no page; runs in a worker.
//
//   WORLD, ANCHOR, PATCH (m, the side), STEP (m, the grid's)
//   directionAt(x, z) → the unit direction on the world under (x, z)
//   rawHeight(x, z) → metres over the anchor, from Astra
//   sampleGrid({ step, height, size }) → { n, step, half, heights: Float32Array } (row-major, z down the rows;
//     size: the side, PATCH by default)
//   FAR, FAR_STEP, farGrid() → the ring of Astra's ground round the patch out to the horizon: a coarse
//     grid over FAR metres, sunk SINK under the patch inside it so the patch covers it, meeting it at its edge
//   gridHeight(grid, x, z) → metres, bilinear; past the patch its edge

import { heightOf, worldOf } from '../../../lib/space/world.js';

export const WORLD = 'u1:mw:0:2';
// (a gentle upland: 122 m of relief across the patch, at about 1,070 m over the sea. Chosen again with the ground's
// version 12, where `plates` made the first anchor, [0.199, 0.98, -0.00038], a 529 m slope: the nearest place of
// the patch's own bars, 0.7° from it, found by a search round it on the CPU twin, 2026-12-16)
export const ANCHOR = Object.freeze(unit([0.21057, 0.97757, -0.00377]));
export const PATCH = 3072;
export const STEP = 12;
export const FAR = 12288;
export const FAR_STEP = 96;
export const SINK = 6;

function unit(v) {
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
}

const world = worldOf(WORLD);
const R = world.r * 1000;
// east and north on the tangent plane at the anchor
const EAST = unit([-ANCHOR[2], 0, ANCHOR[0]]);
const NORTH = [
  ANCHOR[1] * EAST[2] - ANCHOR[2] * EAST[1],
  ANCHOR[2] * EAST[0] - ANCHOR[0] * EAST[2],
  ANCHOR[0] * EAST[1] - ANCHOR[1] * EAST[0],
];
const DATUM = heightOf(world, ANCHOR);

export function directionAt(x, z) {
  return unit([0, 1, 2].map((i) => ANCHOR[i] * R + EAST[i] * x - NORTH[i] * z));
}

export const rawHeight = (x, z) => heightOf(world, directionAt(x, z)) - DATUM;

export function sampleGrid({ step = STEP, height = rawHeight, size = PATCH } = {}) {
  const n = Math.round(size / step) + 1;
  const half = size / 2;
  const heights = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) heights[j * n + i] = height(i * step - half, j * step - half);
  return { n, step, half, heights };
}

export function gridHeight({ n, step, half, heights }, x, z) {
  const fx = Math.min(n - 1, Math.max(0, (x + half) / step));
  const fz = Math.min(n - 1, Math.max(0, (z + half) / step));
  const i = Math.min(n - 2, Math.floor(fx));
  const j = Math.min(n - 2, Math.floor(fz));
  const u = fx - i;
  const v = fz - j;
  const a = heights[j * n + i];
  const b = heights[j * n + i + 1];
  const c = heights[(j + 1) * n + i];
  const d = heights[(j + 1) * n + i + 1];
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

export function farGrid({ height = rawHeight } = {}) {
  const inner = PATCH / 2;
  return sampleGrid({ step: FAR_STEP, size: FAR, height: (x, z) => height(x, z) - (Math.abs(x) < inner && Math.abs(z) < inner ? SINK : 0) });
}
