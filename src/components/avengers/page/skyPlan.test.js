import { describe, expect, it } from 'vitest';
import { NEAR, skyPlan, stars } from './skyPlan';

const SIZES = [
  [1440, 900],
  [1920, 1080],
  [1024, 768],
  [820, 1180],
  [2560, 1080],
];
const edgeGap = ({ a, b }) => Math.hypot(b.x - a.x, b.y - a.y) - a.r - b.r;

describe('the masthead’s sky', () => {
  it('never lets the two Earths overlap, however little is held', () => {
    for (const [w, h] of SIZES) {
      for (let k = 0; k <= 1; k += 0.05) expect(edgeGap(skyPlan(w, h, k)), `${w}x${h} at ${k}`).toBeGreaterThan(0);
    }
  });
  it('parts them as more is held, and never draws them closer', () => {
    for (const [w, h] of SIZES) {
      let was = -Infinity;
      for (let k = 0; k <= 1.0001; k += 0.05) {
        const { gap } = skyPlan(w, h, k);
        expect(gap).toBeGreaterThanOrEqual(was);
        was = gap;
      }
      expect(skyPlan(w, h, 0).gap).toBeCloseTo(Math.min(w, h) * NEAR, 6);
    }
  });
  it('keeps both on the canvas at their furthest', () => {
    for (const [w, h] of SIZES) {
      const { a, b } = skyPlan(w, h, 1);
      expect(a.x - a.r, `${w}x${h}`).toBeGreaterThanOrEqual(0);
      expect(b.x + b.r, `${w}x${h}`).toBeLessThanOrEqual(w);
    }
  });
  it('wears the boundary hardest when nothing is held, and not at all when everything is', () => {
    expect(skyPlan(1440, 900, 0).seam).toBe(1);
    expect(skyPlan(1440, 900, 1).seam).toBe(0);
  });
  it('reads nonsense as nothing held', () => {
    expect(skyPlan(1440, 900, NaN)).toEqual(skyPlan(1440, 900, 0));
    expect(skyPlan(1440, 900, 7)).toEqual(skyPlan(1440, 900, 1));
    expect(Number.isFinite(skyPlan(0, 0, 0.5).a.x)).toBe(true);
  });
  it('draws the same stars every time', () => {
    expect(stars(40)).toEqual(stars(40));
    for (const s of stars(40)) expect(s.x >= 0 && s.x <= 1 && s.y >= 0 && s.y <= 1).toBe(true);
  });
});
