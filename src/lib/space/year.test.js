import { describe, expect, it } from 'vitest';
import { YEAR_CYCLE, revsAt, yearAt } from './year';

describe('a year by distance', () => {
  it('is shorter nearer in, by the distance to the one and a half', () => {
    expect(yearAt(1000)).toBe(YEAR_CYCLE / 4);
    expect(yearAt(4000) / yearAt(1000)).toBeCloseTo(8, 9);
    for (let out = 100; out < 30000; out *= 1.4) expect(yearAt(out * 1.4)).toBeGreaterThan(yearAt(out));
  });

  it('goes round a whole number of times a cycle, once at the least', () => {
    for (let out = 60; out < 60000; out *= 1.3) {
      expect(Number.isInteger(revsAt(out))).toBe(true);
      expect(revsAt(out)).toBeGreaterThanOrEqual(1);
    }
    expect(revsAt(140)).toBeGreaterThan(revsAt(600));
    expect(revsAt(50000)).toBe(1);
  });
});
