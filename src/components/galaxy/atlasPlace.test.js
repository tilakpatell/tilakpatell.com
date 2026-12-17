import { describe, expect, it } from 'vitest';
import { ATLAS_WORLDS, atlasPlaceOf, atlasPlaces, squareOf } from './atlasPlace';
import { SYSTEMS, gridAt, regionAt } from './systems';
import { LANDMARKS } from './landmarks';

const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

describe('where a world of the owner’s atlas stands', () => {
  it('reads a square as the films’ grid does', () => {
    expect(squareOf('R-16')).toEqual([17, 15]);
    expect(squareOf('A-1')).toEqual([0, 0]);
    expect(squareOf('U-21')).toEqual([20, 20]);
    expect(squareOf('V-3')).toBe(null);
    expect(squareOf('')).toBe(null);
  });

  it('keeps a world the map already has where it is', () => {
    const tatooine = SYSTEMS.find((s) => s.id === 'tatooine');
    expect(atlasPlaceOf('Tatooine')).toMatchObject({ pos: tatooine.pos, how: 'kept' });
  });

  it('places every other world with a square in that square, and none with no square', () => {
    for (const [name, , grid] of ATLAS_WORLDS) {
      const p = atlasPlaceOf(name);
      if (p?.how === 'kept') continue;
      if (!squareOf(grid)) {
        expect(p, name).toBe(null);
        continue;
      }
      expect(gridAt(p.pos), name).toBe(grid);
    }
    expect(atlasPlaceOf('Nowhere')).toBe(null);
  });

  it('puts each in its region where its square allows', () => {
    const want = { 'Outer Rim': 'Outer Rim Territories' };
    const placed = [...atlasPlaces().values()].filter((p) => p.how === 'placed');
    expect(placed.length).toBeGreaterThanOrEqual(20);
    const byName = new Map(ATLAS_WORLDS.map(([name, region]) => [name, region]));
    for (const p of placed) {
      const region = byName.get(p.name);
      if (region !== 'Hutt Space') expect(regionAt(p.pos), p.name).toBe(want[region] ?? region);
    }
  });

  it('stacks nothing: no placed world on another, on a system or in a landmark', () => {
    const all = [...atlasPlaces().values()];
    const placed = all.filter((p) => p.how !== 'kept');
    for (const p of placed) {
      for (const q of all) if (q !== p) expect(near(p.pos, q.pos), `${p.name} by ${q.name}`).toBeGreaterThan(0.06);
      for (const s of SYSTEMS) expect(near(p.pos, s.pos), `${p.name} by ${s.id}`).toBeGreaterThan(0.06);
      for (const l of LANDMARKS) expect(near(p.pos, l.pos), `${p.name} in ${l.id}`).toBeGreaterThan(l.r);
    }
  });

  it('is the same answer every time, in any order asked', () => {
    const a = atlasPlaceOf('Ferrix');
    expect(atlasPlaceOf('Morlana One').pos).not.toEqual(a.pos);
    expect(atlasPlaceOf('Ferrix')).toBe(a);
  });
});
