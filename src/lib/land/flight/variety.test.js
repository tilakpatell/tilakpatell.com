import { describe, expect, it } from 'vitest';
import { CHARACTERS } from './characters';
import { FAMILIES, SEA_KINDS, SLOT_JITTER, colourDistance, dominantOf, varietyOf } from '../../space/variety';
import { SEEDED_EXPANSE, TYPE_LOOK } from './planetTables';
import { SEEDED_DOMINANT } from '../../space/worldTables.js';
import { fold as sharedFold } from '../../space/hash64.js';
import { fold } from './fnl.js';
import { ROGUES, randomSystems } from './fixtures/generated';
import { SAMPLE as EXPANSE } from './fixtures/expanse.js';

const templateDominant = (type) => dominantOf(TYPE_LOOK[type].palette);

describe('the palette slots', () => {
  it('keep every slot of every family apart, jitter and all, within a family and across', () => {
    const all = Object.entries(FAMILIES).filter(([f]) => f !== 'ringed').flatMap(([f, { slots }]) => slots.map((s) => [f, s]));
    const gap = 1 + 2 * Math.hypot(SLOT_JITTER.hue / 15, SLOT_JITTER.light / 0.08);
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) expect(colourDistance(all[i][1], all[j][1]), `${all[i][0]} ${all[i][1]} · ${all[j][0]} ${all[j][1]}`).toBeGreaterThanOrEqual(gap);
    for (const { slots } of Object.values(FAMILIES)) expect(slots.length).toBeGreaterThanOrEqual(8);
  });
});

