import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FADE, aerialOf, aerialUniforms, closingOf, depthOf, pathOf, throughOf } from './aerial';

// an earth's air, as lib/space/astra.js would give it
const EARTH = { astra: { air: 0.8, ray: [0.055, 0.122, 0.28], scaleHeight: 8, haze: 0.4 } };

describe('the air between the eye and the ground', () => {
  it('takes a planet’s own column and scale heights', () => {
    const a = aerialOf(EARTH);
    expect(a.rayH).toBe(8000);
    expect(a.mieH).toBe(1280);
    expect(a.ray[2]).toBeCloseTo(0.28 / 8000, 12);
    // (the measured column, src/astra/aerosol.js: 0.03 + 0.6 x the haze)
    expect(a.mie).toBeCloseTo(0.27 / 1280, 12);
    // (the gas scatters blue first)
    expect(a.ray[2]).toBeGreaterThan(a.ray[1]);
    expect(a.ray[1]).toBeGreaterThan(a.ray[0]);
  });

  it('gives a world with no air nothing, and one with no numbers a grey haze by its fog', () => {
    expect(aerialOf({ astra: { air: 0, ray: [0, 0, 0] } })).toMatchObject({ ray: [0, 0, 0], mie: 0 });
    const plain = aerialOf({ palette: {} }, 20000);
    expect(plain.ray).toEqual([0, 0, 0]);
    expect(Math.exp(-plain.mie * 20000)).toBeCloseTo(Math.exp(-2.2), 6);
  });

  it('means the density along a climbing path', () => {
    expect(pathOf(0)).toBe(1);
    expect(pathOf(1e-6)).toBeCloseTo(1, 5);
    expect(pathOf(1)).toBeCloseTo(1 - 1 / Math.E, 12);
    // (down into thicker air: more than where it starts)
    expect(pathOf(-1)).toBeCloseTo(Math.E - 1, 12);
    // never rises as the path climbs, and continuous through level
    for (let k = -3; k < 6; k += 0.01) expect(pathOf(k + 0.01)).toBeLessThanOrEqual(pathOf(k) + 1e-12);
    expect(Math.abs(pathOf(1e-4) - pathOf(0.99e-4))).toBeLessThan(1e-6);
  });

  it('lets less through the further, and less of blue than of red', () => {
    const a = aerialOf(EARTH);
    let last = [1, 1, 1];
    for (const d of [100, 1000, 5000, 20000, 60000]) {
      const t = throughOf(a, 2, 0, d);
      t.forEach((v, i) => {
        expect(v).toBeGreaterThan(0);
        expect(v).toBeLessThanOrEqual(1);
        expect(v).toBeLessThan(last[i]);
      });
      expect(t[2]).toBeLessThan(t[1]);
      expect(t[1]).toBeLessThan(t[0]);
      last = t;
    }
    // (a clear Earth-like day, haze 0.15, the measured column 0.12, its visibility 36 km, a real clear
    // day's 30 to 60: a hill five kilometres off keeps over half of itself, as Koschmieder's
    // e^(-3.912 x 5 / 36) = 0.58 says, and one sixty off is nearly the sky)
    const clear = aerialOf({ astra: { ...EARTH.astra, haze: 0.15 } });
    const visibility = 3.912 / (clear.ray[1] + clear.mie);
    expect(visibility).toBeGreaterThan(30000);
    expect(visibility).toBeLessThan(60000);
    expect(throughOf(clear, 2, 0, 5000)[1]).toBeGreaterThan(0.5);
    expect(throughOf(clear, 2, 0, 60000)[2]).toBeLessThan(0.1);
  });

  it('lays the haze low: a ridge stands out of it, and from high up the air is thin', () => {
    const a = aerialOf(EARTH);
    const d = 20000;
    const valley = depthOf(a, 2, 0, d)[1];
    const ridge = depthOf(a, 2, 2500, d)[1];
    const high = depthOf(a, 3000, 0, d)[1];
    expect(ridge).toBeLessThan(valley * 0.7);
    expect(high).toBeLessThan(valley * 0.7);
    // (the same path read from either end is the same air)
    const up = depthOf(a, 100, 900, d);
    const down = depthOf(a, 1000, -900, d);
    up.forEach((v, i) => expect(v).toBeCloseTo(down[i], 10));
  });

  it('holds the air under the datum to a bound', () => {
    const a = aerialOf(EARTH);
    const deep = depthOf(a, -1e6, 0, 1000);
    deep.forEach((v) => expect(Number.isFinite(v)).toBe(true));
    // (both kinds held at their own bound: no deeper than two of the gas's scale heights reads the same)
    expect(deep[1]).toBeCloseTo(depthOf(a, -2 * a.rayH, 0, 1000)[1], 12);
  });

  it('closes in with the weather, exponentially, and not at all in the clear', () => {
    expect(closingOf(30000, 30000)).toBe(0);
    expect(closingOf(40000, 30000)).toBe(0);
    const extra = closingOf(3000, 30000);
    expect(extra).toBeGreaterThan(0);
    // (at the weather's own distance a far thing is all but gone)
    const a = aerialOf(EARTH);
    expect(throughOf(a, 2, 0, 3000, extra)[0]).toBeLessThan(0.05);
    expect(closingOf(0, 30000)).toBe(0);
  });

  it('hands the shader the same numbers', () => {
    const a = aerialOf(EARTH);
    const u = aerialUniforms(a);
    expect(u.ray).toEqual([...a.ray, 1 / 8000]);
    expect(u.mie).toEqual([a.mie, 1 / 1280]);
    expect(FADE).toBeGreaterThan(0.5);
    expect(FADE).toBeLessThan(1);
  });
});

describe('the air’s haze, as Astra measures it', () => {
  it('takes Astra’s column in each of the flight’s copies: 0.03 + 0.6 × the haze (src/astra/aerosol.js)', () => {
    for (const file of ['aerial.js', 'astraAir.js', 'skyLook.js']) {
      const text = readFileSync(new URL(`./${file}`, import.meta.url), 'utf8');
      expect(text, file).toMatch(/\(\s*0?\.03 \+ 0?\.6 ?\*/);
      expect(text, `${file} keeps no old column`).not.toMatch(/\.010? \+ 0?\.04 ?\*/);
    }
  });
});
