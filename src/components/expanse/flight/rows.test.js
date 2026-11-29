import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fullSector } from '../gen/space.js';
import { UNIVERSE } from '../gen/seed.js';
import * as planets from './planets';
import { moonRowOf, rowOf, systemRowOf } from './rows';

// a planet with moons, and its system, from a sector of the generator
function withMoons(sx, sy, sz) {
  for (const s of fullSector(UNIVERSE, sx, sy, sz).systems) for (const p of s.planets) if (p.moonList?.length) return { p, s };
  return null;
}

describe('the rows the flight flies, light', () => {
  it('makes a planet’s and a moon’s row as expanseRow does', () => {
    const { p, s } = withMoons(1, 0, 0);
    expect(rowOf(p, s)).toEqual(planets.expanseRow(p.id));
    expect(moonRowOf(p, systemRowOf(s), 0)).toEqual(planets.expanseRow(p.moonList[0].id));
    expect(moonRowOf(p, systemRowOf(s), p.moonList.length)).toBeNull();
  });

  it('makes them off the middle layer too', () => {
    const { p, s } = withMoons(2, 1, -3);
    expect(rowOf(p, s)).toEqual(planets.expanseRow(p.id));
    expect(moonRowOf(p, systemRowOf(s), 0)).toEqual(planets.expanseRow(p.moonList[0].id));
  });

  it('is the moonRowOf the flight’s planets lend', () => {
    expect(planets.moonRowOf).toBe(moonRowOf);
  });

  // (the universe's page reads them through the flight's face: they must carry no generator,
  // noise or table with them)
  it('imports nothing', () => {
    const text = readFileSync(new URL('./rows.js', import.meta.url), 'utf8');
    expect(text).not.toMatch(/^\s*import\b|\bfrom\s*['"]|\bimport\s*\(/m);
  });
});
