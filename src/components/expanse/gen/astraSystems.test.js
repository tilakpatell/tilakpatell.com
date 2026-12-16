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

describe('a planet’s colour, read when it is first asked for', () => {
  const unread = (p) => Boolean(Object.getOwnPropertyDescriptor(p, 'color')?.get);

  it('is made with no world behind it, and is Astra’s tint the moment it is read', async () => {
    const { fullSector } = await import('./space.js');
    const { lookup } = await import('../../../astra/expedition.js');
    const { UNIVERSE } = await import('./seed.js');
    const sector = fullSector(UNIVERSE, 31, 0, 2);
    const planets = sector.systems.filter((s) => s.address).flatMap((s) => s.planets);
    expect(planets.length).toBeGreaterThan(500);
    // (a whole sector laid out, its stations, belts and things placed, and no planet's colour asked for)
    expect(planets.every(unread)).toBe(true);
    for (const p of planets.slice(0, 40)) {
      const tint = '#' + lookup(p.address).tint.toString(16).padStart(6, '0');
      expect(p.color).toBe(tint);
      expect(unread(p)).toBe(false);
      expect({ ...p }.color).toBe(tint);
    }
  });

  it('crosses the worker’s wire as a row with no colour on it and is read on the other side', async () => {
    const { sectorJob, withMoons } = await import('./job.js');
    const { UNIVERSE } = await import('./seed.js');
    const { sector } = sectorJob({ key: 'k', universe: UNIVERSE, sx: 32, sy: 0, sz: 2 }).answer;
    const sent = sector.systems.find((s) => s.address).planets[0];
    expect('color' in sent).toBe(false);
    const got = withMoons(structuredClone(sector)).systems.find((s) => s.address).planets[0];
    expect(unread(got)).toBe(true);
    expect(got.color).toMatch(/^#[0-9a-f]{6}$/);
  });
});
