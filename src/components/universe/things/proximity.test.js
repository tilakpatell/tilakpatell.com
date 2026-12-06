import { describe, expect, it } from 'vitest';
import { orbitAt } from '../../expanse/shared/gen';
import { planetSystemsNear, withinPlanetRange, withinCometRange } from './proximity';

describe('broad flight interaction bounds', () => {
  it('includes a tilted orbit and the full interaction distance at every phase', () => {
    const centre = [1000, -2000, 3000];
    const planet = { at: [1010, -1980, 3050], centre, radius: 10, revs: 1 };
    const system = { at: centre, planets: [planet] };
    for (const t of [0, 25000, 56000]) {
      const at = orbitAt(planet, t);
      expect(withinPlanetRange(system, [at[0] + 469, at[1], at[2]])).toBe(true);
    }
    expect(withinPlanetRange(system, [2000, -2000, 3000])).toBe(false);
  });

  it('keeps interactions that cross a streamed sector’s boundary', () => {
    const planet = { at: [180900, 100, 0], radius: 50 };
    const system = { at: [179900, 100, 0], planets: [planet] };
    const sector = { origin: [120000, 0, 0], systems: [system] };
    expect(planetSystemsNear(sector, [181500, 100, 0])).toEqual([system]);
    expect(planetSystemsNear(sector, [0, 0, 0])).toEqual([]);
  });

  it('keeps older stationary planets with no system position eligible', () => {
    expect(withinPlanetRange({ planets: [{ at: [3, 0, 0], radius: 1 }] }, [3, 1, 0])).toBe(true);
  });

  it('includes the far edge of a comet’s tail even at aphelion', () => {
    const row = { star: [0, 0, 0], extent: 500, size: 20, tail: 6 };
    expect(withinCometRange(row, [619, 79, 0])).toBe(true);
    expect(withinCometRange(row, [1000, 0, 0])).toBe(false);
    expect(withinCometRange({ ...row, extent: undefined }, [1000, 0, 0])).toBe(true);
  });
});
