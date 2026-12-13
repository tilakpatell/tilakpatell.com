import { describe, expect, it } from 'vitest';
import { PRESSURE, createPressure, waitOf } from './pressure';

const DT = 1 / 60;
// a way of flying: the velocity at time t
const straight = () => [0, 0, -10];
const jinking = (t) => [Math.sin(t * 6) * 10, 0, -10];
const fly = (p, seconds, vel = straight, fast = false) => {
  for (let t = 0; t < seconds; t += DT) p.observe(DT, vel(p.now), fast);
};

describe('the wait before a hit may land (waitOf)', () => {
  it('is the base, halved for flying straight a while, doubled for jinking or boosting, halved close in', () => {
    const o = { ...PRESSURE, base: 1 };
    expect(waitOf({}, o)).toBe(1);
    expect(waitOf({ straight: true }, o)).toBe(o.straight);
    expect(waitOf({ weaving: true }, o)).toBe(o.weave);
    expect(waitOf({ close: true }, o)).toBe(o.close);
    expect(waitOf({ straight: true, close: true }, o)).toBeCloseTo(o.straight * o.close, 12);
    expect(PRESSURE.straight).toBeLessThan(1);
    expect(PRESSURE.weave).toBeGreaterThan(1);
  });

  it('stays inside its bounds however it is asked, and the base is the one number difficulty turns', () => {
    for (const base of [0, 0.01, 0.4, 1, 3, 50, Infinity, NaN, -2]) {
      for (const f of [{}, { straight: true, close: true }, { weaving: true }, { weaving: true, straight: true }]) {
        const w = waitOf(f, { ...PRESSURE, base });
        expect(w, `${base} ${JSON.stringify(f)}`).toBeGreaterThanOrEqual(PRESSURE.min);
        expect(w).toBeLessThanOrEqual(PRESSURE.max);
      }
    }
    expect(waitOf({}, { ...PRESSURE, base: 2 })).toBeGreaterThan(waitOf({}, { ...PRESSURE, base: 1 }));
  });
});

describe('the hit budget (createPressure)', () => {
  it('lets nothing land on a fresh target until its aim settles', () => {
    const p = createPressure({ settle: 2 });
    fly(p, 1.9);
    expect(p.may('a', 20)).toBe(false);
    fly(p, 0.2);
    expect(p.may('a', 20)).toBe(true);
    // (and a pack that finds you afresh settles again)
    p.fresh();
    expect(p.may('a', 20)).toBe(false);
  });

  it('spaces the hits that may land by the wait, whoever fires', () => {
    const p = createPressure({ settle: 0, base: 1 });
    fly(p, 0.1);
    expect(p.may('a', 20)).toBe(true);
    expect(p.may('a', 20)).toBe(false);
    expect(p.may('b', 20)).toBe(false); // (the budget is the target's, not each shooter's)
    fly(p, 1.05);
    expect(p.may('b', 20)).toBe(true);
  });

  it('punishes flying straight and rewards jinking and boosting', () => {
    const landed = (vel, fast) => {
      const p = createPressure({ settle: 0, base: 1 });
      let n = 0;
      for (let t = 0; t < 30; t += DT) {
        p.observe(DT, vel(t), fast);
        if (p.may('a', 20)) n += 1;
      }
      return n;
    };
    const still = landed(straight, false);
    const weave = landed(jinking, false);
    const boost = landed(straight, true);
    expect(still).toBeGreaterThan(landed((t) => [Math.sin(t * 0.4) * 10, 0, -Math.cos(t * 0.4) * 10], false) * 1.5); // (a steady turn: neither straight nor a jink)
    expect(weave).toBeLessThan(still / 3);
    expect(boost).toBeLessThan(still / 3);
    expect(createPressure().state).toEqual({ straight: false, weaving: false, since: 0 });
  });

  it('lets only so many shooters land hits at once, and always one of them: a token held idle is taken', () => {
    const p = createPressure({ settle: 0, base: 0.2, tokens: 2, hold: 1 });
    fly(p, 0.5);
    expect(p.may('a', 20)).toBe(true);
    fly(p, 0.3);
    expect(p.may('b', 20)).toBe(true);
    fly(p, 0.3);
    expect(p.may('c', 20)).toBe(false); // (a and b hold the two)
    expect(p.holders()).toEqual(['a', 'b']);
    // b fires on; a has gone quiet past `hold`: c takes a's
    for (let t = 0; t < 1.2; t += DT) {
      p.observe(DT, straight(), false);
      p.may('b', 20);
    }
    expect(p.may('c', 20) || (fly(p, 0.3), p.may('c', 20))).toBe(true);
    expect(p.holders().sort()).toEqual(['b', 'c']);
    p.drop('b');
    expect(p.holders()).toEqual(['c']);
  });

  it('lets a better shot wait less (k), within the same bounds', () => {
    const count = (k) => {
      const p = createPressure({ settle: 0, base: 1 });
      let n = 0;
      for (let t = 0; t < 20; t += DT) {
        p.observe(DT, [Math.sin(t * 0.4) * 10, 0, -Math.cos(t * 0.4) * 10], false);
        if (p.may('a', 20, k)) n += 1;
      }
      return n;
    };
    expect(count(0.5)).toBeGreaterThan(count(1) * 1.7);
    expect(count(1.4)).toBeLessThan(count(1));
    expect(count(1e-9)).toBeLessThanOrEqual(Math.ceil(20 / PRESSURE.min) + 1);
  });

  it('takes new numbers from difficulty, and only numbers it knows', () => {
    const p = createPressure({ settle: 0, base: 1 });
    p.tune({ base: 4, tokens: 1, nonsense: 3, settle: NaN });
    fly(p, 0.1);
    expect(p.may('a', 20)).toBe(true);
    expect(p.may('b', 20)).toBe(false); // (one token)
    fly(p, 3);
    expect(p.may('a', 20)).toBe(false); // (the wait is 4 now)
    fly(p, 1.1);
    expect(p.may('a', 20)).toBe(true);
  });

  it('survives junk: a still or reversed clock, a zero velocity, a NaN distance', () => {
    const p = createPressure({ settle: 0 });
    for (const dt of [0, -1, NaN, Infinity]) p.observe(dt, [0, 0, 0], false);
    expect(Number.isFinite(p.now)).toBe(true);
    fly(p, 1);
    expect(typeof p.may('a', NaN)).toBe('boolean');
  });
});

