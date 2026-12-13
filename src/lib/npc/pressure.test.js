import { describe, expect, it } from 'vitest';
import { FACTORS, LEVELS, PRESSURE, createPressure, waitFor } from './pressure';

describe('the hit budget', () => {
  it('halves the wait for flying straight and for being close, doubles it for jinking and boosting', () => {
    expect(waitFor(1, {})).toBe(1);
    expect(waitFor(1, { straightFor: PRESSURE.straight.after })).toBe(0.5);
    expect(waitFor(1, { straightFor: 1 })).toBe(1);
    expect(waitFor(1, { jinking: true })).toBe(2);
    expect(waitFor(1, { jinking: true, boosting: true })).toBe(4);
    expect(waitFor(1, { distance: 5 })).toBe(0.5);
    // jinking is not flying straight, however long the stick was held
    expect(waitFor(1, { straightFor: 9, jinking: true })).toBe(2);
  });

  it('is never negative and stays between the least and the most the factors make', () => {
    const cases = [];
    for (const straightFor of [0, 1, 2, NaN, -3]) for (const jinking of [false, true]) for (const boosting of [false, true]) for (const distance of [1, 50, undefined, -1]) cases.push({ straightFor, jinking, boosting, distance });
    for (const base of [0, 0.7, 1.2, -1, NaN, Infinity]) for (const you of cases) {
      const w = waitFor(base, you);
      expect(w).toBeGreaterThanOrEqual(0);
      const b = Number.isFinite(base) && base >= 0 ? base : 0;
      expect(w).toBeGreaterThanOrEqual(b * FACTORS.least);
      expect(w).toBeLessThanOrEqual(b * FACTORS.most);
    }
  });

  it('lets only a token holder hit, and always has one shooter live', () => {
    const p = createPressure({ tokens: 0, settle: 0, base: 1 });
    expect(p.want('a', 0)).toBe(true);
    expect(p.want('b', 0)).toBe(false);
    expect(p.shot('b', 0)).toBe('miss');
    expect(p.shot('a', 0)).toBe('hit');
    // the token went on to b
    expect(p.holds('b')).toBe(true);
    p.drop('b');
    expect(p.holds('a')).toBe(true);
  });

  it('misses the first burst at a fresh target until aim settles', () => {
    const p = createPressure({ level: 'normal' });
    p.want('a', 10);
    expect(p.shot('a', 10.5)).toBe('miss');
    expect(p.shot('a', 10 + LEVELS.normal.settle)).toBe('hit');
    p.fresh(20);
    expect(p.shot('a', 20.1)).toBe('miss');
  });

  it('spaces hits by the wait, longer for a pilot who jinks', () => {
    const hits = (you) => {
      const p = createPressure({ tokens: 3, settle: 0, base: 1 });
      let n = 0;
      for (let t = 0; t < 60; t += 0.05) for (const id of ['a', 'b', 'c']) { p.want(id, t); if (p.shot(id, t, you) === 'hit') n++; }
      return n;
    };
    const straight = hits({ straightFor: 5 });
    const jinking = hits({ jinking: true });
    expect(straight).toBeGreaterThan(jinking * 3);
    expect(hits({})).toBeLessThanOrEqual(61);
  });

  it('lets a better shot wait less (lane B: a shooter’s own factor, `k`), never a negative wait', () => {
    const hits = (k) => {
      const p = createPressure({ tokens: 1, settle: 0, base: 1 });
      let n = 0;
      for (let t = 0; t < 20; t += 0.05) if (p.want('a', t) && p.shot('a', t, {}, k) === 'hit') n += 1;
      return n;
    };
    expect(hits(0.5)).toBeGreaterThan(hits(1) * 1.7);
    expect(hits(1.4)).toBeLessThan(hits(1));
    expect(hits(-3)).toBe(hits(1)); // (a factor that isn't one is taken as 1)
  });

  it('makes the levels differ by more than the wait', () => {
    expect([LEVELS.easy.tokens, LEVELS.normal.tokens, LEVELS.hard.tokens]).toEqual([2, 3, 4]);
    expect([LEVELS.easy.settle, LEVELS.normal.settle, LEVELS.hard.settle]).toEqual([2.5, 1.5, 0.8]);
    const p = createPressure({ level: 'nonsense' });
    for (const id of 'abcd') p.want(id, 0);
    expect(p.holders()).toHaveLength(LEVELS.normal.tokens);
  });
});
