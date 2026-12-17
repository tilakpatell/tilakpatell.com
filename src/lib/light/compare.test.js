import { describe, expect, it } from 'vitest';
import { castOf, edgeOf, errorOf, furnaceOf, glintOf, highlightOf, shadowOf, strayOf, verdict } from './compare';

const W = 64;
const H = 64;
const imgOf = (fn) => {
  const rgb = new Float32Array(W * H * 3);
  const alpha = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = fn(x, y);
    rgb.set([v, v, v], (y * W + x) * 3);
    alpha[y * W + x] = 1;
  }
  return { width: W, height: H, rgb, alpha };
};

describe('the bench’s measures', () => {
  it('finds nothing between a picture and itself, and twice the light where there is', () => {
    const a = imgOf((x) => x / W);
    expect(errorOf(a, a).channel).toEqual([0, 0, 0]);
    const b = imgOf((x) => (2 * x) / W);
    const e = errorOf(a, b);
    expect(e.energy).toBeCloseTo(2, 6);
    expect(e.lit).toBeCloseTo(2, 1);
  });

  it('weighs a shade the reference has black against a hundredth of its light', () => {
    const ref = imgOf((x) => (x < 32 ? 0 : 1));
    const rt = imgOf((x) => (x < 32 ? 0.5 : 1));
    expect(errorOf(ref, rt).shade).toBeGreaterThan(40);
    expect(errorOf(ref, ref).shade).toBe(1);
  });

  it('finds a glint where it is, and its width', () => {
    const img = imgOf((x, y) => Math.exp(-((x - 40) ** 2 + (y - 20) ** 2) / 18));
    const h = highlightOf(img, { cx: 32, cy: 32, r: 30 });
    expect(h.x).toBeCloseTo(40, 0);
    expect(h.y).toBeCloseTo(20, 0);
    // (half the peak at r² = 18 ln 2: a patch 2√(18 ln 2) ≈ 7 across; the peak read at the 99th centile, a
    // little under the top, widens it by a pixel or two)
    expect(h.width).toBeGreaterThan(6);
    expect(h.width).toBeLessThan(10);
  });

  it('measures a shadow’s darkness and its soft edge', () => {
    const soft = (k) => imgOf((x, y) => Math.min(1, Math.max(0.2, 0.2 + (0.8 * (Math.hypot(x - 32, y - 32) - 10)) / k)));
    const hard = shadowOf(soft(0.5), { cx: 32, cy: 32, r: 28 });
    const wide = shadowOf(soft(8), { cx: 32, cy: 32, r: 28 });
    expect(hard.dark).toBeCloseTo(0.2, 2);
    // (the 10–90 % edge of a ramp k wide is 0.8 k)
    expect(wide.penumbra).toBeGreaterThan(5);
    expect(wide.penumbra).toBeLessThan(8);
    expect(hard.penumbra).toBeLessThan(1.5);
  });

  it('reads a glint by what it carries, wherever in a pixel it falls', () => {
    // the same light in one pixel, or spread over four: the same energy, and the patch's peak near it
    const one = imgOf((x, y) => (x === 30 && y === 30 ? 4 : 0));
    const four = imgOf((x, y) => ((x === 30 || x === 31) && (y === 30 || y === 31) ? 1 : 0));
    const at = { cx: 32, cy: 32, r: 20 };
    expect(glintOf(one, at).energy).toBeCloseTo(4, 9);
    expect(glintOf(four, at).energy).toBeCloseTo(4, 9);
    expect(glintOf(one, at).peak).toBeCloseTo(4 / 9, 9);
    expect(glintOf(four, at).peak).toBeCloseTo(4 / 9, 9);
    // (outside the disc counts for nothing)
    expect(glintOf(one, { cx: 5, cy: 5, r: 4 }).energy).toBe(0);
  });

  it('finds the light a path puts where the reference has none', () => {
    const ref = imgOf((x) => (x < 32 ? 0 : 1));
    expect(strayOf(ref, ref, { white: 1 })).toBe(0);
    // a rim of 0.3 over a quarter of the dark side: 0.075 of white there
    const rim = imgOf((x) => (x < 8 ? 0.3 : x < 32 ? 0 : 1));
    expect(strayOf(ref, rim, { white: 1 })).toBeCloseTo(0.075, 6);
    // (what the reference lights is not stray, however bright the path has it)
    expect(strayOf(ref, imgOf((x) => (x < 32 ? 0 : 5)), { white: 1 })).toBe(0);
  });

  it('measures a shadow’s straight edge: its width, its place, its shade', () => {
    const ramp = (at, k, dark = 0) => imgOf((x) => Math.min(1, Math.max(dark, dark + ((1 - dark) * (x - at + k / 2)) / k)));
    const soft = edgeOf(ramp(30, 10));
    // (10 % to 90 % of a ramp k wide is 0.8 k; its half-way line is its middle)
    expect(soft.width).toBeCloseTo(8, 1);
    expect(soft.at).toBeCloseTo(30, 1);
    expect(soft.dark).toBe(0);
    expect(edgeOf(ramp(30, 2)).width).toBeCloseTo(1.6, 1);
    expect(edgeOf(ramp(36, 10)).at - soft.at).toBeCloseTo(6, 1);
    expect(edgeOf(ramp(30, 10, 0.25)).dark).toBeCloseTo(0.25, 6);
    // the shade on the right reads the same
    const mirrored = imgOf((x) => Math.min(1, Math.max(0, (33 - x + 5) / 10)));
    expect(edgeOf(mirrored).width).toBeCloseTo(8, 1);
    // no shadow, no edge
    expect(edgeOf(imgOf(() => 1)).width).toBeNull();
  });

  it('weighs a cast shadow by how much of the reference’s it covers', () => {
    const on = new Float32Array(W * H).fill(1);
    const shadow = (x0, x1, dark = 0) => imgOf((x, y) => (x >= x0 && x < x1 && y >= 20 && y < 40 ? dark : 1));
    const ref = shadow(10, 30);
    expect(castOf(ref, ref, on).overlap).toBe(1);
    // moved half its width: a third of what either covers
    expect(castOf(ref, shadow(20, 40), on).overlap).toBeCloseTo(1 / 3, 6);
    // none at all, and one too light to be a shadow
    expect(castOf(ref, imgOf(() => 1), on).overlap).toBe(0);
    expect(castOf(ref, shadow(10, 30, 0.6), on).overlap).toBe(0);
    expect(castOf(ref, shadow(10, 30, 0.4), on).dark).toBeCloseTo(0.4, 6);
    // (only the plate's pixels count)
    const half = on.map((_, i) => (i % W < 20 ? 1 : 0));
    expect(castOf(ref, shadow(10, 20), half).overlap).toBe(1);
  });

  it('reads a furnace sphere and says what is past its tolerance', () => {
    expect(furnaceOf(imgOf(() => 1), [{ cx: 32, cy: 32, r: 8 }])[0]).toBeCloseTo(1, 9);
    expect(verdict({ energy: 0.5, error: [0.1, 0.3, 0.1] }, { energy: [0.8, 1.25], error: 0.2 })).toEqual(['energy', 'error']);
  });
});
