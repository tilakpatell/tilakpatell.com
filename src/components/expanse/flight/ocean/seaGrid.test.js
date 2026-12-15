import { describe, expect, it } from 'vitest';
import { INNER, gridCoords, seaGrid } from './seaGrid';
import { OCEAN_LEVELS } from './levels';

describe('the sea’s sheet', () => {
  it('runs edge to edge, even round the eye and only ever wider further out', () => {
    for (const level of Object.values(OCEAN_LEVELS)) {
      const c = gridCoords(level.grid, level.cell, 60000);
      expect(c.length).toBe(2 * level.grid + 1);
      expect(c[0]).toBe(-30000);
      expect(c[c.length - 1]).toBe(30000);
      expect(c[level.grid]).toBe(0);
      const inner = Math.round(level.grid * INNER);
      let last = 0;
      for (let i = level.grid; i < c.length - 1; i++) {
        const step = c[i + 1] - c[i];
        if (i < level.grid + inner) expect(step).toBeCloseTo(level.cell, 3);
        expect(step).toBeGreaterThan(last * 0.98);
        last = step;
        // (mirrored about the eye)
        expect(c[2 * level.grid - i - 1]).toBeCloseTo(-c[i + 1], 2);
      }
    }
  });

  it('holds its even middle inside the reach of lifted water on every level', () => {
    for (const level of Object.values(OCEAN_LEVELS)) expect(Math.round(level.grid * INNER) * level.cell).toBeLessThan(level.reach);
  });

  it('is a plane of its size, each vertex knowing its own cell', () => {
    const level = OCEAN_LEVELS.low;
    const g = seaGrid(level, 60000);
    expect(g.parameters.width).toBe(60000);
    const n = 2 * level.grid + 1;
    expect(g.attributes.position.count).toBe(n * n);
    const cell = g.attributes.aCell;
    const mid = level.grid * n + level.grid;
    expect(g.attributes.position.getX(mid)).toBe(0);
    expect(g.attributes.position.getY(mid)).toBe(0);
    expect(cell.getX(mid)).toBeCloseTo(level.cell, 3);
    expect(cell.getX(0)).toBeGreaterThan(100 * level.cell);
    // (the first row is the far edge: +y, which the sheet turns to −z)
    expect(g.attributes.position.getY(0)).toBe(30000);
    g.dispose();
  });
});
