import { describe, expect, it } from 'vitest';
import { add, clamp, clamp01, cross, crossOut, dist, dot, len, lerp, lerp3, normInPlace, scale, smoothstep, sub, unit, wrapAngle } from './vec3';

describe('vec3 scalar and 3-tuple helpers', () => {
  it('clamps, lerps, smoothsteps, and wraps angles', () => {
    expect(clamp(-2, 0, 5)).toBe(0);
    expect(clamp(8, 0, 5)).toBe(5);
    expect(clamp(3, 0, 5)).toBe(3);
    expect(clamp01(-0.1)).toBe(0);
    expect(clamp01(1.5)).toBe(1);
    expect(lerp(10, 20, 0.25)).toBe(12.5);
    expect(smoothstep(0, 1, 0.5)).toBe(0.5);
    expect(smoothstep(1.2, -0.6, 1.2)).toBe(0);
    expect(smoothstep(1.2, -0.6, -0.6)).toBe(1);
    expect(wrapAngle(Math.PI * 3)).toBeCloseTo(Math.PI, 9);
    expect(wrapAngle(-Math.PI * 1.5)).toBeCloseTo(Math.PI / 2, 9);
  });

  it('computes 3-tuple vector operations and in-place variants', () => {
    expect(sub([4, 5, 6], [1, 2, 3])).toEqual([3, 3, 3]);
    expect(add([1, 2, 3], [2, 3, 4])).toEqual([3, 5, 7]);
    expect(add([1, 2, 3], [2, 3, 4], 0.5)).toEqual([2, 3.5, 5]);
    expect(scale([1, -2, 3], 2)).toEqual([2, -4, 6]);
    expect(dot([1, 2, 3], [4, -5, 6])).toBe(12);
    expect(cross([1, 0, 0], [0, 1, 0])).toEqual([0, 0, 1]);
    expect(len([3, 4, 0])).toBe(5);
    expect(dist([1, 2, 3], [4, 6, 3])).toBe(5);
    expect(unit([0, 3, 4])).toEqual([0, 0.6, 0.8]);
    expect(unit([0, 0, 0])).toEqual([0, 0, 0]);
    expect(lerp3([0, 2, 4], [10, 6, 8], 0.5)).toEqual([5, 4, 6]);

    const out = [0, 0, 0];
    expect(crossOut([0, 1, 0], [0, 0, 1], out)).toBe(out);
    expect(out).toEqual([1, 0, 0]);
    const v = [0, 3, 4];
    expect(normInPlace(v)).toBe(5);
    expect(v).toEqual([0, 0.6, 0.8]);
  });
});
