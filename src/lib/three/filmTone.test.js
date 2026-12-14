import { describe, expect, it } from 'vitest';
import { FILM, FILM_GLSL, GREY, METER, cardExposure, film, filmInverse, glareLine, meteredExposure, toeReach, toeSlope } from './filmTone';

describe('the film curve', () => {
  it('maps nothing to nothing, never falls and never passes white', () => {
    expect(film(0)).toBe(0);
    expect(film(-1)).toBe(0);
    let last = 0;
    for (let i = 1; i <= 4000; i++) {
      const y = film(i / 100);
      expect(y).toBeGreaterThanOrEqual(last);
      expect(y).toBeLessThanOrEqual(1);
      last = y;
    }
  });

  it('is monotone by its numbers: a·d is over b·c', () => {
    expect(FILM.a * FILM.d).toBeGreaterThan(FILM.b * FILM.c);
  });

  it('keeps the dark over its toe line as far as the reach', () => {
    const s = toeSlope();
    expect(s).toBeCloseTo(0.5);
    expect(toeReach()).toBeGreaterThan(1);
    for (const x of [0.0005, 0.004, 0.02, 0.08, 0.5, 1]) expect(film(x)).toBeGreaterThanOrEqual(s * x);
  });

  it('is undone by its inverse', () => {
    for (const x of [0.001, 0.02, 0.18, 0.7, 2, 5]) expect(filmInverse(film(x))).toBeCloseTo(x, 6);
  });

  it('writes the same curve in GLSL', () => {
    for (const k of ['a', 'b', 'c', 'd', 'e']) expect(FILM_GLSL).toContain(String(FILM[k]));
    expect(FILM_GLSL).toContain('vec3 film(vec3 x)');
  });
});

describe('the metered exposure', () => {
  const full = 2.35;
  it('puts a grey card in the key’s full light at middle grey', () => {
    const k = cardExposure(full);
    expect(film((GREY * full * k) / Math.PI)).toBeCloseTo(GREY, 6);
    expect(meteredExposure({ key: full, full, last: 1, dt: 100 })).toBeCloseTo(k, 6);
  });

  it('leaves a white hull under white and a sun over it', () => {
    const k = cardExposure(full);
    const hull = film((0.8 * full * k) / Math.PI);
    expect(hull).toBeGreaterThan(0.55);
    expect(hull).toBeLessThan(0.85);
    expect(film(40 * k)).toBeGreaterThan(0.99);
  });

  it('opens up as the key falls, by a share of its stops and no more than its most', () => {
    const k = cardExposure(full);
    const dusk = meteredExposure({ key: full / 4, full, last: 1, dt: 100 });
    expect(dusk).toBeCloseTo(k * 2 ** (2 * METER.follow), 6);
    const dark = meteredExposure({ key: full / 1e6, full, last: 1, dt: 100 });
    expect(dark).toBeCloseTo(k * 2 ** METER.up, 6);
    const glare = meteredExposure({ key: full * 1e6, full, last: 1, dt: 100 });
    expect(glare).toBeCloseTo(k * 2 ** -METER.down, 6);
  });

  it('stops down for a sun on the frame', () => {
    const k = cardExposure(full);
    expect(meteredExposure({ key: full, full, sunShare: 1, last: 1, dt: 100 })).toBeCloseTo(k * 2 ** -METER.sun, 6);
    expect(meteredExposure({ key: full, full, sunShare: 0.02, last: 1, dt: 100 })).toBeGreaterThan(k * 0.97);
  });

  it('eases a stop and a half a second up, four down, at once under reduced motion', () => {
    const up = meteredExposure({ key: full / 1e6, full, last: 1, dt: 0.1 });
    expect(up).toBeCloseTo(2 ** (METER.rise * 0.1), 6);
    const down = meteredExposure({ key: full, full, sunShare: 1, last: 2, dt: 0.1 });
    expect(down).toBeCloseTo(2 * 2 ** (-METER.fall * 0.1), 6);
    expect(meteredExposure({ key: full, full, last: 3, dt: 0.001, reduced: true })).toBeCloseTo(cardExposure(full), 6);
    // (never past where it is going)
    expect(meteredExposure({ key: full, full, last: cardExposure(full) * 1.001, dt: 1 })).toBeCloseTo(cardExposure(full), 6);
  });

  it('puts the glare’s line where the film is all but white, whatever the exposure', () => {
    expect(film(glareLine(1))).toBeCloseTo(METER.white, 6);
    expect(glareLine(2)).toBeCloseTo(glareLine(1) / 2, 6);
    expect(glareLine(0)).toBe(glareLine(METER.least));
  });
});
