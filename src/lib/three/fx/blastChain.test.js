import { describe, expect, it } from 'vitest';
import { GAP, chainOf } from './blastChain';

const line = [[0, 0, 0], [0, 0, 10], [0, 0, 20], [0, 0, 30], [0, 0, 40]];

describe('chainOf', () => {
  it('a blast a point, the first at once, then rising about a gap apart', () => {
    const c = chainOf(line, { gap: 0.3, seed: 4 });
    expect(c).toHaveLength(5);
    expect(c[0].t).toBe(0);
    for (let i = 1; i < c.length; i++) {
      const d = c[i].t - c[i - 1].t;
      expect(d).toBeGreaterThanOrEqual(0.3 * (1 - GAP.jitter) - 1e-12);
      expect(d).toBeLessThanOrEqual(0.3 * (1 + GAP.jitter) + 1e-12);
    }
  });

  it('sizes about the size asked', () => {
    for (const b of chainOf(line, { size: 50, seed: 9 })) {
      expect(b.size).toBeGreaterThanOrEqual(50 * (1 - GAP.spread) - 1e-9);
      expect(b.size).toBeLessThanOrEqual(50 * (1 + GAP.spread) + 1e-9);
    }
  });

  it('is the same for the same seed, and differs for another', () => {
    expect(chainOf(line, { seed: 7 })).toEqual(chainOf(line, { seed: 7 }));
    expect(chainOf(line, { seed: 7 })).not.toEqual(chainOf(line, { seed: 8 }));
  });

  it('walks out from where it started, nearest first', () => {
    const c = chainOf(line, { from: [0, 0, 41] });
    expect(c.map((b) => b.at[2])).toEqual([40, 30, 20, 10, 0]);
    expect(chainOf(line).map((b) => b.at[2])).toEqual([0, 10, 20, 30, 40]);
  });

  it('copies its points, and leaves out ones that are not points', () => {
    const pts = [[1, 2, 3], null, [NaN, 0, 0], [4, 5]];
    const c = chainOf(pts);
    expect(c).toHaveLength(1);
    c[0].at[0] = 99;
    expect(pts[0][0]).toBe(1);
    expect(chainOf(undefined)).toEqual([]);
  });
});
