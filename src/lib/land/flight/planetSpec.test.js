import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TERRAIN_VERSION, TYPE_BIOMES, planetSpecOf as specWith } from './planetSpec';
import { SEEDED_EXPANSE, WORLDS } from './planetTables';
import { ROSTER_EXTRA } from './planetSpec';
import { MOONS, ROGUES } from './fixtures/generated';
import { EXPANSE, PLANETS, lifeFor, planetSpecOf } from './fixtures/expanse.js';
import { planetField } from './field';
import { clutterKitOf } from './landmarkTables';
import { worldOf } from '../../space/world';
import { astraOf } from '../../space/astra.js';

const ROOT = fileURLToPath(new URL('../../../..', import.meta.url));
const GALAXY = 'tatooine hoth endor yavin bespin dagobah mustafar coruscant naboo kashyyyk kamino geonosis scarif nevarro mandalore lothal sorgan'.split(' ');
const SECTOR = 'gazorpazorp squanch birdworld gearworld pluto snakeplanet nuptia resort cronenberg purge'.split(' ');
const FANDOM = 'cybertron middle-earth caribbean albuquerque scranton avengers invincible c-137 earth dot-matrix'.split(' ');

describe('PLANETS', () => {
  it('lists the roster’s fifty in its order: galaxy, sector, fandom, then 13 of the Expanse', () => {
    expect(PLANETS).toHaveLength(50);
    expect(PLANETS.slice(0, 37).map((p) => p.id)).toEqual([...GALAXY, ...SECTOR, ...FANDOM]);
    expect(PLANETS.slice(37).every((p) => p.id.startsWith('e:'))).toBe(true);
    expect(PLANETS.some((p) => p.id === 'alderaan')).toBe(false);
  });

  it('has unique ids the database takes, plain rows', () => {
    expect(new Set(PLANETS.map((p) => p.id)).size).toBe(50);
    for (const p of PLANETS) {
      expect(Object.keys(p)).toEqual(['id', 'name', 'type', 'seed']);
      expect(p.id).toMatch(/^[a-z0-9:_,-]{1,64}$/);
      expect(typeof p.name).toBe('string');
      expect(Number.isFinite(p.seed)).toBe(true);
    }
  });

  it('takes the Expanse’s planets from the rows it is given, in their order', () => {
    expect(PLANETS.slice(37).map((p) => p.id)).toEqual(EXPANSE.map((r) => r.id));
    for (const p of PLANETS.slice(37)) expect(TYPE_BIOMES[p.type]).toBeTruthy();
  });
});

