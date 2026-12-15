// (the switched-on state: Astra's worlds, lib/space/astraWorlds.js, mocked on for this file)
import { vi } from 'vitest';
vi.mock('../../space/astraWorlds.js', () => ({ ASTRA_WORLDS: true }));

import { describe, expect, it } from 'vitest';
import { TERRAIN_VERSION, planetSpecOf as specWith } from './planetSpec';
import { WORLDS } from './planetTables';
import { ROGUES } from './fixtures/generated';
import { EXPANSE, PLANETS, planetSpecOf } from './fixtures/expanse.js';
import { planetField } from './field';
import { profileOf } from './astraSpec';
import { rogueOfOld } from '../../space/oldIds';
import { addressOf, landsOn, worldOf } from '../../space/world';

// planetSpec.test.js's tests that read a generated planet, restated for Astra's worlds: a generated id is the
// world Astra makes at its address (./astraSpec.js), with or without a row lent. What reads a named world alone
// is the same in both states and stays in planetSpec.test.js.

describe('planetSpecOf', () => {
  it('builds an Expanse planet from its sector, with the same POIs in either case', () => {
    const id = PLANETS[40].id;
    const s = planetSpecOf(id);
    expect(s.id).toBe(id);
    // (Astra's world at the id's address, on Astra's own ground, its places round the spot: Astra draws its own
    // cover, so the spec names none of the site's biomes)
    expect(s.address).toBe(worldOf(id).id);
    expect(s.hosted).toBeTruthy();
    expect(s.pois.length).toBeGreaterThan(0);
    expect(s.pois).toEqual(planetSpecOf(id.toUpperCase()).pois);
    expect(planetSpecOf(id.toUpperCase())).toEqual(s);
    expect(planetSpecOf(PLANETS[40].id)).toEqual(planetSpecOf(PLANETS[40].id));
  });

  it('knows the named worlds with no Expanse, and an Expanse planet is Astra’s world with or without one', () => {
    expect(specWith('hoth')).toEqual(planetSpecOf('hoth'));
    // (no row is asked for: the world is at the address the id maps to)
    expect(specWith(PLANETS[40].id)).toEqual(planetSpecOf(PLANETS[40].id));
    expect(specWith(PLANETS[40].id).address).toBe(addressOf(PLANETS[40].id));
    expect(specWith(PLANETS[40].id, { expanse: (id) => EXPANSE.find((r) => r.id === id) })).toEqual(planetSpecOf(PLANETS[40].id));
  });

  it('refuses what it does not know', () => {
    // (no named world; a system number past the 1,024 an old id may have; a malformed id; no string; an Astra
    // address past what its system holds, and a system's, which is no world)
    for (const id of ['nowhere', 'alderaan', 'e:1,0:1024:0', 'e:x', '', undefined, 'u1:mw:42:99', 'u1:mw:42:0:99', 'u1:mw:42']) expect(planetSpecOf(id), String(id)).toBeNull();
    for (const id of ['nowhere', 'alderaan', 'e:1,0:1024:0', 'e:x', '', undefined]) expect(addressOf(id), String(id)).toBeNull();
    // (every old place under that is a world, lent a row or not: the two the site's own generator refused)
    for (const id of ['e:1,0:99:0', 'e:0,0:0:0']) expect(planetSpecOf(id), id).toMatchObject({ id, address: worldOf(id).id });
  });
});

// Each planet's ground, hashed as planetSpec.test.js hashes it (FNV-1a over the specs' JSON), with what a generated
// planet's ground is made of now beside it: Astra's world under it (`hosted`: its kind, seed, radius and climate), the
// spot it is charted round, and Astra's own height at three points, to the millimetre, so a change to Astra's ground
// moves the hash as a change to the tables does. Version 8 is the switched-on ground: a thing built on version 7's
// (the site's own generator's) is put back on it.
const GROUND = { 8: '41ae603a' };
const POINTS = [[0, 0], [1234.5, -987.25], [-15000, 8000]];
function groundHash() {
  let h = 0x811c9dc5;
  const text = JSON.stringify(PLANETS.map(({ id }) => planetSpecOf(id)).map((s) => {
    const { id, seed, type, climate, biomes, pois, pits, step, soft, hosted, round } = s;
    return { id, seed, type, climate, biomes, pois, pits, step, soft, hosted: hosted ?? null, round: round ?? null, heights: hosted ? POINTS.map(([x, z]) => planetField(s).heightAt(x, z).toFixed(3)) : null };
  }));
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}

describe('TERRAIN_VERSION', () => {
  it('is bumped whenever a planet’s ground changes', () => {
    // (the site's own generator's ground was 7: with Astra's worlds on it is 8, so what was built before is known stale)
    expect(TERRAIN_VERSION).toBe(8);
    expect(groundHash(), `the ground changed: bump TERRAIN_VERSION and add GROUND[${TERRAIN_VERSION + 1}]`).toBe(GROUND[TERRAIN_VERSION]);
  });
});

