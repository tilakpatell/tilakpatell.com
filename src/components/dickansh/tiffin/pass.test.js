import { describe, expect, it } from 'vitest';
import { LOYAL, LOYAL_CAP, SPECIAL_SHARE, STREAK_AT, STREAK_CAP, STREAK_STEP, bonus, streakAfter, streakShare } from './pass';

const r = (stars, tip = 40, points = 50, walked = false) => ({ stars, tip, points, walked });

describe('the streak at the pass', () => {
  it('grows with each guest served at four stars or more, and breaks on less or a walk-out', () => {
    expect(STREAK_AT).toBe(4);
    let n = 0;
    for (const s of [4, 4.5, 5]) n = streakAfter(n, r(s));
    expect(n).toBe(3);
    expect(streakAfter(n, r(3.5))).toBe(0);
    expect(streakAfter(n, r(0, 0, 0, true))).toBe(0);
    expect(streakAfter(n, null)).toBe(0);
  });

  it('adds a tenth of the tip for each in a row after the first, half at most', () => {
    expect(streakShare(0)).toBe(0);
    expect(streakShare(1)).toBe(0);
    expect(streakShare(2)).toBeCloseTo(STREAK_STEP);
    expect(streakShare(6)).toBeCloseTo(STREAK_STEP * STREAK_CAP);
    expect(streakShare(60)).toBeCloseTo(0.5);
    for (let k = 0; k < 20; k++) expect(streakShare(k + 1)).toBeGreaterThanOrEqual(streakShare(k));
  });
});

describe('what a guest adds on top', () => {
  it('pays the streak’s share of the tip, in fives', () => {
    expect(bonus({ r: r(5, 40), streak: 3 }).tip).toBe(10); // 40 × 0.2 = 8 → 10
    expect(bonus({ r: r(5, 40), streak: 1 }).tip).toBe(0);
    expect(bonus({ r: r(5, 40), streak: 3 }).marks).toEqual(['streak']);
  });

  it('pays a regular’s loyalty for their usual got right, more each visit, up to a cap', () => {
    expect(bonus({ r: r(4, 0), usual: true, visits: 1 }).tip).toBe(LOYAL);
    expect(bonus({ r: r(4, 0), usual: true, visits: 3 }).tip).toBe(3 * LOYAL);
    expect(bonus({ r: r(4, 0), usual: true, visits: 40 }).tip).toBe(LOYAL_CAP * LOYAL);
    expect(bonus({ r: r(3.5, 0), usual: true, visits: 3 }).tip).toBe(0);
    expect(bonus({ r: r(4.5, 0), usual: true, visits: 2 }).marks).toEqual(['usual']);
  });

  it('adds a quarter of the points for the day’s special served at three stars or more', () => {
    expect(SPECIAL_SHARE).toBe(0.25);
    expect(bonus({ r: r(3, 0, 40), special: true }).points).toBe(10);
    expect(bonus({ r: r(2.5, 0, 40), special: true }).points).toBe(0);
    expect(bonus({ r: r(5, 0, 40), special: true }).marks).toEqual(['special']);
  });

  it('pays nothing for a walk-out, and never takes away', () => {
    expect(bonus({ r: r(0, 0, 0, true), streak: 5, usual: true, visits: 4, special: true })).toEqual({ tip: 0, points: 0, marks: [] });
    for (const stars of [0.5, 1, 2, 3, 4, 5])
      for (const streak of [0, 1, 3, 9]) {
        const b = bonus({ r: r(stars, 25, 33), streak, usual: true, visits: 2, special: true });
        expect(b.tip).toBeGreaterThanOrEqual(0);
        expect(b.points).toBeGreaterThanOrEqual(0);
        expect(b.tip % 5).toBe(0);
        // (bounded: half the tip again and the loyalty's cap, give or take a rounding to five)
        expect(b.tip).toBeLessThanOrEqual(25 * STREAK_STEP * STREAK_CAP + 2.5 + LOYAL * LOYAL_CAP);
      }
  });

  it('copes with nothing', () => {
    expect(bonus()).toEqual({ tip: 0, points: 0, marks: [] });
  });
});
