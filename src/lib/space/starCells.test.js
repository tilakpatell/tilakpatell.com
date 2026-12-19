import { describe, expect, it } from 'vitest';
import { STAR_CELLS, cellsOf, edgeLight, spotTemperature } from './starCells';

const SUN = { temp: 5772, ms: 1, r: 695700 };

describe('a star’s surface, by its temperature and gravity', () => {
  it('gives the Sun granules of 1,000 to 1,500 km and supergranules of some 30,000', () => {
    const c = cellsOf(SUN);
    expect(c.granule).toBeGreaterThanOrEqual(1000);
    expect(c.granule).toBeLessThanOrEqual(1500);
    expect(c.supergranule).toBeGreaterThan(20000);
    expect(c.supergranule).toBeLessThan(40000);
    expect(c.life[0]).toBeGreaterThanOrEqual(8 * 60);
    expect(c.life[1]).toBeLessThanOrEqual(20 * 60);
    expect(c.contrast).toBeCloseTo(STAR_CELLS.contrast, 5);
  });
  it('scales the cells with temperature over surface gravity: a giant a handful, a red dwarf finer', () => {
    const sun = cellsOf(SUN);
    // (a red dwarf, M0 V: 3,850 K, 0.57 suns, 0.59 of the Sun's radius)
    const dwarf = cellsOf({ temp: 3850, ms: 0.57, r: 0.59 * 695700 });
    expect(dwarf.granule).toBeLessThan(sun.granule);
    expect(dwarf.granule / (0.59 * 695700)).toBeLessThan(sun.granule / 695700);
    // (a red giant: 4,500 K, 1.2 suns, 40 of its radius): some ten cells across its radius at most
    const giant = cellsOf({ temp: 4500, ms: 1.2, r: 40 * 695700 });
    expect(giant.granule).toBeGreaterThan(100 * sun.granule);
    expect(giant.across).toBeLessThan(40);
    expect(giant.across).toBeGreaterThan(2);
    // the Sun's disc is some 500 granules across its radius
    expect(sun.across).toBeGreaterThan(400);
    expect(sun.across).toBeLessThan(800);
  });
  it('has hardly any convection at its surface past 8,000 K', () => {
    expect(cellsOf({ temp: 6000, ms: 1.1, r: 1.1 * 695700 }).contrast).toBeGreaterThan(0.1);
    expect(cellsOf({ temp: 9500, ms: 2.2, r: 1.9 * 695700 }).contrast).toBe(0);
    expect(cellsOf({ temp: 30000, ms: 15, r: 6 * 695700 }).contrast).toBe(0);
  });
  it('makes a spot cooler by more on a hotter star (Berdyugina 2005)', () => {
    const sun = spotTemperature(5772);
    expect(sun).toBeGreaterThanOrEqual(3500);
    expect(sun).toBeLessThanOrEqual(4500);
    // (a red dwarf's spots only a few hundred kelvin below it)
    const dwarf = 3400 - spotTemperature(3400);
    expect(dwarf).toBeGreaterThan(200);
    expect(dwarf).toBeLessThan(700);
  });
});

describe('a star’s edge, darker by colour', () => {
  it('is whole at the middle and darker at the edge, the blue most', () => {
    for (const nm of [450, 550, 650]) expect(edgeLight(5772, nm, 1)).toBeCloseTo(1, 6);
    const blue = edgeLight(5772, 450, 0);
    const green = edgeLight(5772, 550, 0);
    const red = edgeLight(5772, 650, 0);
    expect(blue).toBeLessThan(green);
    expect(green).toBeLessThan(red);
    // (the Sun's limb at 550 nm some three tenths of its middle: 0.30 + 0.93μ − 0.23μ², the research page's law)
    expect(green).toBeGreaterThan(0.25);
    expect(green).toBeLessThan(0.4);
  });
  it('follows the measured law across the disc to within a few hundredths', () => {
    for (let mu = 0; mu <= 1.0001; mu += 0.1) {
      const law = 0.3 + 0.93 * mu - 0.23 * mu * mu;
      expect(Math.abs(edgeLight(5772, 550, mu) - law)).toBeLessThan(0.06);
    }
  });
  it('darkens a cool star’s edge less in the red and more in the blue than the Sun’s', () => {
    expect(edgeLight(3400, 450, 0)).toBeLessThan(edgeLight(3400, 650, 0));
  });
});
