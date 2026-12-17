import { describe, expect, it } from 'vitest';
import { REACH_MID, REACH_SPAN, SHELL_SET, outlineDeviation, reachMean, reachOf, shellArcs, shellSet } from './outline';
import { envelope, seedOf } from './rules';

// a mask of where f(x, y) holds, over [-1, 1]² at n pixels each way
const maskOf = (n, f) => {
  const m = new Uint8Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) m[j * n + i] = f(((i + 0.5) / n) * 2 - 1, 1 - ((j + 0.5) / n) * 2) ? 1 : 0;
  return m;
};
// A cloud seen from `view` (a unit direction): its gas's column through each pixel of the plane square to the view, over
// its bounding sphere, `steps` samples a ray; the mask where the column is past `share` of the most (its faint edge, as an
// eye would see it against the dark)
const seen = (form, seed, view, { n = 72, steps = 28, share = 0.03 } = {}) => {
  const up = Math.abs(view[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const nrm = (v) => v.map((x) => x / Math.hypot(...v));
  const right = nrm(cross(up, view));
  const top = cross(view, right);
  const col = new Float64Array(n * n);
  let most = 0;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n) * 2 - 1;
      const y = 1 - ((j + 0.5) / n) * 2;
      if (x * x + y * y >= 1) continue;
      const h = Math.sqrt(1 - x * x - y * y);
      let sum = 0;
      for (let k = 0; k < steps; k++) {
        const t = -h + (2 * h * (k + 0.5)) / steps;
        sum += envelope(form, [0, 1, 2].map((a) => right[a] * x + top[a] * y + view[a] * t), seed);
      }
      col[j * n + i] = (sum * 2 * h) / steps;
      most = Math.max(most, col[j * n + i]);
    }
  return Uint8Array.from(col, (c) => (c > share * most ? 1 : 0));
};
const VIEWS = [[0, 0, 1], [1, 0, 0], [0.48, 0.6, 0.64]];
const SEEDS = ['cradle', 'veil', 7, 'expanse-12'].map(seedOf);

describe('how near an outline is to an ellipse', () => {
  it('reads a disc, and an ellipse at any turn, as one: a few hundredths', () => {
    expect(outlineDeviation(maskOf(160, (x, y) => x * x + y * y < 0.8), 160)).toBeLessThan(0.02);
    for (const a of [0, 0.4, 1.1]) {
      const [c, s] = [Math.cos(a), Math.sin(a)];
      expect(outlineDeviation(maskOf(160, (x, y) => ((c * x + s * y) / 0.9) ** 2 + ((-s * x + c * y) / 0.45) ** 2 < 1), 160)).toBeLessThan(0.03);
    }
  });
  it('reads lobes and bays as far from one, and a speck as too small to judge', () => {
    const lobed = maskOf(160, (x, y) => Math.hypot(x, y) < 0.55 + 0.2 * Math.sin(3 * Math.atan2(y, x)) + 0.12 * Math.sin(5 * Math.atan2(y, x) + 1));
    expect(outlineDeviation(lobed, 160)).toBeGreaterThan(0.1);
    expect(outlineDeviation(maskOf(160, (x, y) => x * x + y * y < 0.01), 160)).toBeNull();
  });
});

