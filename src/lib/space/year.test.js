import { describe, expect, it } from 'vitest';
import { WORLD_CYCLE, YEAR_CYCLE, revsAt, worldRevs, worldTurn, worldYear, yearAt } from './year';

describe('a year by distance', () => {
  it('is shorter nearer in, by the distance to the one and a half', () => {
    expect(yearAt(1000)).toBe(YEAR_CYCLE / 4);
    expect(yearAt(4000) / yearAt(1000)).toBeCloseTo(8, 9);
    for (let out = 100; out < 30000; out *= 1.4) expect(yearAt(out * 1.4)).toBeGreaterThan(yearAt(out));
  });

  it('goes round a whole number of times in sixty-four cycles, once at the least, as the worlds do', () => {
    for (let out = 60; out < 60000; out *= 1.3) {
      expect(Number.isInteger(revsAt(out) * 64)).toBe(true);
      expect(revsAt(out) * 64).toBe(worldRevs(out));
      expect(revsAt(out) * 64).toBeGreaterThanOrEqual(1);
    }
    expect(revsAt(140)).toBeGreaterThan(revsAt(600));
    expect(revsAt(60000)).toBe(1 / 64);
  });

  it('gives the hand-made worlds a longer cycle, so a year of days is still whole turns by the law', () => {
    expect(WORLD_CYCLE).toBe(2 ** 22);
    for (let out = 60; out < 60000; out *= 1.3) {
      expect(Number.isInteger(worldRevs(out))).toBe(true);
      expect(worldRevs(out)).toBeGreaterThanOrEqual(1);
      // within a part in twenty of the law itself, out to where a fandom's world goes round
      if (out < 9000) expect(worldYear(out) / yearAt(out)).toBeCloseTo(1, 1);
    }
    // a fandom's year is one to four days and a half, nearer in the shorter
    expect(worldYear(4100)).toBeGreaterThan(86400);
    expect(worldYear(8200)).toBeLessThan(4.6 * 86400);
    expect(worldYear(8200)).toBeGreaterThan(worldYear(4100) * 2);
  });

  it('turns by the clock alone: nothing at a cycle’s start, the same a cycle on, a whole turn a year', () => {
    expect(worldTurn(5700, 0)).toBe(0);
    const t = 1_800_000_123;
    expect(worldTurn(5700, t + WORLD_CYCLE)).toBeCloseTo(worldTurn(5700, t), 9);
    const a = worldTurn(5700, t + worldYear(5700) / 4) - worldTurn(5700, t);
    expect(((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)).toBeCloseTo(Math.PI / 2, 6);
  });
});
