import { describe, expect, it } from 'vitest';
import { HAZE, LIGHT, MOUTH, hazeRadii, isCapital, mouthLights, thrust, trails } from './nozzle';
import { HERO_ENGINES } from '../../components/universe/engines';

describe('an engine as its nozzle shows it (nozzle.js)', () => {
  it('lights one light per nozzle, each inside its own mouth', () => {
    const list = HERO_ENGINES.destroyer;
    expect(list.length).toBe(7); // (three great bells and four small)
    const lights = mouthLights(list, thrust(1, 0), [0, 0, 1]); // (the Destroyer's stern is +z in its pivot: shipExhaust.js's AFT)
    expect(lights.length).toBe(list.length);
    lights.forEach((l, i) => {
      const e = list[i];
      // across: on the nozzle's axis; along: just past its exit, aft, by less than its radius
      expect(Math.hypot(l.at[0] - e.at[0], l.at[1] - e.at[1])).toBe(0);
      expect(l.at[2] - e.at[2]).toBeGreaterThan(0);
      expect(l.at[2] - e.at[2]).toBeLessThan(e.r);
      expect(l.reach).toBeCloseTo(LIGHT.reach * e.r, 9);
    });
    expect(mouthLights(null, 1)).toEqual([]);
  });

  it('follows thrust: a dull glow idling, steady at cruise, brightest boosting', () => {
    expect(thrust(0, 0)).toBeCloseTo(0.2);
    expect(thrust(1, 0)).toBeCloseTo(0.6);
    expect(thrust(1, 1)).toBeCloseTo(1);
    const at = (t, b) => mouthLights(HERO_ENGINES.destroyer, thrust(t, b))[0].strength;
    expect(at(0, 0)).toBeLessThan(at(1, 0));
    expect(at(1, 0)).toBeLessThan(at(1, 1));
    for (let t = 0; t < 1; t += 0.1) expect(thrust(t + 0.1, 0)).toBeGreaterThan(thrust(t, 0));
    expect(thrust(NaN, -1)).toBeCloseTo(0.2);
  });

  it('keeps the glow inside the mouth and the haze short: no flame cone, no tail behind a capital ship', () => {
    expect(MOUTH).toBeLessThanOrEqual(1);
    // a Star Destroyer's bells boosting: no plume, a quarter of a bell's radius of haze in vacuum, under one in air
    expect(hazeRadii('ion', 0, 1, 1, 1600)).toBeLessThan(0.25);
    expect(hazeRadii('ion', 1, 1, 1, 1600)).toBeLessThan(1);
    expect(hazeRadii('ion', 0, 1, 1, 1600)).toBeLessThan(hazeRadii('ion', 1, 1, 1, 1600));
    // (a fighter's a little longer, still a haze, never a flame cone of its ship's length)
    for (const d of Object.keys(HAZE)) expect(hazeRadii(d, 1, 1, 1, 12.5)).toBeLessThanOrEqual(HAZE[d].air);
    expect(isCapital(1600)).toBe(true);
    expect(trails(1600)).toBe(false);
    expect(trails(12.5)).toBe(true);
    expect(isCapital(NaN)).toBe(false);
  });
});
