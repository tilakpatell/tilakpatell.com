// (the switched-on state: Astra's worlds, lib/space/astraWorlds.js, mocked on for this file)
import { vi } from 'vitest';
vi.mock('../../../lib/space/astraWorlds.js', () => ({ ASTRA_WORLDS: true }));

import { describe, expect, it } from 'vitest';
import { FAMILIES, systemAtNumber } from '../../../lib/space/families';
import { sectorAt, sectorKey } from '../../../lib/space/address';
import { systemOf, WONDERS } from '../../universe/shared/space';
import { UNIVERSE, universeOf } from './seed';
import { fullSector, placeOf } from './space';
import { extentOf } from './extent';
import { planetsOf } from './systems';
import { withMoons, sectorJob } from './job';

describe('seeded systems containing a named planet', () => {
  it('substitutes exactly one generated slot in each star’s system, in the shared universe and in pockets', () => {
    for (const seed of [UNIVERSE, universeOf('marble')]) {
      const sectors = new Map();
      for (const f of FAMILIES) {
        const star = WONDERS.find((w) => w.id === f.sun);
        const cell = sectorAt(...star.at);
        expect(sectorKey(...cell)).toBe(f.sector);
        if (!sectors.has(f.sector)) sectors.set(f.sector, fullSector(seed, ...cell, { things: false }));
        const sector = sectors.get(f.sector);
        const sys = systemAtNumber(sector, f.i);
        expect(sys?.id, f.sun).toBe(f.id);
        // (as many as the family is generated as, Astra's planets wrapped round: families.js asks planetsOf for that count)
        const planets = planetsOf(sys.id, sys.seed, sys.at, sys.star, sys.culture, { astra: true, count: f.count });
        expect(planets).toHaveLength(f.count);
        expect(sys.planets.map((p) => p.id)).toEqual(planets.slice(0, -1).map((p) => p.id));
        expect(sys.at).toEqual(star.at);
        // (Halcyon's named world was Earth, which is home now: its system keeps its inner worlds and replaces nothing)
        if (!f.world) {
          expect(sys.replacement).toBeNull();
          continue;
        }
        expect(sys.replacement).toMatchObject({ id: f.world, slot: planets.at(-1).id, orbit: systemOf(f.world).ring.r });
        expect(systemOf(f.world).star).toEqual(star.id);
        for (const p of sys.planets) expect(p.orbit + extentOf(p)).toBeLessThan(sys.replacement.orbit - 500);
      }
    }
  });

  it('retains the same family through the worker, destination lookup and a fresh pocket', () => {
    const f = FAMILIES[0];
    const { answer } = sectorJob({ universe: UNIVERSE, sx: 2, sy: 0, sz: -1 });
    const sys = systemAtNumber(withMoons(answer.sector), f.i);
    expect(placeOf(UNIVERSE, sys.replacement.slot)).toBeNull();
    const id = f.slots[0].id;
    expect(placeOf(UNIVERSE, id).row).toEqual(sys.planets[0]);
    expect(placeOf(universeOf('marble'), id).row.seed).not.toBe(sys.planets[0].seed);
  });
});