describe('ids, moons and the build flag', () => {
  it('refuses what isn’t a planet or a moon, and never throws', () => {
    for (const id of ['e:1,0', 'e:1,0:0', 'e:1,0:w1', 'e:1,0:0:1:', 'e:1,0:0:1x', ' e:1,0:0:1', 'e:1,0:0:-1', null, 42]) expect(planetSpecOf(id), String(id)).toBeNull();
    // (a moon past what its planet holds is no longer nothing: a planet with no moon stands in for it, and one with
    // moons wraps round them, lib/space/world.js, so every old place is a world)
    expect(worldOf('e:1,0:0:1').moons ?? []).toHaveLength(0);
    expect(planetSpecOf('e:1,0:0:1:9')).toMatchObject({ id: 'e:1,0:0:1:9', kind: 'planet', address: worldOf('e:1,0:0:1').id });
    const moons = worldOf('e:1,0:2:0').moons.length;
    expect(moons).toBeGreaterThan(1);
    expect(planetSpecOf(`e:1,0:2:0:${moons + 1}`)).toMatchObject({ kind: 'moon', address: worldOf('e:1,0:2:0:1').id });
  });

  it('flies a rogue world from its row: one with a ground round, one without its deck, never built on', () => {
    // (Astra's lone planet for the rogue's id, lib/space/oldIds.js's rogueOfOld: the world the map's row names)
    let round = 0;
    for (const row of ROGUES) {
      const o = worldOf(row.id);
      const s = specWith(row.id, { expanse: ROGUES });
      // (the world is Astra's; its name is its row's, the one the map shows it under)
      expect(s).toMatchObject({ id: row.id, address: rogueOfOld(row.id), seed: o.seed, name: row.name, kind: 'planet', parent: null, buildable: false });
      expect(s.astra).toEqual(profileOf(o));
      expect(specWith(row.id.toUpperCase(), { expanse: ROGUES })).toEqual(s);
      if (landsOn(o)) {
        round++;
        expect(s).toMatchObject({ soft: false, round: { radius: o.r * 1000 } });
      } else expect(s).toMatchObject({ soft: true, round: null });
    }
    expect(round).toBe(1);
    // (and only from a rogue's row, as ever: planetSpec.test.js's "still refuses a wonder id that isn't a rogue")
    expect(specWith(ROGUES[0].id)).toBeNull();
  });

  it('generates an individual surface or a coloured cloud deck for every seeded roster world', () => {
    expect(TERRAIN_VERSION).toBeGreaterThanOrEqual(7);
    const looks = new Set();
    const worlds = new Set();
    let solids = 0;
    for (const row of EXPANSE) {
      const s = planetSpecOf(row.id);
      const o = worldOf(row.id);
      // (Astra's own numbers for the world at the id's address, under the names the site's profile gave them)
      expect(s.astra).toEqual(profileOf(o));
      expect(s).toMatchObject({ id: row.id, address: o.id, buildable: true, kind: 'planet' });
      expect(s.sky.cloudColour).toMatch(/^#[0-9a-f]{6}$/i);
      expect(s.weather).toBeTruthy();
      expect(s.seed).toBe(o.seed);
      worlds.add(o.id);
      looks.add(JSON.stringify([s.character, s.ground.palette, s.sky, s.hosted ?? null]));
      if (s.soft) {
        // (a world Astra gives no ground: a giant, or one under a deck)
        expect(landsOn(o)).toBe(false);
        expect(s.round).toBeNull();
      } else {
        solids++;
        expect(landsOn(o)).toBe(true);
        expect(s.character.kind).toBeTruthy();
        expect(s.round.radius).toBeGreaterThan(0);
        expect(Math.hypot(...s.round.at)).toBeCloseTo(1);
      }
    }
    expect(solids).toBe(10);
    // (each world has a look of its own. The thirteen ids open ten worlds: e:1,0:0 held seven planets and Astra's
    // system there holds four, so e:1,0:0:4, :5 and :6 wrap onto its first three)
    expect(worlds.size).toBe(10);
    expect(looks.size).toBe(worlds.size);
    for (const { id } of WORLDS) expect(planetSpecOf(id).astra).toBeUndefined();
  });

  it('lands a moon from its id: rocky as rock, icy as ice, its planet named, not to be built on', () => {
    // (Astra's moons at the old ids' addresses: no row is asked for)
    const [rocky, icy] = ['e:1,0:2:0:0', 'e:1,0:1:5:0'];
    expect(worldOf(rocky).k).toBe(0);
    expect(worldOf(icy).k).toBe(6);
    expect(specWith(rocky)).toMatchObject({ id: rocky, kind: 'moon', parent: worldOf('e:1,0:2:0').id, type: 'rock', buildable: false });
    expect(specWith(icy.toUpperCase())).toMatchObject({ id: icy, kind: 'moon', parent: worldOf('e:1,0:1:5').id, type: 'ice' });
    expect(specWith(icy.toUpperCase())).toEqual(specWith(icy));
  });
});
