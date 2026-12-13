import { describe, expect, it } from 'vitest';
import { FAR_BOX, FAR_MAP, axesOf, cornersOf, farDue, farMapFor, fitFar } from './farShadow';

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v) => {
  const l = Math.hypot(...v);
  return v.map((x) => x / l);
};
const SUNS = [unit([0.3, 0.8, -0.5]), unit([-0.9, 0.25, 0.2]), [0, 1, 0], unit([0.01, 1, 0.001]), unit([0.2, 0.05, -0.97])];

describe('the far map’s frame', () => {
  it('is an orthonormal frame with the light’s direction as its third axis, at any sun, straight overhead among them', () => {
    for (const dir of SUNS) {
      const { right, up } = axesOf(dir);
      for (const [a, b] of [
        [right, up],
        [right, dir],
        [up, dir],
      ])
        expect(dot(a, b)).toBeCloseTo(0, 9);
      expect(dot(right, right)).toBeCloseTo(1, 9);
      expect(dot(up, up)).toBeCloseTo(1, 9);
    }
  });
});

describe('fitFar', () => {
  it('covers every corner of the box (and so all of it, the box being convex: proofs/Proofs/FarShadow.lean)', () => {
    for (const dir of SUNS) {
      const f = fitFar(FAR_BOX, dir);
      for (const c of cornersOf(FAR_BOX)) {
        const d = c.map((v, i) => v - f.centre[i]);
        expect(Math.abs(dot(d, f.right))).toBeLessThanOrEqual(f.half[0] + 1e-6);
        expect(Math.abs(dot(d, f.up))).toBeLessThanOrEqual(f.half[1] + 1e-6);
        // (and its depth, seen from the camera that far up the light)
        const depth = dot(f.position.map((v, i) => v - c[i]), dir);
        expect(depth).toBeGreaterThanOrEqual(f.near - 1e-6);
        expect(depth).toBeLessThanOrEqual(f.far + 1e-6);
      }
    }
  });

  it('is tight: some corner touches each side, so no texel is spent outside the box', () => {
    for (const dir of SUNS) {
      const f = fitFar(FAR_BOX, dir);
      const across = cornersOf(FAR_BOX).map((c) => c.map((v, i) => v - f.centre[i]));
      expect(Math.max(...across.map((d) => Math.abs(dot(d, f.right))))).toBeCloseTo(f.half[0], 6);
      expect(Math.max(...across.map((d) => Math.abs(dot(d, f.up))))).toBeCloseTo(f.half[1], 6);
    }
  });

  it('keeps a texel under a metre over the castle’s box on high from any sun, and finer on ultra', () => {
    for (const dir of SUNS) {
      const f = fitFar(FAR_BOX, dir);
      expect((2 * Math.max(...f.half)) / FAR_MAP.high).toBeLessThan(1);
      expect((2 * Math.max(...f.half)) / FAR_MAP.ultra).toBeLessThan(0.5);
    }
  });
});

describe('farMapFor', () => {
  it('draws the far map on high and ultra alone, Mid and Low as they were', () => {
    expect(farMapFor('high')).toBe(FAR_MAP.high);
    expect(farMapFor('ultra')).toBe(FAR_MAP.ultra);
    expect(farMapFor('mid')).toBe(0);
    expect(farMapFor('low')).toBe(0);
    expect(farMapFor('nonsense')).toBe(0);
  });
});

describe('farDue', () => {
  const dir = unit([0.3, 0.8, -0.5]);
  it('is owed the first time, and again once the sun has turned a step and a wait has passed', () => {
    expect(farDue(null, dir, 0)).toBe(true);
    const last = { dir, at: 1000 };
    expect(farDue(last, dir, 1100)).toBe(false);
    const turned = unit([0.3 + 0.01, 0.8, -0.5]);
    expect(farDue(last, turned, 1100)).toBe(false); // (not yet: the wait)
    expect(farDue(last, turned, 1700)).toBe(true);
  });
  it('is owed at once for a jump (a time asked for), and now and then whatever, for what streamed in meanwhile', () => {
    const last = { dir, at: 1000 };
    expect(farDue(last, unit([-0.9, 0.25, 0.2]), 1010)).toBe(true);
    expect(farDue(last, dir, 1000 + 4000)).toBe(true);
    expect(farDue(last, dir, 1000 + 3999)).toBe(false);
  });
});
