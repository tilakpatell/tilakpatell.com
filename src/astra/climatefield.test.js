import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { climateField, dirOf, faceOf, holds, pow2, windAt } from './climatefield.js';

const EARTH = { seed: 7, radiusKm: 6371, kelvin: 288, tilt: 23.44, gravity: 9.81 };
const deg = Math.PI / 180;
const at = (lat, lon) => [Math.cos(lat * deg) * Math.cos(lon * deg), Math.sin(lat * deg), Math.cos(lat * deg) * Math.sin(lon * deg)];
const lonOf = (x, z) => Math.atan2(z, x) / deg;
const latOf = (y) => Math.asin(Math.max(-1, Math.min(1, y))) / deg;

// A world of sea with one continent from 60° W to 60° E between 70° S and 70° N,
// and, when asked, a range 2,500 m high along 0° (north to south) in its middle.
const continent = (ridge) => (x, y, z) => {
  const lon = lonOf(x, z), lat = latOf(y);
  if (Math.abs(lon) > 60 || Math.abs(lat) > 70) return -3000;
  return 200 + (ridge ? 2500 * Math.max(0, 1 - Math.abs(lon) / 4) : 0);
};

describe('climatefield', () => {
  it('decides nothing with an inexact function: only + − × ÷ and sqrt', () => {
    const code = readFileSync(new URL('./climatefield.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '');
    expect(code).not.toMatch(/Math\.(sin|cos|tan|asin|acos|atan|exp|pow|log|cbrt|hypot)|\*\*/);
  });

  it('maps the cube and back', () => {
    const p = [0, 0, 0], q = [0, 0, 0];
    for (let f = 0; f < 6; f++) for (const [u, v] of [[-0.9, 0.3], [0.2, -0.7], [0.99, 0.99]]) {
      dirOf(f, u, v, p);
      faceOf(p[0], p[1], p[2], q);
      expect(q[0]).toBe(f);
      expect(q[1]).toBeCloseTo(u, 12);
      expect(q[2]).toBeCloseTo(v, 12);
    }
  });

  it('takes 2^x and the air’s water without Math.pow', () => {
    for (const x of [-3.7, -1, -0.25, 0, 0.5, 1.3, 4.9]) expect(pow2(x) / 2 ** x).toBeCloseTo(1, 2);
    expect(holds(25)).toBeCloseTo(1, 3);
    expect(holds(35.5) / holds(25)).toBeCloseTo(2, 2);
  });

  it('blows the Earth’s three cells: easterly trades, westerlies, polar easterlies', () => {
    expect(windAt(Math.sin(15 * deg))[0]).toBeLessThan(-5);
    expect(windAt(Math.sin(15 * deg))[1]).toBeLessThan(0); // toward the equator
    expect(windAt(Math.sin(-15 * deg))[1]).toBeGreaterThan(0);
    expect(windAt(Math.sin(45 * deg))[0]).toBeGreaterThan(6);
    expect(windAt(Math.sin(75 * deg))[0]).toBeLessThan(-2);
  });

  const ridge = climateField(EARTH, continent(true), { face: 48 });
  const flat = climateField(EARTH, continent(false), { face: 48 });

  it('is one world per seed: the same bytes twice, other bytes for another seed', () => {
    expect(climateField(EARTH, continent(true), { face: 48 }).hash()).toBe(ridge.hash());
    expect(climateField({ ...EARTH, seed: 8 }, continent(true), { face: 48 }).hash()).not.toBe(ridge.hash());
  });

  it('is warm at the equator, cold at the poles, colder with height', () => {
    const eq = flat.at(...at(0, 150)), pole = flat.at(...at(85, 150));
    expect(eq.tMean).toBeGreaterThan(24);
    expect(eq.tMean).toBeLessThan(31);
    expect(pole.tMean).toBeLessThan(-12);
    const low = flat.at(...at(45, 20), {}, 0), high = flat.at(...at(45, 20), {}, 2000);
    expect(low.tMean - high.tMean).toBeCloseTo(13, 1);
  });

  it('gives the interior a wider year than the coast', () => {
    const coast = flat.at(...at(50, -58)), inland = flat.at(...at(50, -25)), sea = flat.at(...at(50, 120));
    expect(inland.cont).toBeGreaterThan(coast.cont);
    expect(inland.tWarm - inland.tCold).toBeGreaterThan(coast.tWarm - coast.tCold);
    expect(sea.tWarm - sea.tCold).toBeLessThan(inland.tWarm - inland.tCold);
  });

  it('rains on the windward side of a range and leaves its lee in shadow', () => {
    // In the westerlies the wind comes from the west: the windward slope is west of 0°.
    const windward = ridge.at(...at(48, -3)).precip, lee = ridge.at(...at(48, 6)).precip;
    const leeFlat = flat.at(...at(48, 6)).precip;
    expect(windward).toBeGreaterThan(1.6 * lee);
    expect(lee).toBeLessThan(0.8 * leeFlat);
    // In the trades the wind comes from the east: there the shadow is to the west.
    const tWind = ridge.at(...at(15, 3)).precip, tLee = ridge.at(...at(15, -6)).precip;
    expect(tWind).toBeGreaterThan(1.3 * tLee);
  });

  it('is wet under the ITCZ and dry at the subtropical highs inland', () => {
    const itcz = flat.at(...at(2, -50)), horse = flat.at(...at(25, 30));
    expect(itcz.precip).toBeGreaterThan(1150); // a flat interior 1,000 km from the sea: the Congo basin gets about 1,500 mm
    expect(flat.at(...at(0, 150)).precip).toBeGreaterThan(1900);
    expect(horse.precip).toBeLessThan(450);
    expect(horse.dry).toBeGreaterThanOrEqual(8);
    expect(itcz.dry).toBeLessThanOrEqual(2);
  });

  it('has a dry season on the ITCZ’s edges, the savanna’s', () => {
    const edge = flat.at(...at(12, -20));
    expect(edge.dry).toBeGreaterThanOrEqual(3);
    expect(edge.dry).toBeLessThanOrEqual(8);
  });
});
