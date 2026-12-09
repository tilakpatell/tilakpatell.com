import { describe, expect, it } from 'vitest';
import { HYPER, fadeIn, fadeOut, hyperIn, hyperOut } from './arrive';
import { ARRIVE, arrived } from './leviathans';

const steps = (time, n = 40) => Array.from({ length: n + 1 }, (_, i) => (i / n) * time);

describe('what comes and goes, eased', () => {
  it('drops a ship out of hyperspace long, behind its place and flashing, and settles it as it is', () => {
    const first = hyperIn(0);
    expect(first.k).toBe(0);
    expect(first.width).toBeCloseTo(HYPER.thin, 10);
    expect(first.length).toBeCloseTo(HYPER.stretch, 10);
    expect(first.back).toBeCloseTo(HYPER.from, 10);
    expect(first.flash).toBeCloseTo(HYPER.flash, 10);
    for (const age of [HYPER.time, HYPER.time * 3, Infinity]) expect(hyperIn(age)).toEqual({ k: 1, width: 1, length: 1, back: 0, flash: 0 });
  });

  it('never steps: each of its numbers moves one way, and within its bounds', () => {
    let was = hyperIn(-1);
    for (const age of steps(HYPER.time)) {
      const now = hyperIn(age);
      expect(now.k).toBeGreaterThanOrEqual(was.k);
      expect(now.width).toBeGreaterThanOrEqual(was.width);
      expect(now.length).toBeLessThanOrEqual(was.length);
      expect(now.back).toBeLessThanOrEqual(was.back);
      expect(now.flash).toBeLessThanOrEqual(was.flash);
      expect(now.k).toBeGreaterThanOrEqual(0);
      expect(now.k).toBeLessThanOrEqual(1);
      expect(now.width).toBeGreaterThanOrEqual(HYPER.thin);
      expect(now.length).toBeGreaterThanOrEqual(1);
      expect(now.back).toBeGreaterThanOrEqual(0);
      // (a frame of 60 moves it under a tenth of the way: no jump)
      expect(Math.abs(hyperIn(age + 1 / 60).k - now.k)).toBeLessThan(0.1);
      was = now;
    }
  });

  it('is the purrgil’s own arrival, so a ship and a purrgil come in alike', () => {
    expect(HYPER.time).toBe(ARRIVE.time);
    expect(HYPER.stretch).toBe(ARRIVE.stretch);
    expect(HYPER.from).toBe(ARRIVE.from);
    expect(HYPER.flash).toBe(ARRIVE.flash);
    for (const age of steps(ARRIVE.time)) expect(hyperIn(age).k).toBeCloseTo(arrived(age), 12);
  });

  it('takes a leaving ship out ahead along its way, thinning, gone in a flash', () => {
    expect(hyperOut(0)).toEqual({ k: 1, width: 1, length: 1, ahead: 0, flash: 0, gone: false });
    const end = hyperOut(HYPER.out);
    expect(end.gone).toBe(true);
    expect(end.k).toBe(0);
    expect(end.width).toBeCloseTo(HYPER.thin, 10);
    expect(end.length).toBeCloseTo(HYPER.stretch, 10);
    expect(end.ahead).toBeCloseTo(HYPER.ahead, 10);
    expect(end.flash).toBeCloseTo(HYPER.flash, 10);
    let was = hyperOut(0);
    for (const age of steps(HYPER.out)) {
      const now = hyperOut(age);
      expect(now.k).toBeLessThanOrEqual(was.k);
      expect(now.ahead).toBeGreaterThanOrEqual(was.ahead);
      expect(now.length).toBeGreaterThanOrEqual(was.length);
      expect(now.gone).toBe(age >= HYPER.out);
      was = now;
    }
  });

  it('fills the object it is given, so a frame makes none', () => {
    const o = {};
    expect(hyperIn(0.3, o)).toBe(o);
    expect(hyperOut(0.3, o)).toBe(o);
  });

  it('fades anything else in and out smoothly, whatever it is handed', () => {
    expect(fadeIn(0, 3)).toBe(0);
    expect(fadeIn(-2, 3)).toBe(0);
    expect(fadeIn(1.5, 3)).toBeCloseTo(0.5, 12);
    expect(fadeIn(3, 3)).toBe(1);
    expect(fadeIn(9, 3)).toBe(1);
    expect(fadeIn(NaN, 3)).toBe(0);
    expect(fadeIn(0.1, 0)).toBe(1);
    expect(fadeOut(0, 2)).toBe(1);
    expect(fadeOut(2, 2)).toBe(0);
    let was = 0;
    for (const age of steps(3)) {
      expect(fadeIn(age, 3)).toBeGreaterThanOrEqual(was);
      was = fadeIn(age, 3);
    }
  });
});
