import { describe, expect, it } from 'vitest';
import { ATLAS_REGION, KNOWN_STARS, KNOWN_WORLDS, STAR_CLASSES, WILD_COUNTS, allWilds, describeStars, isWild, wildById, wildsIn, wildsNear } from './wilds';
import { REGIONS, SYSTEMS, gridAt, liftOf, parseSystem, regionAt, systemById } from './systems';
import { FAMILIES, LOOKS, buildBody, lookOf } from './bodies';
import { lookOf as nodeLookOf } from './nodes/bodies';
import { SECTORS, sectorOf } from './holo/sectors';

const all = allWilds();
const byRegion = (name) => all.filter((s) => s.region === name);

describe('the galaxy’s other systems', () => {
  it('fill every region, the Inner Rim, Wild Space and the Unknown Regions too', () => {
    for (const r of [...REGIONS.map((g) => g.name), 'Wild Space', 'Unknown Regions']) expect(byRegion(r).length, r).toBeGreaterThan(3);
    // (the atlas's 6,749 less the films' and charted worlds and the sequel trilogy's 13 empty slots, and a few
    // uncharted where it lists none)
    expect(all.filter((s) => s.listed).length).toBe(6693);
    expect(all.length).toBeGreaterThan(6693);
    expect(all.length).toBeLessThan(7200);
  });

  it('leave no holotable sector empty', () => {
    const held = new Set([...SYSTEMS, ...all].map((s) => sectorOf(s.pos)));
    const empty = SECTORS.filter((s) => !held.has(s.id)).map((s) => s.id);
    expect(empty).toEqual([]);
  });

  it('are crowded toward the core and sparse out in the dark', () => {
    const per = (name) => byRegion(name).length / new Set(byRegion(name).map((s) => s.grid)).size;
    expect(per('Core Worlds')).toBeGreaterThan(per('Outer Rim Territories'));
    expect(per('Outer Rim Territories')).toBeGreaterThan(per('Unknown Regions'));
    expect(Math.max(...Object.values(WILD_COUNTS))).toBeLessThanOrEqual(6);
  });

  it('are the same every time, and found by id', () => {
    const a = wildsIn(17, 15).map((s) => JSON.stringify(s));
    expect(a.length).toBeGreaterThan(0);
    for (const s of all) {
      expect(isWild(s.id), s.id).toBe(true);
      expect(wildById(s.id)).toBe(s);
      expect(systemById(s.id)).toBe(s);
      expect(parseSystem(s.id)).toBe(s.id);
    }
    expect(isWild('tatooine')).toBe(false);
    expect(wildById('w-A1-9')).toBeNull();
    expect(parseSystem('w-zz')).toBeNull();
  });

  it('say truly where they are, and keep clear of the films’ worlds and each other', () => {
    for (const s of all) {
      expect(s.grid).toBe(gridAt(s.pos));
      // (the atlas's own region for its systems; the square's, else the rings', for the rest)
      if (!s.listed) expect(s.region).toBe(ATLAS_REGION(Math.floor(s.pos[0]), Math.floor(s.pos[1])) ?? regionAt(s.pos));
      for (const c of SYSTEMS) expect(Math.hypot(c.pos[0] - s.pos[0], c.pos[1] - s.pos[1]), `${s.id} by ${c.id}`).toBeGreaterThanOrEqual(0.04);
      expect(Math.abs(liftOf(s))).toBeLessThanOrEqual(0.9);
    }
    const ids = new Set(all.map((s) => s.id));
    expect(ids.size).toBe(all.length);
    const names = new Set(SYSTEMS.map((s) => s.name));
    for (const s of all) expect(names.has(s.name), s.name).toBe(false);
  });

  it('give each its own stars: one, a pair close together, or three, as a galaxy has them', () => {
    const counts = [0, 0, 0, 0];
    for (const s of all) {
      expect(s.suns.length).toBeGreaterThanOrEqual(1);
      expect(s.suns.length).toBeLessThanOrEqual(3);
      counts[s.suns.length] += 1;
      for (const u of s.suns) {
        expect(Math.hypot(...u.dir)).toBeCloseTo(1, 2);
        expect(u.dir[1]).toBeGreaterThan(-0.6);
        expect(u.size).toBeGreaterThan(0.2);
      }
      if (s.suns.length > 1) {
        const [a, b] = s.suns;
        const angle = Math.acos(a.dir[0] * b.dir[0] + a.dir[1] * b.dir[1] + a.dir[2] * b.dir[2]);
        expect(angle).toBeGreaterThan(0.04);
        expect(angle).toBeLessThan(0.22);
      }
      expect(s.stars.every((k) => STAR_CLASSES[k])).toBe(true);
    }
    expect(counts[1] / all.length).toBeGreaterThan(0.45);
    expect(counts[2] / all.length).toBeGreaterThan(0.2);
    expect(counts[3]).toBeGreaterThan(10);
    // (red dwarfs the commonest, blue giants rare)
    const mains = all.map((s) => s.stars[0]);
    const share = (k) => mains.filter((m) => m === k).length / mains.length;
    expect(share('M')).toBeGreaterThan(share('G'));
    expect(share('O') + share('B')).toBeLessThan(0.1);
  });

  it('say their stars as the card has them', () => {
    expect(describeStars([{ kind: 'M' }]).short).toBe('Red dwarf');
    expect(describeStars([{ kind: 'G' }, { kind: 'K' }]).short).toBe('Binary: yellow star and orange star');
  });

  it('keep only small look descriptors on the atlas and generate every family on demand', () => {
    const examples = new Map();
    for (const s of all) {
      for (const { look } of [s.body, ...s.moons]) {
        if (look.base) {
          expect(look.base).toBe(KNOWN_WORLDS[s.name]?.[1]);
          continue;
        }
        expect(look.wild).toBe(s.id);
        expect(look.astra).toBeUndefined();
        examples.set(look.type, look);
      }
    }
    const families = { rock: 'moon', desert: 'desert', forest: 'lush', ocean: 'lush', city: 'city', ice: 'ice', gas: 'gas', lava: 'lava', icy: 'moon', rocky: 'moon' };
    expect(new Set(examples.keys())).toEqual(new Set(Object.keys(families)));
    for (const [type, look] of examples) {
      const L = lookOf(look);
      expect(nodeLookOf(look)).toEqual(L);
      expect(L.family).toBe(families[type]);
      expect(L.skin).toBeUndefined();
      for (const slot of FAMILIES[L.family].slots) expect(L.pal[slot]).toMatch(/^#[0-9a-f]{6}$/i);
      for (const param of FAMILIES[L.family].params) expect(Number.isFinite(L.p[param])).toBe(true);
      const body = buildBody(look, { tier: 'high', small: true, load: () => { throw new Error('unexpected texture request'); } });
      expect(body.surface.material.uniforms.uAstraWorld.value.x).toBe(L.astra.seed);
      body.dispose();
    }
  });

  it('keeps the uncharted and listed coordinates and gives sibling moons their own faces', () => {
    for (const [id, pos, r, orbits] of [['w-G4-3', [6.847, 3.351], 17, [68, 103]], ['w-M1-1', [12.69, 0.268], 24, [82, 107]]]) {
      const s = wildById(id);
      expect(s.pos).toEqual(pos);
      expect(s.body.r).toBe(r);
      expect(s.moons.map(m => m.orbit)).toEqual(orbits);
      const looks = [s.body, ...s.moons].map(b => lookOf(b.look));
      expect(new Set(looks.map(l => l.name)).size).toBe(3);
      expect(new Set(looks.map(l => l.astra.age)).size).toBe(1);
      expect(looks[1].p).not.toEqual(looks[2].p);
      expect(looks[1].astra.k).toBe(6);
      expect(lookOf(s.moons[0].look)).toEqual(looks[1]);
    }
  });

  it('hand back what’s near a point, nearest first', () => {
    const near = wildsNear([17.6, 15.4], 1.5);
    expect(near.length).toBeGreaterThan(1);
    const d = near.map((s) => Math.hypot(s.pos[0] - 17.6, s.pos[1] - 15.4));
    expect([...d].sort((a, b) => a - b)).toEqual(d);
    expect(d.at(-1)).toBeLessThanOrEqual(1.5);
  });
});

describe('the atlas’s systems', () => {
  it('are where the official map puts them, by name, sector and region', () => {
    const atlas = all.filter((s) => s.listed);
    const ghorman = atlas.find((s) => s.name === 'Ghorman');
    expect(ghorman).toMatchObject({ grid: 'L-13', region: 'Colonies', sector: 'Sern' });
    const ilum = atlas.find((s) => s.name === 'Ilum');
    expect(ilum?.grid).toBe('G-7');
    expect(ilum?.region).toBe('Unknown Regions');
    // (none of the films' or the charted worlds twice)
    for (const s of SYSTEMS) expect(atlas.some((a) => a.name === s.name), s.name).toBe(false);
  });

  it('take the square’s region where the atlas lists any, so the Deep Core is where it says', () => {
    expect(ATLAS_REGION(10, 9)).toBeTruthy();
    expect(all.filter((s) => s.region === 'Deep Core').length).toBeGreaterThan(40);
  });
});

describe('the atlas’s worlds whose stars canon names', () => {
  it('have their own: Ilum’s blue dwarf, Umbara’s hidden yellow, Byss’s glow', () => {
    for (const [name, kinds] of Object.entries(KNOWN_STARS)) {
      const s = all.find((w) => w.name === name);
      expect(s, name).toBeTruthy();
      expect(s.stars, name).toEqual(kinds);
      expect(s.suns, name).toHaveLength(kinds.length);
    }
  });
});

describe('the atlas’s worlds canon shows', () => {
  it('are their own kind: Ilum ice, Umbara a swamp, Kuat and Daiyu cities', () => {
    for (const [name, [family, base]] of Object.entries(KNOWN_WORLDS)) {
      const s = all.find((w) => w.name === name);
      expect(s, name).toBeTruthy();
      expect(s.body.look.base, name).toBe(base);
      expect(LOOKS[base].family, name).toBe(family);
      expect(Math.abs(s.body.look.hue), name).toBeLessThanOrEqual(0.14);
      expect(lookOf(s.body.look).astra, name).toBeUndefined();
    }
  });
});
