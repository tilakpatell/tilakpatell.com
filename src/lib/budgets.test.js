import { describe, expect, it } from 'vitest';
import { BUDGET_ROWS, COLUMNS, budget } from './budgets';
import { LEVELS } from './device';

describe('how much each quality level draws', () => {
  it('has a row for every level, and every column in each', () => {
    expect(Object.keys(BUDGET_ROWS)).toEqual(LEVELS);
    for (const level of LEVELS) for (const col of COLUMNS) expect(BUDGET_ROWS[level], `${level}.${col}`).toHaveProperty(col);
  });

  it('holds the spec’s numbers', () => {
    expect(LEVELS.map((l) => budget(l).tris)).toEqual([0.8e6, 1.5e6, Infinity, Infinity]);
    expect(LEVELS.map((l) => budget(l).calls)).toEqual([350, 500, Infinity, Infinity]);
    expect(LEVELS.map((l) => budget(l).modelsMB)).toEqual([20, 40, Infinity, Infinity]);
    expect(LEVELS.map((l) => budget(l).props)).toEqual([0.5, 0.75, 1, 1.5]);
    expect(LEVELS.map((l) => budget(l).lod1)).toEqual([true, true, true, false]);
    expect(LEVELS.map((l) => budget(l).grass)).toEqual([0.25, 0.5, 1, 2]);
    expect(LEVELS.map((l) => budget(l).terrain)).toEqual([0.5, 0.75, 1, 2]);
    expect(LEVELS.map((l) => budget(l).cut)).toEqual(['.lo', '', '.hq', '.ultra']);
    expect(LEVELS.map((l) => budget(l).water)).toEqual([0.5, 0.75, 1, 2]);
    expect(LEVELS.map((l) => budget(l).near)).toEqual([30, 45, 70, 110]);
    expect(LEVELS.map((l) => budget(l).mid)).toEqual([90, 140, 220, 400]);
    // (no level leaves a thing out: Low has a quarter of Mid's leaves, not none)
    expect(LEVELS.map((l) => budget(l).leaves)).toEqual([64, 256, 1024, 2048]);
    expect(LEVELS.map((l) => budget(l).far)).toEqual([500, 650, 900, 1200]);
    // (lane N4: the boot slice's bytes and a visit's, in megabytes)
    expect(LEVELS.map((l) => budget(l).bootMB)).toEqual([3, 6, 12, 12]);
    expect(LEVELS.map((l) => budget(l).visitMB)).toEqual([40, 120, Infinity, Infinity]);
  });

  it('lets a visit pull more than its boot slice, on every level', () => {
    for (const level of LEVELS) expect(budget(level).visitMB, level).toBeGreaterThan(budget(level).bootMB);
  });

  it('has fifteen columns, the kit’s four last', () => {
    expect(COLUMNS.length).toBe(15);
    expect(COLUMNS.slice(-4)).toEqual(['near', 'mid', 'leaves', 'far']);
  });

  it('draws a wood further than a kit model’s far stand-in reaches by itself', () => {
    for (const level of LEVELS) expect(budget(level).far, level).toBeGreaterThan(2 * budget(level).mid);
  });

  it('ends a kit model’s full band before its LOD1 band', () => {
    for (const level of LEVELS) expect(budget(level).near, level).toBeLessThan(budget(level).mid);
  });

  it('puts no ceiling on high or ultra, and keeps one on low and mid', () => {
    for (const col of ['tris', 'calls', 'modelsMB', 'visitMB']) {
      for (const level of ['high', 'ultra']) expect(budget(level)[col], `${level}.${col}`).toBe(Infinity);
      for (const level of ['low', 'mid']) expect(Number.isFinite(budget(level)[col]), `${level}.${col}`).toBe(true);
    }
  });

  it('rises from low to ultra in every number', () => {
    // (but the boot slice, the same nine cells and the same grid on high and ultra: its bytes hold there)
    const holds = { bootMB: ['ultra'], tris: ['ultra'], calls: ['ultra'], modelsMB: ['ultra'], visitMB: ['ultra'] }; // (no ceiling on either)
    for (const col of COLUMNS) {
      const values = LEVELS.map((l) => budget(l)[col]);
      if (typeof values[0] !== 'number') continue;
      for (let i = 1; i < values.length; i++) {
        if (holds[col]?.includes(LEVELS[i])) expect(values[i], `${col} at ${LEVELS[i]}`).toBe(values[i - 1]);
        else expect(values[i], `${col} at ${LEVELS[i]}`).toBeGreaterThan(values[i - 1]);
      }
    }
  });

  it('reads an unknown level as high', () => {
    expect(budget('max')).toBe(BUDGET_ROWS.high);
    expect(budget()).toBe(BUDGET_ROWS.high);
  });

  it('keeps its rows from being changed by a reader', () => {
    expect(Object.isFrozen(budget('high'))).toBe(true);
  });
});
