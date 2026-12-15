import { describe, expect, it } from 'vitest';
import { lookup } from '../../../astra/expedition.js';
import { addressOf, worldOf } from '../../../lib/space/world.js';
import { familyOf, profileOf } from '../../../lib/space/worldProfile.js';
import { moonRowOf, planetLook, planetRowOf } from '../../../lib/space/planetLook.js';
import { sectorJob, withMoons } from './job.js';
import { UNIVERSE } from './seed.js';
import { placeIn } from './space.js';
import { parseSpaceId } from '../../../lib/space/address.js';

describe('Astra from the sector worker to the orbit and the ground', () => {
  it.each([[1, 0, 0], [-3, 2, 1], [2 ** 32, 23, -6]])('opens the same systems at %i, %i, %i', (sx, sy, sz) => {
    const { answer } = sectorJob({ universe: UNIVERSE, sx, sy, sz });
    const sector = withMoons(structuredClone(answer.sector));
    for (const system of sector.systems.slice(0, 6)) {
      const star = lookup(addressOf(system.id));
      expect(system.name).toBe(star.name);
      expect(system.star.class).toBe(star.spec[0]);
      expect(system.planets).toHaveLength(star.planets.length);
      for (const p of system.planets) {
        const world = worldOf(p.id);
        expect(p).toMatchObject({ address: world.id, name: world.name, type: familyOf(world), rings: world.rings });
        expect(planetLook(planetRowOf(p)).astra).toEqual(profileOf(world));
        expect(p.moonList).toHaveLength(world.moons.length);
        for (const m of p.moonList) {
          const moon = worldOf(m.id);
          expect(m).toMatchObject({ address: moon.id, name: moon.name });
          expect(planetLook(moonRowOf(m, p)).astra).toEqual(profileOf(moon));
        }
      }
    }
  });

  it('maps saved planet and moon slots to the same body flight opens', () => {
    const { answer } = sectorJob({ universe: UNIVERSE, sx: 1, sy: 0, sz: 0 });
    const sector = withMoons(answer.sector);
    for (const id of ['E:1,0:0:4', 'e:1,0:0:6:0', 'E:1,0:0:3:8']) {
      expect(placeIn(sector, parseSpaceId(id)).row.address).toBe(worldOf(id).id);
    }
    expect(placeIn(sector, parseSpaceId('E:1,0:0:99'))).toBeNull();
  });
});