describe('varietyOf', () => {
  const systems = randomSystems(500, 1);

  it('gives every pair of siblings a hue and lightness distance of at least 1 (500 planets)', () => {
    expect(systems.flat().length).toBeGreaterThanOrEqual(500);
    for (const rows of systems) {
      const v = rows.map(varietyOf);
      for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) expect(colourDistance(v[i].dominant, v[j].dominant), `${rows[i].id} ${rows[j].id}`).toBeGreaterThanOrEqual(1);
    }
  });

  it('also separates the sample palettes of the historical thirteen within each system', () => {
    const host = (row) => row.id.slice(0, row.id.lastIndexOf(':'));
    const colours = EXPANSE.map((row) => varietyOf(row).dominant);
    for (const [i, row] of EXPANSE.entries()) {
      for (let j = 0; j < i; j++) {
        if (host(row) !== host(EXPANSE[j])) continue;
        expect(colourDistance(colours[i], colours[j]), `${row.id} · ${EXPANSE[j].id}`).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('keeps the historical template colours reserved in roster systems', () => {
    const seededIn = (sys) => SEEDED_EXPANSE.filter(([id]) => id.startsWith(`${sys}:`));
    for (const sys of ['e:1,0:1', 'e:1,0:2']) for (let j = 3; j < 7; j++) for (const type of ['rock', 'ice', 'desert', 'forest', 'lava', 'ocean', 'gas']) {
      const v = varietyOf({ id: `${sys}:${j}`, name: 'X', type, seed: String(1000n + BigInt(j)), system: { faction: null, traffic: 0, hazard: null } });
      for (const [id, t] of seededIn(sys)) expect(colourDistance(v.dominant, templateDominant(t)), `${sys}:${j} ${type} · ${id}`).toBeGreaterThanOrEqual(1);
    }
  });

  it('is the planet’s alone: the same row gives the same variety, with no sibling read', () => {
    const row = systems[3][0];
    expect(varietyOf({ ...row })).toEqual(varietyOf(row));
    expect(varietyOf.length).toBe(1);
  });

  it('keeps each type in its family', () => {
    for (const row of systems.flat()) {
      const v = varietyOf(row);
      const box = FAMILIES[v.family].slots;
      expect(box.some((s) => colourDistance(s, v.dominant) <= Math.hypot(SLOT_JITTER.hue / 15, SLOT_JITTER.light / 0.08) + 1e-9), row.id).toBe(true);
    }
  });

  it('spreads the kinds: every character, weather, POI kind and flora family shows; about one in twenty is exotic', () => {
    const v = randomSystems(2000, 2).flat().map(varietyOf);
    const seen = (f) => new Set(v.map(f).flat().filter(Boolean));
    expect([...seen((x) => x.character?.kind)].sort()).toEqual([...CHARACTERS].sort());
    for (const w of ['none', 'rain', 'snow', 'dust', 'ash', 'spores']) expect(seen((x) => x.weather.kind).has(w), w).toBe(true);
    for (const k of ['ruins', 'wreck', 'outpost', 'monolith', 'signal']) expect(seen((x) => x.poiKinds).has(k), k).toBe(true);
    for (const f of ['forest', 'temperate', 'desert', 'ice', 'ocean', 'volcanic']) expect(seen((x) => x.flora?.family).has(f), f).toBe(true);
    const share = v.filter((x) => x.exotic).length / v.length;
    expect(share).toBeGreaterThan(0.03);
    expect(share).toBeLessThan(0.07);
  });

  it('takes a moon as its family, its siblings by moon index', () => {
    const moon = (k, type) => varietyOf({ id: `e:3,-2:1:0:${k}`, name: 'M', type, seed: String(77n + BigInt(k)), parent: 'e:3,-2:1:0' });
    expect(moon(0, 'rocky').family).toBe('rock');
    expect(moon(1, 'icy').family).toBe('ice');
    expect(colourDistance(moon(0, 'rocky').dominant, moon(1, 'rocky').dominant)).toBeGreaterThanOrEqual(1);
  });

  // (a rogue world has no system and no siblings: its own id keys its slot, and it is first)
  it('gives a rogue its own colours, no sibling read', () => {
    const [rock, gas] = ROGUES;
    const v = varietyOf(rock);
    expect(v.family).toBe('rock');
    expect(v.dominant.every(Number.isFinite)).toBe(true);
    for (const k of ['palette', 'character', 'sky', 'weather', 'fauna', 'poiKinds']) expect(v[k], k).toBeTruthy();
    const off = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
    expect(FAMILIES.rock.slots.some(([h, l]) => off(h, v.dominant[0]) <= SLOT_JITTER.hue + 1e-9 && Math.abs(l - v.dominant[1]) <= SLOT_JITTER.light + 1e-9)).toBe(true);
    // (the same twice, whatever else of its sector was read between)
    const g = varietyOf(gas);
    expect(g.family).toBe('gas');
    expect(g.dominant.every(Number.isFinite)).toBe(true);
    expect(varietyOf({ ...rock })).toEqual(v);
    expect(JSON.parse(JSON.stringify(v))).toEqual(v);
  });

  // (found on claude/trusting-sagan-tda0fm, the endless universe's first branch: a slot apart is not
  // a colour apart once low and high are drawn round it and rounded to #rrggbb)
  it('keeps siblings at least 1 apart in the colours they draw (30,000 planets)', () => {
    let nearest = Infinity;
    let at = '';
    for (const rows of randomSystems(30000, 11)) {
      const drawn = rows.map((r) => {
        const v = varietyOf(r);
        return dominantOf(v.palette, v.family === 'ocean' ? v.water : null);
      });
      for (let i = 0; i < drawn.length; i++) for (let j = i + 1; j < drawn.length; j++) {
        const d = colourDistance(drawn[i], drawn[j]);
        if (d < nearest) [nearest, at] = [d, `${rows[i].id} ${rows[j].id}`];
      }
    }
    expect(nearest, at).toBeGreaterThanOrEqual(1);
  });

  it('gives a giant no exotic that needs ground: only a glow', () => {
    const giants = randomSystems(4000, 2).flat().filter((r) => r.type === 'gas' || r.type === 'ringed').map(varietyOf);
    expect(giants.length).toBeGreaterThan(500);
    for (const v of giants) expect([null, 'glowing']).toContain(v.exotic);
    expect(giants.some((v) => v.exotic === 'glowing')).toBe(true);
  });

  it('is plain data, to cross to a worker', () => {
    const v = varietyOf(systems[0][0]);
    expect(JSON.parse(JSON.stringify(v))).toEqual(v);
  });
});

describe('the shared tables the universe reads (lib/space/worldTables.js)', () => {
  it('hold each seeded type’s colour as its template wears it', () => {
    for (const [type, at] of Object.entries(SEEDED_DOMINANT)) expect(dominantOf(TYPE_LOOK[type].palette, TYPE_LOOK[type].water), type).toEqual(at);
    for (const [, type] of SEEDED_EXPANSE) expect(SEEDED_DOMINANT[type], type).toBeTruthy();
  });
  it('fold a seed as the noise does', () => {
    for (const s of [0n, 123456789012345n, -5n, 77]) expect(sharedFold(s)).toBe(fold(s));
  });
});

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const apart = (a, b) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
const seasOf = (seed, n = 40) =>
  randomSystems(800, seed)
    .flat()
    .filter((r) => r.type === 'ocean')
    .slice(0, n)
    .map((r) => [r, varietyOf(r).sea]);

describe('a world’s own sea', () => {
  it('is an ocean’s or a forest’s alone, the seed’s alone, and plain data', () => {
    const rows = randomSystems(300, 3).flat();
    for (const r of rows) {
      const { family, sea } = varietyOf(r);
      if (family === 'ocean' || family === 'forest') {
        expect(sea, r.id).not.toBeNull();
        expect(Object.keys(SEA_KINDS)).toContain(sea.kind);
        expect(sea.shallow).toMatch(/^#[0-9a-f]{6}$/);
        expect(sea.deep).toMatch(/^#[0-9a-f]{6}$/);
        expect(sea.chop).toBeGreaterThanOrEqual(0);
        expect(sea.chop).toBeLessThanOrEqual(1);
        expect(sea.rough).toBeGreaterThanOrEqual(0.04);
        expect(sea.rough).toBeLessThanOrEqual(0.3);
        expect(sea.clear).toBeGreaterThanOrEqual(0.78);
        expect(sea.clear).toBeLessThanOrEqual(0.95);
        expect(varietyOf(r).sea).toEqual(sea);
        expect(JSON.parse(JSON.stringify(sea))).toEqual(sea);
      } else expect(sea, r.id).toBeNull();
    }
  });

  it('spreads its kinds, a cold sea with caps of its own, a glassy one calm', () => {
    const seas = [7, 11, 13].flatMap((s) => seasOf(s)).map(([, sea]) => sea);
    const kinds = new Set(seas.map((s) => s.kind));
    expect([...kinds].sort()).toEqual(Object.keys(SEA_KINDS).sort());
    for (const s of seas) {
      expect(s.caps > 0, s.kind).toBe(s.kind === 'cold');
      if (s.kind === 'glassy') expect(s.chop).toBeLessThanOrEqual(0.3);
    }
  });

  it('gives no two oceans the same sea, within a kind as across them (three fixed lists of 40)', () => {
    for (const seed of [7, 11, 13]) {
      const seas = seasOf(seed);
      const within = [];
      for (let i = 0; i < seas.length; i++)
        for (let j = i + 1; j < seas.length; j++) {
          const [[ra, a], [rb, b]] = [seas[i], seas[j]];
          const d = apart(a.shallow, b.shallow) + apart(a.deep, b.deep);
          // (never one sea twice: shallows and deep together at least this far apart, in RGB levels)
          expect(d, `${ra.id} ${rb.id}`).toBeGreaterThanOrEqual(6);
          if (a.kind === b.kind) within.push(d);
        }
      within.sort((x, y) => x - y);
      // (and two of a kind well apart as a rule: tropical against tropical as much as against cold)
      expect(within[within.length >> 1], `seed ${seed}`).toBeGreaterThanOrEqual(40);
    }
  });

  it('leans on its world: an archipelago tropical more often, an exotic world murky', () => {
    const rows = randomSystems(4000, 5).flat().filter((r) => r.type === 'ocean' || r.type === 'forest');
    const share = (pick, kind) => {
      const v = rows.map(varietyOf).filter(pick);
      return v.filter((x) => x.sea.kind === kind).length / v.length;
    };
    expect(share((v) => v.exotic, 'murky')).toBeGreaterThan(share((v) => !v.exotic, 'murky') * 3);
    expect(share((v) => v.character?.kind === 'archipelago', 'tropical')).toBeGreaterThan(share((v) => v.character?.kind !== 'archipelago', 'tropical'));
  });
});
describe('sibling moons past a family’s slots', () => {
  // (a planet's moons are rock or ice only: sixteen of each round one parent, their seeds made up)
  const moons = (type, n = 16) => Array.from({ length: n }, (_, k) => varietyOf({ id: `e:9,9:3:2:${k}`, type, seed: String(1000003n * BigInt(k + 1) + 77n), radius: 3, parent: 'e:9,9:3:2' }));

  it('keeps sixteen rock moons, sixteen ice moons and the two together pairwise at least 1 apart', () => {
    const all = [...moons('rocky'), ...moons('icy')];
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) expect(colourDistance(all[i].dominant, all[j].dominant), `${i} ${j}`).toBeGreaterThanOrEqual(1);
  });

  it('leaves the first eight of a family as they were (their colours pinned before the ninth had its own)', () => {
    const first = [...moons('rocky', 8), ...moons('icy', 8)].map((v) => v.dominant.map((x) => Math.round(x * 1e6)).join(',')).join(';');
    let h = 0x811c9dc5;
    for (let i = 0; i < first.length; i++) h = Math.imul(h ^ first.charCodeAt(i), 0x01000193);
    expect((h >>> 0).toString(16)).toBe(FIRST_EIGHT);
  });
});
// (the digest main gave, before a ninth moon had a slot of its own)
const FIRST_EIGHT = 'ca4f0792';
