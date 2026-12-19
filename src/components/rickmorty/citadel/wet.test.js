import { describe, expect, it } from 'vitest';
import { MORTYTOWN, ROAD } from './mortytown';
import { POOL_FALL, PUDDLES, neonLevel, puddlePath } from './wet';

describe('Mortytown’s wet street', () => {
  it('keeps every puddle on the road, clear of the district’s ends', () => {
    expect(PUDDLES.length).toBeGreaterThan(20);
    for (const [x, z, rx, rz] of PUDDLES) {
      expect(x - rx).toBeGreaterThan(MORTYTOWN.x0);
      expect(x + rx).toBeLessThan(MORTYTOWN.x1);
      expect(z - rz).toBeGreaterThan(ROAD.z0);
      expect(z + rz).toBeLessThan(ROAD.z1);
      expect(rx).toBeGreaterThan(rz * 0.6);
    }
    expect(PUDDLES.some((p) => p[5])).toBe(true);
    expect(PUDDLES.some((p) => !p[5])).toBe(true);
  });

  it('draws a puddle as a closed ellipse that starts where it was moved to', () => {
    const calls = [];
    const g = { moveTo: (...a) => calls.push(['moveTo', ...a]), ellipse: (...a) => calls.push(['ellipse', ...a]) };
    puddlePath(g, [MORTYTOWN.x0 + 10, MORTYTOWN.z0 + 5, 2, 1, 0], 4, 1.5);
    expect(calls).toEqual([
      ['moveTo', 40 + 12, 20],
      ['ellipse', 40, 20, 12, 6, 0, 0, Math.PI * 2],
    ]);
  });

  it('fades a pool of light to nothing by its edge, falling all the way', () => {
    expect(POOL_FALL[0]).toEqual([0, 1]);
    expect(POOL_FALL.at(-1)).toEqual([1, 0]);
    for (let i = 1; i < POOL_FALL.length; i++) expect(POOL_FALL[i][1]).toBeLessThan(POOL_FALL[i - 1][1]);
  });
});

describe('a neon tube’s flicker', () => {
  const levels = (rate, loose) => Array.from({ length: 6000 }, (_, i) => neonLevel(i / 60, rate, loose));
  const dim = (list) => list.filter((v) => v < 0.7).length / list.length;

  it('hums near full, and never goes dark or over', () => {
    for (const v of levels(1.7, 0)) {
      expect(v).toBeGreaterThan(0.2);
      expect(v).toBeLessThanOrEqual(1);
    }
    expect(dim(levels(1.7, 0))).toBeLessThan(0.05);
  });

  it('drops out oftener the looser the tube', () => {
    const tight = dim(levels(1.3, 0));
    const loose = dim(levels(1.3, 0.6));
    expect(loose).toBeGreaterThan(tight * 3);
    expect(loose).toBeLessThan(0.5);
  });
});
