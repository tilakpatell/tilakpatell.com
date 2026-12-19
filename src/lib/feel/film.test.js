import { describe, expect, it } from 'vitest';
import { createFilm, dipAt } from './film.js';
import { CAPS, feelOf } from './events.js';

const FULL = { shake: 1, flash: 1, pause: 1, rumble: 1 };

describe('the film’s answer to a hit', () => {
  it('dips the exposure at once by the table’s step, and is back within its length', () => {
    const f = createFilm();
    f.hit(feelOf('hullStruck', 1, FULL).film);
    expect(f.step(0).exposure).toBeCloseTo(2 ** -0.15);
    expect(f.step(0.04).exposure).toBeGreaterThan(2 ** -0.15);
    expect(f.step(0.04).exposure).toBe(1); // (80 ms in all)
  });

  it('eases back without overshoot: the dip only shallows', () => {
    let last = dipAt(-0.15, 80, 0);
    for (let t = 0; t <= 90; t += 4) {
      const v = dipAt(-0.15, 80, t);
      expect(v).toBeGreaterThanOrEqual(last);
      expect(v).toBeLessThanOrEqual(0);
      last = v;
    }
    expect(dipAt(-0.15, 80, 80)).toBe(0);
    expect(dipAt(-0.15, 0, 0)).toBe(0);
  });

  it('does not move for a hit the shields take, nor with the flash set to none', () => {
    const f = createFilm();
    f.hit(feelOf('shieldsStruck', 1, FULL).film);
    f.hit(feelOf('hullStruck', 1, { ...FULL, flash: 0 }).film);
    expect(f.step(0)).toEqual({ exposure: 1, vignette: 0 });
  });

  it('keeps the deeper of two dips that overlap', () => {
    const f = createFilm();
    f.hit(feelOf('hullStruck', 1, FULL).film);
    f.step(0.02);
    f.hit(feelOf('hullStruck', 0.2, { ...FULL, flash: 0.2 }).film); // (a shallow one: the deep one stands)
    expect(f.step(0).exposure).toBeLessThan(2 ** (-0.15 * 0.2));
  });

  it('draws the vignette in over 150 ms while critical, holds it, and lets it go over 400', () => {
    const f = createFilm();
    const v = feelOf('critical', 1, FULL).film.vignette;
    f.hold(v);
    expect(f.step(0.075).vignette).toBeCloseTo(v / 2);
    expect(f.step(0.1).vignette).toBeCloseTo(v);
    expect(f.step(5).vignette).toBeCloseTo(v);
    f.hold(0);
    expect(f.step(0.2).vignette).toBeCloseTo(v / 2);
    expect(f.step(0.3).vignette).toBe(0);
  });

  it('never passes the table’s caps, and forgets everything on reset', () => {
    const f = createFilm();
    for (let i = 0; i < 10; i++) f.hit({ ev: -9, ms: 9000, vignette: 9 });
    f.hold(9);
    const o = f.step(1);
    expect(o.exposure).toBeGreaterThanOrEqual(2 ** -CAPS.ev);
    expect(o.vignette).toBeLessThanOrEqual(CAPS.vignette);
    f.reset();
    expect(f.step(0)).toEqual({ exposure: 1, vignette: 0 });
  });

  it('fills one record in place', () => {
    const f = createFilm();
    expect(f.step(0)).toBe(f.step(0.016));
  });
});
