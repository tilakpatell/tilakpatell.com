import { describe, expect, it } from 'vitest';
import { NEIGHBOUR_LY, RULERS_APART, SIZES, betweenSystems, metresOf, neighbourSpacing, shortBy } from './sizes';

const row = (id) => SIZES.find((r) => r.id === id);

describe('every size on the map against one ruler', () => {
  it('draws the people and the ships at their true size', () => {
    for (const id of ['person', 'xwing', 'falcon', 'destroyer']) expect(shortBy(row(id)), id).toBeCloseTo(1, 6);
    expect(metresOf(row('destroyer').u) / metresOf(row('person').u)).toBeCloseTo(1600 / 1.8, 6);
  });

  // The audit's outliers, as they stand on 2026-12-16: each line is to come to 1 (true size) as the rule is built,
  // lane by lane. A change to any of these sizes fails here until this list (and the audit) says what it is now.
  it('holds the outliers as the audit found them, until the rule closes each', () => {
    const now = Object.fromEntries(SIZES.filter((r) => r.real).map((r) => [r.id, Math.round(shortBy(r))]));
    expect(now).toEqual({ person: 1, xwing: 1, falcon: 1, destroyer: 1, moon: 1189, earth: 2000, genearth: 6616, sun: 13072, gensun: 113842 });
    // (moons drawn smaller than the ships that visit them)
    expect(row('rmmoon').u).toBeLessThan(row('destroyer').u);
  });

  it('measures the space between neighbouring systems, and scales a distance between systems by it', () => {
    const d = neighbourSpacing();
    expect(d).toBeGreaterThan(9000);
    expect(d).toBeLessThan(13000);
    expect(betweenSystems(NEIGHBOUR_LY)).toBe(d);
    expect(betweenSystems(10)).toBeCloseTo(2 * d, 6);
  });

  it('says how far apart the two rulers are', () => {
    expect(Math.round(RULERS_APART / 1e5) / 10).toBe(41.7); // (million)
  });
});
