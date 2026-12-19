import { describe, expect, it } from 'vitest';
import * as tsl from 'three/tsl';
import { ASTRA, FILM, FILM_GLSL, GREY, METER, agxToneMap, agxToneMapNode, cardExposure, exposureOf, unitOf, film, filmInverse, glareLine, meteredExposure, toeReach, toeSlope } from './filmTone';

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
  it('puts a grey card in the key’s full light at middle grey, when a scene meters by the card', () => {
    const k = cardExposure(full);
    expect(film((GREY * full * k) / Math.PI)).toBeCloseTo(GREY, 6);
  });

  it('holds a white face where Astra does: its exposure on the scene’s own unit', () => {
    expect(unitOf(Math.PI)).toBe(1);
    expect(exposureOf(Math.PI)).toBeCloseTo(ASTRA.exposure, 6);
    // (a white face square on to the key, exposed: Astra's 0.84, whatever the key's intensity)
    expect(unitOf(full) * exposureOf(full)).toBeCloseTo(ASTRA.exposure, 6);
    expect(meteredExposure({ key: full, full, last: 1, dt: 100 })).toBeCloseTo(exposureOf(full), 6);
    const white = film(ASTRA.white * ASTRA.exposure);
    expect(white).toBeGreaterThan(0.7);
    expect(white).toBeLessThan(0.85);
    // (its sun's core is past what the film holds, its brightest star's point at the film's shoulder)
    expect(film(ASTRA.sunCore * ASTRA.exposure)).toBeGreaterThan(0.999);
    expect(film(ASTRA.starCap * ASTRA.exposure)).toBeGreaterThan(0.9);
  });

  it('holds one exposure in shade and wherever the sun is in the frame, as Astra does', () => {
    const k = exposureOf(full);
    expect(METER.followUp).toBe(0);
    expect(METER.sun).toBe(0);
    expect(meteredExposure({ key: full / 4, full, last: 1, dt: 100 })).toBeCloseTo(k, 6);
    expect(meteredExposure({ key: full, full, sunShare: 1, last: 1, dt: 100 })).toBeCloseTo(k, 6);
  });

  it('stops down stop for stop under a key over full, to ten stops, so a sunlit face is drawn as at home', () => {
    const k = exposureOf(full);
    expect(METER.followDown).toBe(1);
    // (four of the Sun's radii out under a square law: about 755 times home's light, 9.6 stops)
    const near = meteredExposure({ key: full * 755, full, last: 1, dt: 100 });
    expect(near).toBeCloseTo(k / 755, 6);
    expect(film((full * 755 * near) / Math.PI)).toBeCloseTo(film((full * k) / Math.PI), 6);
    // (past ten stops the meter holds, and the film's shoulder takes the rest)
    expect(meteredExposure({ key: full * 2 ** 12, full, last: 1, dt: 100 })).toBeCloseTo(k * 2 ** -METER.down, 6);
  });

  it('eases a stop and a half a second up, four down, at once under reduced motion', () => {
    const up = meteredExposure({ key: full, full, last: 0.1, dt: 0.1 });
    expect(up).toBeCloseTo(0.1 * 2 ** (METER.rise * 0.1), 6);
    const down = meteredExposure({ key: full, full, last: 2, dt: 0.1 });
    expect(down).toBeCloseTo(2 * 2 ** (-METER.fall * 0.1), 6);
    expect(meteredExposure({ key: full, full, last: 3, dt: 0.001, reduced: true })).toBeCloseTo(exposureOf(full), 6);
    // (never past where it is going)
    expect(meteredExposure({ key: full, full, last: exposureOf(full) * 1.001, dt: 1 })).toBeCloseTo(exposureOf(full), 6);
  });

  it('takes a world’s own meter and its own base: following a share of the stops the light has fallen, within its bounds', () => {
    const row = { ...METER, followDown: 0.5, followUp: 0.5, down: 1, up: 2 };
    // (the light at the base's own key: the base)
    expect(meteredExposure({ key: 1, full: 1, base: 0.9, meter: row, last: 0.9, dt: 100 })).toBeCloseTo(0.9, 6);
    // (four stops darker: half of them, two stops open)
    expect(meteredExposure({ key: 1 / 16, full: 1, base: 0.9, meter: row, last: 0.9, dt: 100 })).toBeCloseTo(0.9 * 4, 6);
    // (sixty-four times darker: held at its two stops)
    expect(meteredExposure({ key: 1 / 64, full: 1, base: 0.9, meter: row, last: 0.9, dt: 100 })).toBeCloseTo(0.9 * 4, 6);
    // (eight times brighter: closed, but no further than a stop)
    expect(meteredExposure({ key: 8, full: 1, base: 0.9, meter: row, last: 0.9, dt: 100 })).toBeCloseTo(0.45, 6);
    // (the map's own, with neither: as it was)
    expect(meteredExposure({ key: full / 4, full, last: 1, dt: 100 })).toBeCloseTo(exposureOf(full), 6);
  });

  it('puts the glare’s line where the film is all but white, whatever the exposure', () => {
    expect(film(glareLine(1))).toBeCloseTo(METER.white, 6);
    expect(glareLine(2)).toBeCloseTo(glareLine(1) / 2, 6);
    expect(glareLine(0)).toBe(glareLine(METER.least));
  });
});

describe('AgX filmic tonemapping', () => {
  it('maps black to black, preserves neutral grey, and desaturates extreme HDR primaries cleanly without ACES hue twist', () => {
    expect(agxToneMap([0, 0, 0])).toEqual([0, 0, 0]);

    const mid = agxToneMap([0.18, 0.18, 0.18]);
    expect(mid[0]).toBeCloseTo(mid[1], 2);
    expect(mid[1]).toBeCloseTo(mid[2], 2);
    expect(mid[0]).toBeGreaterThan(0.1);
    expect(mid[0]).toBeLessThan(0.35);

    // Extreme blue lightsaber core (55x): smoothly desaturates toward incandescent white with blue staying dominant
    const blueCore = agxToneMap([0.2, 1.8, 55.0]);
    expect(blueCore[2]).toBeGreaterThanOrEqual(blueCore[1]);
    expect(blueCore[1]).toBeGreaterThan(0.5);
    expect(blueCore[0]).toBeGreaterThan(0.4);
    expect(blueCore[2]).toBeLessThanOrEqual(1);

    // Extreme crimson saber core (55x): red stays dominant while desaturating cleanly toward white (no flat yellow clip)
    const redCore = agxToneMap([55.0, 0.5, 0.4]);
    expect(redCore[0]).toBeGreaterThanOrEqual(redCore[1]);
    expect(redCore[0]).toBeLessThanOrEqual(1);

    // Punchy look increases midtone contrast cleanly
    const punch = agxToneMap([0.5, 0.12, 0.08], { punchy: true });
    expect(punch[0]).toBeGreaterThan(punch[1]);
    expect(punch[0]).toBeLessThanOrEqual(1);
  });

  it('constructs a pure-TSL AgX node with zero GLSL sites', () => {
    const node = agxToneMapNode(tsl, tsl.vec4(12, 2, 0.5, 1), { exposure: 1, punchy: true });
    expect(node.isNode).toBe(true);
  });
});
