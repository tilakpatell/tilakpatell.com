import { describe, expect, it } from 'vitest';
import { SWIRL_LEVELS, cellOf, flipbookAt, swirlOf } from './portalSwirl';

describe('flipbookAt', () => {
  it('plays the loop at its rate, blending each frame into the next', () => {
    expect(flipbookAt(0, { frames: 64, rate: 16 })).toEqual({ a: 0, b: 1, k: 0 });
    const f = flipbookAt(0.5 / 16, { frames: 64, rate: 16 });
    expect(f.a).toBe(0);
    expect(f.b).toBe(1);
    expect(f.k).toBeCloseTo(0.5);
  });

  it('wraps with no seam: the last frame blends into the first', () => {
    const f = flipbookAt(63.25 / 16, { frames: 64, rate: 16 });
    expect(f.a).toBe(63);
    expect(f.b).toBe(0);
    expect(f.k).toBeCloseTo(0.25);
    expect(flipbookAt(64 / 16, { frames: 64, rate: 16 })).toEqual({ a: 0, b: 1, k: 0 });
  });

  it('holds before the start rather than reading a negative frame', () => {
    const f = flipbookAt(-1, { frames: 64, rate: 16 });
    expect(f.a).toBeGreaterThanOrEqual(0);
    expect(f.a).toBeLessThan(64);
    expect(f.k).toBeGreaterThanOrEqual(0);
    expect(f.k).toBeLessThan(1);
  });
});

describe('cellOf', () => {
  it('reads the atlas left to right, top row first, in a texture flipped as three loads it', () => {
    // 8 x 8: frame 0 is the top left, whose UV origin is (0, 7/8)
    expect(cellOf(0, 8, 8)).toEqual([0, 7 / 8]);
    expect(cellOf(1, 8, 8)).toEqual([1 / 8, 7 / 8]);
    expect(cellOf(8, 8, 8)).toEqual([0, 6 / 8]);
    expect(cellOf(63, 8, 8)).toEqual([7 / 8, 0]);
  });

  it('works for an atlas wider than tall', () => {
    expect(cellOf(5, 4, 2)).toEqual([1 / 4, 0]);
  });
});

describe('swirlOf', () => {
  it('gives every level the same swirl, lighter on the lower ones (never none)', () => {
    for (const level of ['low', 'mid', 'high', 'ultra']) {
      const s = swirlOf(level);
      expect(s.size).toBeGreaterThanOrEqual(256);
      expect(s.swirl).toMatch(new RegExp(`swirl-${s.size}\\.webp$`));
      expect(s.flow).toMatch(new RegExp(`flow-${s.size}\\.webp$`));
      expect(s.meta).toMatch(/swirl\.json$/);
    }
    expect(swirlOf('ultra').size).toBeGreaterThanOrEqual(swirlOf('low').size);
  });

  it('falls back to mid for a level it does not know', () => {
    expect(swirlOf('nonsense')).toEqual(swirlOf('mid'));
  });

  it('keeps one size table', () => {
    expect(Object.keys(SWIRL_LEVELS).sort()).toEqual(['high', 'low', 'mid', 'ultra']);
  });
});
