import { describe, expect, it } from 'vitest';
import { PODS, podPlaces, podsFor } from './pods';

describe('the hold on the hull', () => {
  it('slings a pod for each quarter of the hold that’s full', () => {
    expect(podsFor(0)).toBe(0);
    expect(podsFor(0.01)).toBe(1);
    expect(podsFor(0.25)).toBe(1);
    expect(podsFor(0.26)).toBe(2);
    expect(podsFor(0.75)).toBe(3);
    expect(podsFor(1)).toBe(PODS);
    expect(podsFor(3)).toBe(PODS);
  });

  it('hangs them under the belly, behind the middle first, in pairs either side', () => {
    const box = { min: [-1, -0.3, -2], max: [1, 0.3, 2] };
    const at = podPlaces(box);
    expect(at).toHaveLength(PODS);
    for (const c of at) {
      expect(c.at[1]).toBeLessThan(0); // (under it)
      expect(c.at[1] - c.r).toBeGreaterThan(box.min[1] - 2 * c.r); // (slung close, not dangling)
      expect(Math.abs(c.at[0])).toBeLessThan(box.max[0]);
    }
    expect(at[0].at[2]).toBeGreaterThan(at[2].at[2]); // (the first behind: −z is the nose)
    expect(at[0].at[0]).toBe(-at[1].at[0]);
  });

  it('keeps a pod smaller than the hull is wide or tall', () => {
    const [c] = podPlaces({ min: [-0.2, -0.05, -1], max: [0.2, 0.05, 1] });
    expect(c.r * 2).toBeLessThan(0.4);
    expect(c.r).toBeLessThanOrEqual(0.1 * 0.22 + 1e-9);
  });
});
