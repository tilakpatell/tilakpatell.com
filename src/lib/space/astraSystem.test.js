import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { PC, all, catalogs } from '../../astra/catalog.js';
import { lookup } from '../../astra/expedition.js';
import { EARTH_KM, SUN_KM, astraSystem } from './astraSystem';
import { EARTH_ORBIT, EARTH_R, U, plateOf, plateOfAstra, starRadius } from './milkyway';
import { cellGalaxies } from './galaxyLattice';
import { madeGalaxy } from './starsNear';

beforeAll(async () => {
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => new Response(readFileSync(url));
  try {
    await catalogs(Object.fromEntries(['hyg', 'exoplanets', 'galaxies', 'quasars'].map((f) => [f, `public/astra/explorer/assets/${f}.bin`])));
  } finally {
    globalThis.fetch = real;
  }
});

describe('an Astra system as the map draws it', () => {
  it('reads Astra’s frame onto the map’s: Sirius where its RA and Dec put it', () => {
    const sirius = all.get('h32263');
    const astra = plateOfAstra([sirius.pos.x, sirius.pos.y, sirius.pos.z], PC);
    const pc = Math.hypot(...astra);
    expect(pc).toBeCloseTo(2.64, 1);
    const want = plateOf(101.2872, -16.7161, pc);
    expect(Math.hypot(...astra.map((v, i) => v - want[i])) / pc).toBeLessThan(0.002);
  });

  it('draws Asterin, the opening system, on the law: each body by its address, orbits outward, every moon outside its planet', () => {
    const s = astraSystem('u1:mw:0', [-150000, 0, 0]);
    expect(s.planets.map((p) => p.name)).toEqual(['Vey', 'Ossa', 'Pelara', 'Orven', 'Cyrene', 'Elan', 'Kora']);
    expect(s.id).toBe('u1:mw:0');
    s.planets.forEach((p, i) => {
      expect(lookup(p.id).id).toBe(p.id);
      expect(p.id).toBe(`u1:mw:0:${i}`);
      if (i) expect(p.orbit).toBeGreaterThan(s.planets[i - 1].orbit);
      expect(p.orbit - p.r).toBeGreaterThan(s.star.r);
      for (const m of p.moons) {
        expect(lookup(m.id).id).toBe(m.id);
        expect(m.orbit - m.r).toBeGreaterThan(p.r);
      }
    });
    // a planet at Earth's distance and Earth's size is drawn as Earth is
    const ossa = lookup('u1:mw:0:1');
    expect(s.planets[1].orbit).toBeCloseTo(EARTH_ORBIT * ossa.axis ** 0.6, 6);
    expect(s.planets[1].r).toBeCloseTo(EARTH_R * (ossa.r / EARTH_KM) ** 0.6, 6);
    expect(s.star.r).toBeCloseTo(starRadius(lookup('u1:mw:0').r / SUN_KM), 9);
    expect(s.reach).toBeGreaterThan(s.planets.at(-1).orbit);
    // and stands where Astra puts it, parsecs times U from the Sun
    expect(Math.hypot(...s.at.map((v, i) => v - [-150000, 0, 0][i])) / U).toBeCloseTo(Math.hypot(...s.pc), 6);
  });

  it('opens the system of a planet’s or a moon’s address, a catalogue star’s generated disc, a field star’s and a made galaxy’s', () => {
    expect(astraSystem('u1:mw:0:3:0').id).toBe('u1:mw:0');
    expect(astraSystem('h30365').planets.every((p) => p.id.startsWith('c1:h30365:'))).toBe(true);
    expect(astraSystem('s1:mw:-17:4:9:128').planets.length).toBeGreaterThan(0);
    const g = cellGalaxies([300, -40, 120])[0];
    madeGalaxy(g.id);
    const far = astraSystem(`u1:${g.id}:3`);
    expect(far.galaxy).toBe(g.id);
    expect(far.planets.length).toBeGreaterThanOrEqual(3);
    for (const id of ['nowhere', 'u1:mw:-1', 'E:1,2:3', null]) expect(astraSystem(id)).toBeNull();
  });
});
