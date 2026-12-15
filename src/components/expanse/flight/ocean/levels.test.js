import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
import { OCEAN_LEVELS, oceanLevel } from './levels';

describe('the sea at each level', () => {
  const rows = ['low', 'mid', 'high', 'ultra'].map((t) => OCEAN_LEVELS[t]);

  it('gives every level the whole sea: waves, displaced water and a wake, none of them nought', () => {
    for (const r of rows) for (const k of ['tile', 'reach', 'cell', 'grid', 'every', 'wake']) expect(r[k]).toBeGreaterThan(0);
  });

  it('only ever grows with the level: finer tiles, a longer reach, a finer grid', () => {
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i].tile).toBe(rows[i - 1].tile * 2);
      expect(rows[i].reach).toBeGreaterThan(rows[i - 1].reach);
      expect(rows[i].cell).toBeLessThan(rows[i - 1].cell);
      expect(rows[i].grid).toBeGreaterThan(rows[i - 1].grid);
      expect(rows[i].every).toBeLessThanOrEqual(rows[i - 1].every);
    }
  });

  it('fetches the ripples’ map at a size the level can hold: a file that is there, the master on High and Ultra', () => {
    const { existsSync, statSync } = require('node:fs');
    const sizes = rows.map((r) => {
      expect(existsSync(`public${r.detail}`), r.detail).toBe(true);
      return statSync(`public${r.detail}`).size;
    });
    expect(sizes[0]).toBeLessThan(sizes[1]);
    expect(sizes[1]).toBeLessThan(sizes[2]);
    expect(rows[2].detail).toBe(rows[3].detail);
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
