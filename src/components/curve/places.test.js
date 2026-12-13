import { describe, expect, it } from 'vitest';
import { MOONS } from '../universe/universes';
import { LAID, SECTORS } from '../universe/layout';
import { CURVE_EDGE, OLD_POCKET, PLACES, SUN, crashPlace, inOldPocket, placeById, startOf } from './places';
import { curveSpace } from './space';

describe('the Curve’s places', () => {
  it('holds the Citadel and the ten worlds', () => {
    expect(PLACES).toHaveLength(MOONS.length + 1);
    expect(PLACES.map((p) => p.id)).toContain('citadel');
    expect(placeById('citadel').at).toEqual([0, 0, 0]);
  });
  it('puts each world where the map laid it in its old pocket, less the pocket’s origin, to a tenth', () => {
    // (the Curve's own numbers; while the map still has the pocket, they're its)
    const o = SECTORS.rickmorty.origin;
    expect(OLD_POCKET).toEqual(o);
    expect(CURVE_EDGE).toBe(SECTORS.rickmorty.edge);
    for (const m of MOONS) {
      const p = placeById(m.id);
      p.at.forEach((v, i) => expect(Math.abs(v - (LAID[m.id][i] - o[i])), m.id).toBeLessThanOrEqual(0.05 + 1e-9));
      expect(p.to).toBe(m.to);
      expect(p.r).toBe(m.size);
    }
  });
  it('lands only on a hard impact with a destination', () => {
    expect(crashPlace([{ type: 'bump', id: 'pluto' }])).toBeNull();
    expect(crashPlace([{ type: 'crash', id: 'sun' }])).toBeNull();
    expect(crashPlace([{ type: 'crash', id: 'pluto' }])?.to).toBe('/c-137/pluto');
    expect(crashPlace([{ type: 'crash', id: 'citadel' }])?.to).toBe('/c-137/citadel');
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

describe('coming in from the map', () => {
  it('names the place nearest where the ship came out in the pocket', async () => {
    const { entryFrom } = await import('./places');
    const o = OLD_POCKET;
    const bird = LAID.birdworld;
    expect(entryFrom({ x: bird[0] + 30, y: bird[1], z: bird[2] })).toBe('birdworld');
    expect(entryFrom({ x: o[0], y: o[1] + 20, z: o[2] + 420 })).toBe('citadel');
    expect(entryFrom(null)).toBe('citadel');
  });
  it('knows a point in the map’s old pocket, to its wall, and nowhere else', () => {
    const [x, y, z] = OLD_POCKET;
    expect(inOldPocket({ x, y, z })).toBe(true);
    expect(inOldPocket({ x: x + CURVE_EDGE, y, z })).toBe(true);
    expect(inOldPocket({ x: x + CURVE_EDGE + 2, y, z })).toBe(false);
    expect(inOldPocket({ x: 0, y: 0, z: 0 })).toBe(false);
    expect(inOldPocket(null)).toBe(false);
  });
});
