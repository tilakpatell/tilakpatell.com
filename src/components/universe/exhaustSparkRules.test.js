import { describe, expect, it } from 'vitest';
import { FLAME_HEART } from './engines';
import { KIND_THEME, RING_BOOST, SPARK_KINDS, SPARK_PEAK, SPARK_POOL, SPARK_THEMES, bankUnits, liveAt, rampAt, ringEvery, sparkFade, sparkRate, themeFor } from './exhaustSparkRules';

describe('what an exhaust sheds besides its flame', () => {
  it('is themed by whose ship it is: Star Wars ion, Rick and Morty portal fluid, a fire’s embers', () => {
    expect(themeFor('falcon')).toBe('ion');
    expect(themeFor('xwing')).toBe('ion');
    expect(themeFor('cruiser')).toBe('portal');
    expect(themeFor('councilship')).toBe('portal');
    expect(themeFor('rv')).toBe('embers');
    // (a ship nobody themed burns as a fire does)
    expect(themeFor('somebody')).toBe('embers');
  });

  it('sheds a fitted part’s own fire, but portal fluid in anything strapped to a ship that burns it', () => {
    expect(themeFor('xwing', 'rocket')).toBe('embers');
    expect(themeFor('rv', 'ion')).toBe('ion');
    expect(themeFor('rv', 'plasma')).toBe('portal');
    expect(themeFor('cruiser', 'rocket')).toBe('portal');
    expect(themeFor('cruiser', 'ion')).toBe('portal');
    // (a jet's fire is the ship's own)
    expect(themeFor('falcon', 'jet')).toBe('ion');
  });

  it('themes only kinds it has a look for', () => {
    for (const theme of Object.values(KIND_THEME)) expect(SPARK_THEMES[theme]).toBeTruthy();
  });

  it('sheds more the harder it burns, from its idle to its boost', () => {
    for (const looks of Object.values(SPARK_THEMES))
      for (const look of Object.values(looks)) {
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