describe('a cloud’s own outline', () => {
  it('reaches between its bounds each way, and never to the sphere that is marched, breathing or not', () => {
    let lo = 1, hi = 0;
    for (const seed of SEEDS)
      for (let k = 0; k < 2000; k++) {
        const z = 1 - (2 * (k + 0.5)) / 2000;
        const r = Math.sqrt(1 - z * z);
        const a = k * 2.399963;
        const v = reachOf([r * Math.cos(a), z, r * Math.sin(a)], seed);
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
    expect(lo).toBeGreaterThanOrEqual(REACH_MID - REACH_SPAN);
    expect(hi).toBeLessThanOrEqual(REACH_MID + REACH_SPAN);
    expect(hi * 1.035).toBeLessThan(1); // (shaders.js's nebBreath: 3.5 % at most)
    expect(hi - lo).toBeGreaterThan(0.25); // (a lobe half again as far as a bay, at least)
  });
  it('is the same for the same seed, and another for another', () => {
    expect(reachOf([0.3, 0.1, -0.5], SEEDS[0])).toBe(reachOf([0.3, 0.1, -0.5], seedOf('cradle')));
    expect(reachOf([0.3, 0.1, -0.5], SEEDS[0])).not.toBeCloseTo(reachOf([0.3, 0.1, -0.5], SEEDS[1]), 3);
  });
  it('leaves two thirds and more of a remnant’s shell open: a few sheets, never a closed loop', () => {
    for (const seed of SEEDS) {
      let open = 0;
      for (let k = 0; k < 2000; k++) {
        const z = 1 - (2 * (k + 0.5)) / 2000;
        const r = Math.sqrt(1 - z * z);
        if (shellArcs([r * Math.cos(k * 2.399963), z, r * Math.sin(k * 2.399963)], seed) < 0.5) open++;
      }
      // (the same share of every remnant: the level is taken from each seed's own mean)
      expect(open / 2000).toBeGreaterThan(0.6);
      expect(open / 2000).toBeLessThan(0.8);
    }
  });
  it('knows a seed’s reach averaged over the sky', () => {
    for (const seed of SEEDS) {
      let sum = 0;
      for (let k = 0; k < 20000; k++) {
        const z = 1 - (2 * (k + 0.5)) / 20000;
        const r = Math.sqrt(1 - z * z);
        sum += reachOf([r * Math.cos(k * 2.399963), z, r * Math.sin(k * 2.399963)], seed);
      }
      expect(reachMean(seed)).toBeCloseTo(sum / 20000, 3);
    }
  });
});

describe('a remnant’s sheets at their own depths', () => {
  it('sets each in from the reach by its own share, never out past it', () => {
    for (const seed of SEEDS) {
      let lo = Infinity, hi = -Infinity;
      for (let k = 0; k < 2000; k++) {
        const z = 1 - (2 * (k + 0.5)) / 2000;
        const r = Math.sqrt(1 - z * z);
        const s = shellSet([r * Math.cos(k * 2.399963), z, r * Math.sin(k * 2.399963)], seed);
        lo = Math.min(lo, s);
        hi = Math.max(hi, s);
      }
      expect(lo).toBeGreaterThanOrEqual(1); // (a radius is only ever taken up: the sheet only ever in, so nothing is cut by the sphere that is marched)
      expect(hi).toBeLessThanOrEqual(1 + SHELL_SET.depth);
      expect(hi - lo).toBeGreaterThan(0.3); // (one sheet at seven tenths of another's radius, at least)
    }
  });
});

// The owner: "Some of the nebulas look weird bc it looks like a circle in the sky and not natural gas". A cloud seen
// whole, from any side, has an outline of its own: off an ellipse by 0.07 on the mean over its sides and seeds, and
// by 0.035 from the side nearest one (a lobed cloud seen down a lobe's axis is the roundest it gets). The plain
// ellipsoid it had is under 0.03 from every side: an ellipse, give or take its pixels.
describe('no nebula is a circle on the sky', () => {
  it.each(['cloud', 'shell', 'nursery'])('a %s, seen from three sides, four seeds', (form) => {
    const all = SEEDS.flatMap((seed) => VIEWS.map((view) => outlineDeviation(seen(form, seed, view), 72, { least: 200 })));
    expect(Math.min(...all)).toBeGreaterThan(0.035);
    expect(all.reduce((a, b) => a + b) / all.length).toBeGreaterThan(0.07);
  });
  it('fails the plain ellipsoid it was', () => {
    for (const form of ['cloud', 'shell', 'nursery']) {
      const all = VIEWS.map((view) => outlineDeviation(seen(form, null, view), 72, { least: 200 }));
      expect(Math.max(...all)).toBeLessThan(0.03); // (its pixels' steps, at 72 across)
      expect(all.reduce((a, b) => a + b) / all.length).toBeLessThan(0.035);
    }
  });
});