describe('planetSpecOf', () => {
  it('knows Hoth, Echo Base and all', () => {
    const s = planetSpecOf('hoth');
    expect(s.type).toBe('ice');
    expect(s.seed).toBe(0x48f1a2c3);
    expect(s.pois[0]).toMatchObject({ name: 'Echo Base', at: [1200, -800], r: 220, edge: 160, h: 12 });
  });

  it('gives every named world three to five biomes, each with a base, and its POIs', () => {
    for (const w of WORLDS) {
      const s = planetSpecOf(w.id, { handMade: true });
      expect(s.biomes.length, w.id).toBeGreaterThanOrEqual(3);
      expect(s.biomes.length, w.id).toBeLessThanOrEqual(5);
      for (const b of s.biomes) {
        expect(Number.isFinite(b.base), `${w.id} ${b.id}`).toBe(true);
        expect(b.at.every((v) => v >= 0 && v <= 1), `${w.id} ${b.id}`).toBe(true);
        expect(b.scatter).toBeUndefined();
      }
      expect(s.palette).toMatchObject({ low: expect.any(String), high: expect.any(String), rock: expect.any(String), accent: expect.any(String) });
    }
  });


  it('gives every world a ground look, including the seeded roster', () => {
    for (const p of PLANETS) expect(planetSpecOf(p.id).ground?.palette, p.id).toBeTruthy();
  });

  it('stands each landmark at a place the planet has, from a model the site carries', () => {
    let n = 0;
    for (const p of PLANETS) {
      const s = planetSpecOf(p.id);
      for (const l of s.landmarks) {
        n++;
        expect(s.pois.some((q) => q.id === l.at), `${p.id} ${l.id}`).toBe(true);
        for (const part of l.parts) {
          expect(existsSync(join(ROOT, 'public', part.url)), part.url).toBe(true);
          if (part.hq) expect(existsSync(join(ROOT, 'public', part.hq)), part.hq).toBe(true);
          expect(part.metres).toBeGreaterThan(0);
          expect(part.count).toBeGreaterThan(0);
        }
      }
    }
    expect(n).toBeGreaterThanOrEqual(10);
  });

  it('marks what the note marks: the pixel world stepped, the cloud deck soft, the cities blocked', () => {
    expect(planetSpecOf('dot-matrix').step).toBe(4);
    expect(planetSpecOf('bespin').soft).toBe(true);
    expect(planetSpecOf('hoth').soft).toBe(false);
    for (const id of ['invincible', 'cybertron']) expect(planetSpecOf(id).biomes.some((b) => b.relief.some((l) => l.type === 'blocks')), id).toBe(true);
    // Coruscant's city is towers standing on its floor, not bumps in it: one city to the haze, its landmarks the film-made models
    const c = planetSpecOf('coruscant');
    expect(c.biomes.some((b) => b.relief.some((l) => l.type === 'blocks' || l.type === 'mountains' || l.type === 'ridges'))).toBe(false);
    expect(c.clutter[0]).toMatchObject({ kinds: ['tower', 'slab', 'needle'], grid: 150 });
    expect(c.landmarks.map((l) => l.at)).toEqual(['senate', 'jedi-temple']);
    expect(c.hero.url).toMatch(/corutower\.glb$/);
    expect(planetSpecOf('tatooine').pits[0]).toMatchObject({ at: [2800, -1900], r: 90, depth: 40 });
  });

  it('builds an Expanse planet from its sector, with the same POIs in either case', () => {
    const id = PLANETS[40].id;
    const s = planetSpecOf(id);
    expect(s.id).toBe(id);
    expect(s.biomes.length).toBeGreaterThan(0);
    expect(s.pois.length).toBeGreaterThan(0);
    expect(s.pois).toEqual(planetSpecOf(id.toUpperCase()).pois);
    expect(planetSpecOf(id.toUpperCase())).toEqual(s);
    expect(planetSpecOf(PLANETS[40].id)).toEqual(planetSpecOf(PLANETS[40].id));
  });

  it('scatters a planet’s craters from its own seed', () => {
    const a = planetSpecOf('tatooine').biomes.find((x) => x.id === 'wastes').relief;
    expect(a.filter((l) => l.type === 'island').length).toBe(14);
    expect(planetSpecOf('tatooine').biomes).toEqual(planetSpecOf('tatooine').biomes);
  });

  it('knows the named worlds and Astra addresses without making an Expanse sector', () => {
    expect(specWith('hoth')).toEqual(planetSpecOf('hoth'));
    expect(specWith(PLANETS[40].id)).toEqual(planetSpecOf(PLANETS[40].id));
    expect(specWith(PLANETS[40].id, { expanse: (id) => EXPANSE.find((r) => r.id === id) })).toEqual(planetSpecOf(PLANETS[40].id));
  });

  it('refuses what it does not know', () => {
    for (const id of ['nowhere', 'alderaan', 'e:1,0:9999:0', 'u1:mw:44:99', 'e:x', '', undefined]) expect(planetSpecOf(id)).toBeNull();
  });

  it('gives the cartoon worlds rounder hills or warped, ping-pong plateaus', () => {
    for (const id of ['squanch', 'gearworld']) expect(planetSpecOf(id).biomes.some((x) => x.relief.some((l) => l.type === 'fnl' && l.noise.fractal === 'pingpong' && l.noise.warp === 600)), id).toBe(true);
    expect(planetSpecOf('birdworld').biomes[0].relief[0]).toMatchObject({ type: 'hills', gain: 0.4, octaves: 3 });
  });
});

// Each planet's ground, as the field is given it, hashed (FNV-1a over the
// specs' JSON): what a built thing stands on. A change to the tables, a
// seed, a biome or a POI moves the hash, and this fails until
// TERRAIN_VERSION is bumped and the new hash written beside it, so a turret
// built on the old ground is put back on the new (the shared world's
// buildRules.js) rather than left floating. (GROUND gains a line a version.)
// (3: the generated planets' ground, which this hash does not read: the fifty's is as it was)
// (4: the generated planets' biomes and climate their own; the fifty's ground as version 2's)
// (5: Astra's generated relief. The seeded thirteen keep the same plane as well.)
// (9: Astra's relief and dunes switched on. The hash reads it through one place: a generated world's places are
// seated on gentle ground of the new field, and e:1,0:2:1's wreck moves a few metres. No field of the fifty moved.)
// (10: a generated planet turned to its star charted round its lit face: e:1,0:0:1 and e:1,0:0:2, and their aliases, move
// their spot and places. No field of the fifty moved.)
// (12: Astra's switches on: plates, landforms and drainage move the generated worlds' ground,
// and their places are seated again on it. 11 was held for #2988. No field of the fifty moved.)
// (13: the evening's switches on too, dunefields, lavafields and true-ground, with the drylands' gullies and yardangs
// and the ground fields landed with them: the owner's "nothing should be switched off")
// (14: gullies on, the owner's decision of 2026-12-17: the generated worlds' ground cut only where it falls)
// (15: glaciers, icefalls and moraines on ice worlds by the ground's slope; only ice worlds' heights move)
// (16: Coruscant's places at the planet's true size: the Senate's ground 1,250 m round, the Temple 6 km north)
const GROUND = { 1: '3ae3a7e7', 2: 'af2cf901', 3: 'af2cf901', 4: 'af2cf901', 5: 'af2cf901', 6: 'af2cf901', 7: '31346cfc', 8: '1b00facc', 9: '39b42a72', 10: '2b85c6ec', 12: 'f6cec817', 13: '149553b5', 14: 'cd09aabd', 15: 'cd09aabd', 16: '00000000' };
function groundHash() {
  let h = 0x811c9dc5;
  const text = JSON.stringify(PLANETS.map(({ id }) => planetSpecOf(id, { handMade: true })).map(({ id, seed, type, climate, biomes, pois, pits, step, soft }) => ({ id, seed, type, climate, biomes, pois, pits, step, soft })));
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}

