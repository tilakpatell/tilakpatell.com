import { describe, expect, it } from 'vitest';
import { DELAY, LOW, REACH, SWINGS, potAt, rankOf, start, swing } from './utti';

// the first moment from `from` that a swing would land as the test asks
const when = (level, ok, from = 0) => {
  for (let t = from; t < from + 60; t += 0.01) if (ok(potAt(level, t + DELAY))) return t;
  throw new Error('never');
};

describe('utti kottu', () => {
  it('keeps the pot on its rope, and swings it faster each pot broken', () => {
    for (let t = 0; t < 20; t += 0.37) {
      const p = potAt(2, t);
      expect(Math.abs(p.x)).toBeLessThanOrEqual(1);
      expect(p.h).toBeGreaterThanOrEqual(0);
      expect(p.h).toBeLessThanOrEqual(1);
    }
    const crossings = (level) => {
      let n = 0;
      for (let t = 0.01; t < 30; t += 0.01) if (Math.sign(potAt(level, t).x) !== Math.sign(potAt(level, t - 0.01).x)) n += 1;
      return n;
    };
    expect(crossings(3)).toBeGreaterThan(crossings(0));
  });

  it('breaks the pot when the stick lands with it overhead and low', () => {
    const t = when(0, (p) => Math.abs(p.x) < REACH / 2 && p.h > LOW + 0.1);
    const s = swing(start(), t);
    expect(s).toMatchObject({ last: 'hit', broken: 1, level: 1, left: SWINGS - 1 });
  });

  it('misses a pot that’s off to the side, or hauled up out of reach', () => {
    expect(swing(start(), when(0, (p) => Math.abs(p.x) > 0.6)).last).toBe('miss');
    const high = swing(start(), when(0, (p) => Math.abs(p.x) < REACH / 2 && p.h < LOW - 0.1));
    expect(high).toMatchObject({ last: 'high', broken: 0, level: 0 });
  });

  it('is over when the swings are spent', () => {
    let s = start();
    for (let i = 0; i < SWINGS; i++) s = swing(s, when(s.level, (p) => Math.abs(p.x) > 0.6));
    expect(s.over).toBe(true);
    expect(swing(s, 1)).toBe(s);
    expect(rankOf(s.broken).id).toBe('watcher');
    expect(rankOf(7).id).toBe('govinda');
  });
});
