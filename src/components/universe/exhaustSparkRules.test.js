import { describe, expect, it } from 'vitest';
import { FLAME_HEART } from './engines';
import { FLICKER_TOP, KIND_THEME, RING_BOOST, SPARK_KINDS, SPARK_PEAK, SPARK_POOL, SPARK_THEMES, bankUnits, flareFacing, flareFlicker, flareLight, liveAt, rampAt, ringEvery, sparkFade, sparkRate, themeFor } from './exhaustSparkRules';

describe('what an exhaust sheds besides its flame', () => {
  it('is themed by whose ship it is: a Star Wars sublight flare, Rick and Morty portal fluid, a fire’s embers', () => {
    expect(themeFor('falcon')).toBe('sublight');
    expect(themeFor('xwing')).toBe('sublight');
    expect(themeFor('cruiser')).toBe('portal');
    expect(themeFor('councilship')).toBe('portal');
    expect(themeFor('rv')).toBe('embers');
    // (a ship nobody themed burns as a fire does)
    expect(themeFor('somebody')).toBe('embers');
  });

  it('sheds a fitted part’s own fire, but portal fluid in anything strapped to a ship that burns it', () => {
    expect(themeFor('xwing', 'rocket')).toBe('embers');
    expect(themeFor('rv', 'ion')).toBe('sublight');
    expect(themeFor('rv', 'plasma')).toBe('portal');
    expect(themeFor('cruiser', 'rocket')).toBe('portal');
    expect(themeFor('cruiser', 'ion')).toBe('portal');
    // (a jet's fire is the ship's own)
    expect(themeFor('falcon', 'jet')).toBe('sublight');
  });

  it('themes only kinds it has a look for', () => {
    for (const theme of Object.values(KIND_THEME)) expect(SPARK_THEMES[theme]).toBeTruthy();
  });

  it('sheds more the harder it burns, from its idle to its boost', () => {
    for (const looks of Object.values(SPARK_THEMES))
      for (const look of Object.values(looks).filter((l) => l.rate)) {
        expect(sparkRate(look, 0, 0)).toBe(look.rate.idle);
        expect(sparkRate(look, 1, 0)).toBe(look.rate.full);
        expect(sparkRate(look, 1, 1)).toBe(look.rate.boost);
        expect(sparkRate(look, 0.5, 0)).toBeGreaterThanOrEqual(sparkRate(look, 0.2, 0));
        expect(sparkRate(look, 1, 0.6)).toBeGreaterThanOrEqual(sparkRate(look, 1, 0.3));
        // (past full is full)
        expect(sparkRate(look, 3, 5)).toBe(look.rate.boost);
        expect(sparkRate(look, -1, -1)).toBe(look.rate.idle);
      }
    expect(sparkRate(null, 1, 1)).toBe(0);
    // (a flare is held, not shed)
    expect(sparkRate(SPARK_THEMES.sublight.flare, 1, 1)).toBe(0);
  });

  it('sheds nothing from a Star Wars drive, nor bubbles from Rick’s: the films’ engines glow, the show’s cruiser blows portals', () => {
    expect(Object.keys(SPARK_THEMES.sublight)).toEqual(['flare']);
    expect(SPARK_THEMES.portal.blob).toBeUndefined();
    expect(liveAt('sublight', 4, 1, 1)).toBe(0);
  });

  it('burns its flare half lit idling, full at full throttle and brighter boosting, but no brighter than its peak lets it', () => {
    expect(flareLight(0, 0)).toBe(0.5);
    expect(flareLight(1, 0)).toBe(1);
    expect(flareLight(1, 1)).toBe(1.5);
    expect(flareLight(9, 9)).toBe(1.5);
    expect(flareLight(-1, -1)).toBe(0.5);
    for (let k = 0; k < 1; k += 0.05) {
      expect(flareLight(k + 0.05, 0)).toBeGreaterThan(flareLight(k, 0));
      expect(flareLight(1, k + 0.05)).toBeGreaterThan(flareLight(1, k));
    }
    expect(SPARK_THEMES.sublight.flare.peak * flareLight(1, 1) * FLICKER_TOP).toBeLessThanOrEqual(2 * SPARK_PEAK);
  });

  it('shows its flare only looking into the engine, and flickers it as a fire, never past its top', () => {
    expect(flareFacing(-1)).toBe(0);
    expect(flareFacing(0)).toBe(0); // (side on)
    expect(flareFacing(1)).toBe(1); // (dead astern)
    for (let c = -1; c < 1; c += 0.01) expect(flareFacing(c + 0.01)).toBeGreaterThanOrEqual(flareFacing(c));
    let least = 1;
    for (let t = 0; t < 20; t += 0.003) {
      const f = flareFlicker(t, 0.37);
      expect(f).toBeLessThanOrEqual(FLICKER_TOP);
      least = Math.min(least, f);
    }
    expect(least).toBeGreaterThan(0.7);
    expect(least).toBeLessThan(0.85);
    // (each engine out of step with the next)
    expect(flareFlicker(1, 0)).not.toBeCloseTo(flareFlicker(1, 0.37), 3);
  });

  it('sheds a band of many sections as four engines do', () => {
    expect(bankUnits(0)).toBe(0);
    expect(bankUnits(1)).toBe(1);
    expect(bankUnits(2)).toBe(2);
    expect(bankUnits(4)).toBe(4);
    expect(bankUnits(13)).toBe(4);
  });

  it('cools along its ramp, from its first stop to its last', () => {
    const stops = [
      [1, 1, 1],
      [1, 0.5, 0],
      [0.5, 0, 0],
      [0, 0, 0],
    ];
    expect(rampAt(stops, 0)).toEqual([1, 1, 1]);
    expect(rampAt(stops, 1)).toEqual([0, 0, 0]);
    const mid = rampAt(stops, 0.5);
    expect(mid[0]).toBeCloseTo(0.75, 9);
    expect(mid[1]).toBeCloseTo(0.25, 9);
    expect(rampAt(stops, -2)).toEqual([1, 1, 1]);
    expect(rampAt(stops, 9)).toEqual([0, 0, 0]);
  });

  it('comes up from nothing and goes out to nothing, never past its full light', () => {
    expect(sparkFade(0)).toBe(0);
    expect(sparkFade(1)).toBe(0);
    let most = 0;
    for (let k = 0; k <= 1; k += 0.001) {
      const f = sparkFade(k);
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThanOrEqual(1);
      most = Math.max(most, f);
    }
    expect(most).toBeGreaterThan(0.85);
  });

  it('blows portal rings only boosting, closer together the harder it boosts', () => {
    expect(ringEvery(0)).toBe(Infinity);
    expect(ringEvery(RING_BOOST - 0.01)).toBe(Infinity);
    expect(ringEvery(RING_BOOST)).toBeGreaterThan(ringEvery(0.7));
    expect(ringEvery(0.7)).toBeGreaterThan(ringEvery(1));
    expect(ringEvery(1)).toBeCloseTo(0.3, 9);
  });

  it('is never hotter than the flame it came out of', () => {
    expect(SPARK_PEAK).toBe(FLAME_HEART);
    for (const looks of Object.values(SPARK_THEMES))
      for (const look of Object.values(looks)) {
        expect(look.peak).toBeLessThanOrEqual(SPARK_PEAK);
        expect(look.life[0]).toBeLessThanOrEqual(look.life[1]);
        expect(look.ramp).toHaveLength(4);
      }
  });

  it('draws each look as a kind the shader knows', () => {
    for (const looks of Object.values(SPARK_THEMES)) for (const kind of Object.keys(looks)) expect(SPARK_KINDS[kind]).toBeTypeOf('number');
  });

  it('has room for a ship’s main engines and its boosters at the full of the boost, in any theme', () => {
    for (const theme of Object.keys(SPARK_THEMES)) expect(2 * liveAt(theme, bankUnits(13), 1, 1)).toBeLessThan(SPARK_POOL);
    expect(liveAt('nothing', 4, 1, 1)).toBe(0);
  });
});
