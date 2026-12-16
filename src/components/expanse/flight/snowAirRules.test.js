import { describe, expect, it } from 'vitest';
import { AIR, LEVELS, airOf, driftHeight, driftOf, sizeScale, weatherNow, windNow } from './snowAirRules';

describe('snow in the air, the rules', () => {
  it('draws Hoth, with the ground ripples’ heading, and no other world', () => {
    expect(airOf({ id: 'hoth', ground: { wind: 0.6 } })).toEqual({ ...AIR.hoth, heading: 0.6 });
    expect(airOf({ id: 'tatooine', ground: { wind: 0.5 } })).toBeNull();
    expect(airOf(null)).toBeNull();
  });

  it('gusts about the mean, the same at the same second, never below half', () => {
    const air = { wind: 12 };
    const w = Array.from({ length: 2000 }, (_, i) => windNow(air, i * 0.37));
    const mean = w.reduce((a, b) => a + b) / w.length;
    expect(mean).toBeGreaterThan(11);
    expect(mean).toBeLessThan(13);
    expect(Math.min(...w)).toBeGreaterThanOrEqual(6);
    expect(Math.max(...w)).toBeGreaterThan(15);
    expect(windNow(air, 123.4)).toBe(windNow(air, 123.4));
  });

  it('lifts no snow below 5 m/s, more past it, all of it by 15', () => {
    expect(driftOf(0)).toBe(0);
    expect(driftOf(5)).toBe(0);
    expect(driftOf(8)).toBeGreaterThan(0);
    expect(driftOf(12)).toBeGreaterThan(driftOf(9));
    expect(driftOf(15)).toBe(1);
    expect(driftOf(30)).toBe(1);
  });

  it('keeps the spindrift low, deeper in a stronger wind', () => {
    expect(driftHeight(6)).toBeLessThan(driftHeight(14));
    expect(driftHeight(14)).toBeLessThan(1.2);
  });

  it('draws fewer on a lower level, each bigger, the same share of snow', () => {
    for (const part of Object.keys(LEVELS.ultra)) {
      expect(sizeScale('ultra', part)).toBe(1);
      for (const level of ['high', 'mid', 'low']) {
        expect(LEVELS[level][part]).toBeLessThan(LEVELS.ultra[part]);
        // (count times area held: the snow's cover the same)
        expect(LEVELS[level][part] * sizeScale(level, part) ** 2).toBeCloseTo(LEVELS.ultra[part], 6);
      }
    }
  });

  it('reads Hoth’s weather off the forecast: clear most days, overcast some, a blizzard a few', () => {
    const at = (h) => Date.UTC(2027, 0, 1) + h * 3600e3;
    const rows = Array.from({ length: 480 }, (_, i) => weatherNow('hoth', at(i * 3)));
    const share = (f) => rows.filter(f).length / rows.length;
    expect(share((w) => w.cover < 0.3 && w.fall < 0.05)).toBeGreaterThan(0.5);
    expect(share((w) => w.cover > 0.5)).toBeGreaterThan(0.05);
    expect(share((w) => w.visibility < 1000)).toBeGreaterThan(0.05);
    expect(share((w) => w.visibility < 1000)).toBeLessThan(0.4);
    for (const w of rows) {
      expect(w.fall).toBeGreaterThanOrEqual(0);
      expect(w.fall).toBeLessThanOrEqual(1);
      expect(w.wind).toBeGreaterThan(0);
    }
    // (the same second, the same sky for everyone; no forecast for a world without one)
    expect(weatherNow('hoth', at(7))).toEqual(weatherNow('hoth', at(7)));
    expect(weatherNow('tatooine', at(7))).toBeNull();
  });
});
