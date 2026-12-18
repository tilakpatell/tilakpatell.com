import { describe, expect, it } from 'vitest';
import { BAKED, PLUME_LEVELS, bakeOf, detailAt, levelPair, mediumMix, scrollsAt, share } from './plumeField';
import { LEVELS } from './engineKinds';

describe('the baked plume field', () => {
  it('bakes the three thrusts engineKinds.js names, idle first', () => {
    expect(PLUME_LEVELS).toEqual([LEVELS.idle, LEVELS.cruise, LEVELS.boost]);
  });

  it('falls between the two baked thrusts round a thrust, and fades out under idle', () => {
    expect(levelPair(1)).toEqual({ lo: 2, hi: 2, k: 0, fade: 1 });
    expect(levelPair(LEVELS.cruise)).toMatchObject({ lo: 1, hi: 2, k: 0, fade: 1 });
    const mid = levelPair((LEVELS.idle + LEVELS.cruise) / 2);
    expect(mid.lo).toBe(0);
    expect(mid.hi).toBe(1);
    expect(mid.k).toBeCloseTo(0.5, 6);
    // (under idle the idle's plume, dimmer to nothing as the engine dies)
    expect(levelPair(LEVELS.idle / 2)).toMatchObject({ lo: 0, hi: 0, k: 0 });
    expect(levelPair(LEVELS.idle / 2).fade).toBeCloseTo(0.5, 6);
    expect(levelPair(0).fade).toBe(0);
    expect(levelPair(Number.NaN).fade).toBe(0);
    expect(levelPair(3)).toEqual({ lo: 2, hi: 2, k: 0, fade: 1 });
  });

  it('decodes a stored byte to its share: the square of what was kept', () => {
    expect(share(0)).toBe(0);
    expect(share(255)).toBe(1);
    expect(share(128)).toBeCloseTo((128 / 255) ** 2, 9);
  });

  it('mixes vacuum into air by the pressure’s square root, as the plume’s edge goes', () => {
    expect(mediumMix(0)).toBe(0);
    expect(mediumMix(1)).toBe(1);
    expect(mediumMix(0.25)).toBeCloseTo(0.5, 9);
    expect(mediumMix(-1)).toBe(0);
  });

  it('scrolls the detail down the plume with no seam: the scroll is continuous through its wrap', () => {
    const win = 4.2;
    const speed = 9;
    // the scrolled coordinate of a fixed point, a little before and after a wrap of the first scroll
    const period = win / speed;
    const before = scrollsAt(period - 1e-4, speed, win);
    const after = scrollsAt(period + 1e-4, speed, win);
    for (let i = 0; i < 2; i++) {
      const d = Math.abs(after[i] - before[i]);
      expect(Math.min(d, 1 - d)).toBeLessThan(1e-3);
    }
    // two scrolls at different speeds, so the turbulence changes as it goes and is never one pattern sliding
    expect(scrollsAt(1, speed, win)[0]).not.toBeCloseTo(scrollsAt(1, speed, win)[1], 2);
    for (const u of scrollsAt(123.4, speed, win)) {
      expect(u).toBeGreaterThanOrEqual(0);
      expect(u).toBeLessThan(1);
    }
  });

  it('finds the same detail a window further down: the bake is periodic down s', () => {
    const meta = { from: 1, window: 4.2, rMax: 1.6 };
    const a = detailAt({ s: 2.3, r: 0.4, theta: 1.1, halfWidth: 0.9, scroll: 0.25 }, meta);
    const b = detailAt({ s: 2.3 + 4.2, r: 0.4, theta: 1.1, halfWidth: 0.9, scroll: 0.25 }, meta);
    expect(a.w).toBeCloseTo(b.w, 9);
    expect(a.u).toBeCloseTo(b.u, 9);
    expect(a.v).toBeCloseTo(b.v, 9);
    // round the axis a whole turn on is the same place
    const c = detailAt({ s: 2.3, r: 0.4, theta: 1.1 + 2 * Math.PI, halfWidth: 0.9, scroll: 0.25 }, meta);
    expect(c.u).toBeCloseTo(a.u, 9);
    // out from the axis in the plume's half-widths, so the turbulence widens as the plume does
    expect(detailAt({ s: 2.3, r: 0.8, theta: 1.1, halfWidth: 1.6, scroll: 0 }, meta).v).toBeCloseTo(0.8 / 1.6 / 1.6, 9);
  });

  it('names a bake for each kind and medium the bake script writes', () => {
    expect(bakeOf('ion', 'vacuum')).toEqual({ kind: 'ion', medium: 'vacuum', mean: '/plumes/ion-vacuum-mean.webp', detail: '/plumes/ion-vacuum-detail.webp', meta: '/plumes/ion-vacuum.json' });
    expect(bakeOf('nothing', 'vacuum')).toBeNull();
    for (const kind of Object.keys(BAKED)) for (const medium of BAKED[kind]) expect(bakeOf(kind, medium)).not.toBeNull();
  });
});
