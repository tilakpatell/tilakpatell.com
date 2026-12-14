import { describe, expect, it } from 'vitest';
import { OCEAN_LEVELS, oceanLevel } from './levels';

describe('the sea at each level', () => {
  const rows = ['low', 'mid', 'high', 'ultra'].map((t) => OCEAN_LEVELS[t]);

  it('gives every level the whole sea: waves, displaced water and a wake, none of them nought', () => {
    for (const r of rows) for (const k of ['tile', 'reach', 'cell', 'rings', 'every', 'wake']) expect(r[k]).toBeGreaterThan(0);
  });

  it('only ever grows with the level: finer tiles, a longer reach, a finer grid', () => {
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i].tile).toBe(rows[i - 1].tile * 2);
      expect(rows[i].reach).toBeGreaterThan(rows[i - 1].reach);
      expect(rows[i].cell).toBeLessThan(rows[i - 1].cell);
      expect(rows[i].every).toBeLessThanOrEqual(rows[i - 1].every);
    }
  });

  it('keeps tiles a power of two, so they mip', () => {
    for (const r of rows) expect(Math.log2(r.tile) % 1).toBe(0);
  });

  it('draws a touch screen a row down, and nothing below Low', () => {
    expect(oceanLevel('high', true)).toBe(OCEAN_LEVELS.mid);
    expect(oceanLevel('low', true)).toBe(OCEAN_LEVELS.low);
    expect(oceanLevel('ultra')).toBe(OCEAN_LEVELS.ultra);
    expect(oceanLevel('nonsense')).toBe(OCEAN_LEVELS.low);
  });
});
