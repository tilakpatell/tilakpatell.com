import { describe, expect, it } from 'vitest';
import { lookup } from '../../../astra/expedition.js';
import { addressOf, worldOf } from '../../../lib/space/world.js';
import { familyOf, profileOf } from '../../../lib/space/worldProfile.js';
import { moonRowOf, planetLook, planetRowOf } from '../../../lib/space/planetLook.js';
import { sectorJob, withMoons } from './job.js';
import { UNIVERSE } from './seed.js';
import { placeIn } from './space.js';
import { parseSpaceId } from '../../../lib/space/address.js';
import { REAL_SCALE, islandOf } from './astraSystems.js';
import { EARTH_R, SUNS, bodyRadius, orbitOf, starRadius, systemPlane } from '../../../lib/space/milkyway.js';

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

// Step 1 of the real-scale relayout: a system on the home system's law, behind REAL_SCALE (off)
describe('a generated system on the home system’s law (the island law)', () => {
  it('is off: the generator lays systems as it did, and every digest holds (fingerprint.test.js, links.test.js)', () => {
    expect(REAL_SCALE).toBe(false);
  });

  it('draws its star, its planets and their orbits as the Solar System’s are drawn, each at its true inclination', () => {
    const { answer } = sectorJob({ universe: UNIVERSE, sx: 1, sy: 0, sz: 0 });
    let planets = 0;
    for (const system of answer.sector.systems.slice(0, 8)) {
      const star = lookup(addressOf(system.id));
      const island = islandOf(system.id, system.seed);
      expect(island.star.size, system.id).toBeCloseTo(starRadius(star.r / 695700), 9);
      island.planets.forEach(({ p, offset }, j) => {
        const o = star.planets[j];
        expect(p.radius, p.id).toBeCloseTo(bodyRadius(o.er), 9);
        expect(p.orbit, p.id).toBeGreaterThanOrEqual(orbitOf(o.axis) - 1e-6);
        // (its height over the system's own plane, along that plane's up: milkyway.js's systemPlane)
        const over = offset[0] * island.up[0] + offset[1] * island.up[1] + offset[2] * island.up[2];
        expect(over, p.id).toBeCloseTo(p.orbit * Math.sin((o.inclination * Math.PI) / 180), 6);
        expect(Math.hypot(...offset), p.id).toBeCloseTo(p.orbit, 6);
        planets++;
      });
    }
    expect(planets).toBeGreaterThan(10);
  });

  it('closes the size audit’s generated rows: an Earth-sized planet and a Sun-like star as big as home’s', () => {
    expect(bodyRadius(1)).toBe(EARTH_R);
    // (the Sun's own row on the map, universe/layout.js's SUN.r, is starRadius(1) too)
    expect(starRadius(1)).toBeCloseTo(bodyRadius(SUNS), 9);
  });
});

describe('a generated system’s own plane', () => {
  it('points its north every way, as real systems’ do, and the same way every time', () => {
    const ups = Array.from({ length: 4000 }, (_, i) => systemPlane(i * 7919 + 13).up);
    for (const u of ups) expect(Math.hypot(...u)).toBeCloseTo(1, 12);
    // (uniform on the sphere: the mean of each component near 0, of its square near a third)
    for (const k of [0, 1, 2]) {
      expect(Math.abs(ups.reduce((a, u) => a + u[k], 0) / ups.length)).toBeLessThan(0.05);
      expect(ups.reduce((a, u) => a + u[k] ** 2, 0) / ups.length).toBeCloseTo(1 / 3, 1);
    }
    expect(systemPlane(42).up).toEqual(systemPlane(42).up);
    expect(systemPlane(2n ** 40n + 5n).up).toEqual(systemPlane(2n ** 40n + 5n).up);
  });

  it('turns a vector laid with the plane’s north up onto the map, keeping its length and its height over the plane', () => {
    const plane = systemPlane(1234567);
    const v = [3, 2, -5];
    const m = plane.toMap(v);
    expect(Math.hypot(...m)).toBeCloseTo(Math.hypot(...v), 12);
    expect(m[0] * plane.up[0] + m[1] * plane.up[1] + m[2] * plane.up[2]).toBeCloseTo(2, 12);
  });
});
