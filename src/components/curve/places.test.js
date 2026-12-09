import { describe, expect, it } from 'vitest';
import { MOONS } from '../universe/universes';
import { POSITIONS, SECTORS } from '../universe/layout';
import { CURVE_EDGE, PLACES, SUN, placeById, startOf } from './places';
import { curveSpace } from './space';

describe('the Curve’s places', () => {
  it('holds the Citadel and the ten worlds', () => {
    expect(PLACES).toHaveLength(MOONS.length + 1);
    expect(PLACES.map((p) => p.id)).toContain('citadel');
    expect(placeById('citadel').at).toEqual([0, 0, 0]);
  });
  it('puts each world where the map does, less the sector’s origin', () => {
    const o = SECTORS.rickmorty.origin;
    for (const m of MOONS) {
      const p = placeById(m.id);
      expect(p.at).toEqual(POSITIONS[m.id].map((v, i) => v - o[i]));
      expect(p.to).toBe(m.to);
      expect(p.r).toBe(m.size);
    }
  });
  it('keeps everything inside the wall', () => {
    for (const p of [...PLACES, SUN]) expect(Math.hypot(...p.at) + p.r).toBeLessThan(CURVE_EDGE);
  });
  it('starts beside the Citadel for anything it does not know', () => {
    expect(startOf('nope').id).toBe('citadel');
    expect(startOf(undefined).id).toBe('citadel');
    expect(startOf('birdworld').id).toBe('birdworld');
  });
});

describe('the Curve’s space', () => {
  it('has every place as a goal and its edge past the wall', () => {
    const s = curveSpace();
    expect(Object.keys(s.goals).sort()).toEqual(PLACES.map((p) => p.id).sort());
    expect(s.edge).toBeGreaterThan(CURVE_EDGE);
  });
});
