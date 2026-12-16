import { describe, expect, it } from 'vitest';
import { errorOf, furnaceOf, highlightOf, shadowOf, verdict } from './compare';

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

  it('reads a furnace sphere and says what is past its tolerance', () => {
    expect(furnaceOf(imgOf(() => 1), [{ cx: 32, cy: 32, r: 8 }])[0]).toBeCloseTo(1, 9);
    expect(verdict({ energy: 0.5, error: [0.1, 0.3, 0.1] }, { energy: [0.8, 1.25], error: 0.2 })).toEqual(['energy', 'error']);
  });
});
