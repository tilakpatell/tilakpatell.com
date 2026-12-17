import { describe, expect, it } from 'vitest';
import { APART_LY, CELL_LY, REFERENCE, TIME_LAPSE, advanceTurn, galaxyRadiusLy, lapse, radiusLy, toMap, unitYears } from './bakedGalaxyScale';

describe('the baked galaxies at their real size', () => {
  it('sizes each type by its reference galaxy as the catalogue does', () => {
    // M51: 23 million light-years off, 13.71 arcminutes across in the site's catalogue, about 45,900 light-years in radius
    expect(radiusLy(REFERENCE.spiral)).toBeGreaterThan(45000);
    expect(radiusLy(REFERENCE.spiral)).toBeLessThan(46500);
    for (const type of Object.keys(REFERENCE)) {
      const r = radiusLy(REFERENCE[type]);
      // (every one a real large galaxy's size: the Milky Way's catalogue radius is 50,000)
      expect(r).toBeGreaterThan(20000);
      expect(r).toBeLessThan(90000);
    }
  });

  it('spreads a type by its seed, and knows no type it has no reference for', () => {
    expect(galaxyRadiusLy('spiral', 0) / radiusLy(REFERENCE.spiral)).toBeCloseTo(0.6, 9);
    expect(galaxyRadiusLy('spiral', 1) / radiusLy(REFERENCE.spiral)).toBeCloseTo(1.4, 9);
    expect(() => galaxyRadiusLy('ring')).toThrow();
  });

  it('keeps every galaxy well inside its cell, as real neighbours are', () => {
    const biggest = Math.max(...Object.keys(REFERENCE).map((t) => galaxyRadiusLy(t, 1)));
    expect(CELL_LY / 2).toBeGreaterThan(5 * biggest);
    expect(CELL_LY).toBeLessThan(APART_LY);
  });

  it('maps light-years by the law it is given', () => {
    expect(toMap(10, (ly) => ly * 2180)).toBe(21800);
  });

  it('turns at the lapse outside and not at all among the systems inside', () => {
    expect(lapse(0.5)).toBe(0);
    expect(lapse(1.5)).toBe(0);
    expect(lapse(4)).toBe(TIME_LAPSE);
    expect(lapse(30)).toBe(TIME_LAPSE);
    expect(lapse(2.75)).toBeCloseTo(TIME_LAPSE / 2, 6);
    const r = radiusLy(REFERENCE.spiral);
    expect(advanceTurn(1, 60, { over: 1, omega: 1.3, radiusLy: r })).toBe(1);
  });

  it('turns a spiral’s pattern once in about an hour seen from outside', () => {
    const r = radiusLy(REFERENCE.spiral);
    // the simulation's unit of time: the radius crossed at 220 km/s, 62 million years for M51
    expect(unitYears(r) / 1e6).toBeGreaterThan(58);
    expect(unitYears(r) / 1e6).toBeLessThan(67);
    const perSecond = advanceTurn(0, 1, { over: 30, omega: 1.3, radiusLy: r });
    const minutes = (2 * Math.PI) / perSecond / 60;
    expect(minutes).toBeGreaterThan(20);
    expect(minutes).toBeLessThan(60);
  });
});