// lib knows no page (docs/health/RULES.md): the tables are given the Expanse,
// they never reach up for it
describe('the pure layer', () => {
  it('imports nothing from a component or a page', () => {
    const dir = fileURLToPath(new URL('.', import.meta.url));
    for (const f of [...readdirSync(dir).filter((f) => f.endsWith('.js') && !f.endsWith('.test.js')), ...readdirSync(join(dir, 'fixtures')).filter((f) => f.endsWith('.js')).map((f) => `fixtures/${f}`)]) {
      const imports = readFileSync(join(dir, f), 'utf8').match(/^\s*(?:import|export)\b[^'"]*?from\s*['"][^'"]+['"]/gm) ?? [];
      for (const line of imports) expect(line, f).not.toMatch(/components\/|pages\//);
    }
  });
});

describe('TERRAIN_VERSION', () => {
  it('is bumped whenever a planet’s ground changes', () => {
    expect(Number.isInteger(TERRAIN_VERSION) && TERRAIN_VERSION >= 1).toBe(true);
    expect(groundHash(), `the ground changed: bump TERRAIN_VERSION and add GROUND[${TERRAIN_VERSION + 1}]`).toBe(GROUND[TERRAIN_VERSION]);
  });
});

// Measured on the 37 authored worlds before routing the thirteen seeded
// worlds through the spherical generator. Includes five ground samples,
// the original fields, life and clutter kits for each handcrafted map.
// (Measured again, 081c4df7 before, when the row `cronenberg` took its atlas
// name, Earth C-137: its one changed field; no ground, life or kit moved.)
// (Measured again, a61f7815 before, when Hoth's ground palette was made near-white for its
// snow, PR #2947: low, high, accent and deep in its ground's palette; no field, life or kit moved.)
// (And again, 639e9d0d before, 2026-12-16, at the owner's word, "coruscant at night": Coruscant's two sky colours
// moved, dusk's to night's, and its places and their landmarks to the planet's true size)
const ROSTER_LOCK = 'c3038b6a';
const ROSTER_KEYS = ['id', 'name', 'seed', 'type', 'climate', 'biomes', 'pois', 'pits', 'palette', 'clutter', 'step', 'soft', 'ground', 'water', 'fog', 'landmarks', 'hero'];
const ROSTER_POINTS = [[0, 0], [1234.5, -987.25], [-15000, 8000], [30000, 30000], [-4321, -27000]];
function rosterHash() {
  const text = JSON.stringify(WORLDS.map(({ id }) => {
    const s = planetSpecOf(id, { handMade: true });
    const f = planetField(s);
    // (a landmark's part marked `added` is an addition among what stood there, 2026-12-15: the lock is taken without
    // it, so it still holds every authored world exactly as it was measured; that the rest keeps its place is held
    // in components/expanse/flight/module.test.js. A part may also name its ultra cut, the same model's file with its
    // own maps at their own size, 2026-12-15: that name is left out here too)
    const held = (k) => (k === 'landmarks' ? (s.landmarks ?? []).map((l) => ({ ...l, parts: l.parts.filter((p) => !p.added).map((p) => Object.fromEntries(Object.entries(p).filter(([key]) => key !== 'ultra'))) })) : (s[k] ?? null));
    return [ROSTER_KEYS.map(held), ROSTER_POINTS.map(([x, z]) => f.heightAt(x, z).toFixed(4)), lifeFor(s), clutterKitOf(s)];
  }));
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}

describe('the roster', () => {
  it('preserves every authored world’s fields, ground, life and kits', () => {
    expect(rosterHash()).toBe(ROSTER_LOCK);
  });
});

describe('ids, moons and the build flag', () => {
  it('reads an Expanse id in either case and with its height written, to one canonical id', () => {
    const s = planetSpecOf('e:1,0:0:1');
    expect(planetSpecOf('E:1,0:0:1')).toEqual(s);
    expect(planetSpecOf('e:1,0,0:0:1')).toEqual(s);
    expect(s.id).toBe('e:1,0:0:1');
  });

  it('refuses what isn’t a planet or a moon, and never throws', () => {
    for (const id of ['e:1,0', 'e:1,0:0', 'e:1,0:w1', 'e:1,0:0:1:', 'e:1,0:0:1x', ' e:1,0:0:1', 'e:1,0:0:-1', 'e:1,0:0:1:9', 'u1:mw:2049:1:9', null, 42]) expect(planetSpecOf(id), String(id)).toBeNull();
  });

  it('flies a rogue world from its row: a rocky one round, a gas one its deck, never built on', () => {
    const [rock, gas] = ROGUES;
    expect(specWith(rock.id, { expanse: ROGUES })).toMatchObject({ id: rock.id, name: 'Raalax', type: 'rock', kind: 'planet', parent: null, buildable: false, soft: false, round: { radius: 60000 } });
    expect(specWith(rock.id.toUpperCase(), { expanse: ROGUES })).toEqual(specWith(rock.id, { expanse: ROGUES }));
    expect(specWith(gas.id, { expanse: ROGUES })).toMatchObject({ id: gas.id, type: 'gas', soft: true, round: null });
  });

  it('still refuses a wonder id that isn’t a rogue', () => {
    expect(planetSpecOf('e:1,0:w1')).toBeNull();
    // (a wonder's row that doesn't say it's a rogue, or a rogue's row that isn't asked for)
    const [rock] = ROGUES;
    const posing = { ...rock, rogue: undefined };
    expect(specWith(rock.id, { expanse: [posing] })).toBeNull();
    expect(specWith(rock.id, { expanse: () => ({ ...MOONS[0], id: rock.id }) })).toBeNull();
    expect(specWith('e:1,0:w72', { expanse: ROGUES })).toBeNull();
  });

  it('lists the thirteen seeded Expanse planets as the roster’s last thirteen', () => {
    expect(SEEDED_EXPANSE.map(([id]) => id)).toEqual(EXPANSE.map((r) => r.id));
  });

  it('generates an individual surface or a coloured cloud deck for every seeded roster world', () => {
    expect(TERRAIN_VERSION).toBeGreaterThanOrEqual(8);
    const looks = new Set();
    let solids = 0;
    for (const row of EXPANSE) {
      const s = planetSpecOf(row.id);
      expect(s.astra).toEqual(astraOf(row));
      expect(s).toMatchObject({ id: row.id, buildable: true, kind: 'planet' });
      expect(s.sky.cloudColour).toMatch(/^#[0-9a-f]{6}$/i);
      expect(s.weather).toBeTruthy();
      expect(s.seed).toBe(PLANETS.find(p => p.id === row.id).seed);
      looks.add(JSON.stringify([s.character, s.ground.palette, s.sky]));
      if (s.soft) {
        expect(row.type).toBe('gas');
        expect(s.round).toBeNull();
      } else {
        solids++;
        expect(s.character.kind).toBeTruthy();
        expect(s.round.radius).toBeGreaterThan(0);
        expect(Math.hypot(...s.round.at)).toBeCloseTo(1);
      }
    }
    expect(solids).toBe(10);
    expect(looks.size).toBe(10); // three old indices wrap onto the first three worlds
    for (const { id } of WORLDS) expect(planetSpecOf(id, { handMade: true }).astra).toBeUndefined();
  });

  it('keeps the same buildable addresses and the authored world defaults', () => {
    for (const { id } of PLANETS) expect(planetSpecOf(id).buildable, id).toBe(true);
    for (const { id } of WORLDS) expect(planetSpecOf(id, { handMade: true }), id).toMatchObject(ROSTER_EXTRA);
  });

  it('resolves a moon and preserves the original address of a moon wrapped onto its planet', () => {
    const moon = planetSpecOf('e:1,0:0:3:0');
    expect(moon).toMatchObject({ kind: 'moon', parent: worldOf('e:1,0:0:3').id, buildable: false });
    const wrapped = planetSpecOf('E:1,0:0:1:8');
    expect(wrapped).toMatchObject({ id: 'e:1,0:0:1:8', address: worldOf('e:1,0:0:1').id, kind: 'planet', buildable: false });
  });
});
