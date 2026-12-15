// (the switched-on state: Astra's worlds, lib/space/astraWorlds.js, mocked on for this file)
import { vi } from 'vitest';
vi.mock('../../../lib/space/astraWorlds.js', () => ({ ASTRA_WORLDS: true }));

import { describe, expect, it } from 'vitest';
import { addBodies } from '../gen/systems';
import { fullSector } from '../gen/space';
import { UNIVERSE } from '../gen/seed';
import { THING_KINDS } from '../gen/things';
import { orbitAt } from '../gen/orbits';
import { giantTracks } from '../../../lib/space/giantWeather';
import { astraOf } from '../../../lib/space/astra';
import { companionsOf } from '../gen/companions';
import { planetSwatch, rogueSwatch } from '../../../lib/space/planetLook';
import { createDiscs, pickDiscs } from './discs';
import { rogueContext } from '../shared/rogues';
import { STARLIGHT, fullOf, lightShare } from '../../../lib/space/starlight';

const planet = (id, type, at) => ({ id, name: id, type, radius: 30, color: '#888888', at, orbit: 400, moons: 0, rings: false, seed: 1n });
// two systems by hand, 35,000 apart, and a wonder of each kind
const HAND = addBodies({
  id: 'E:5,0',
  origin: [400000, 0, 0],
  systems: [
    { id: 'E:5,0:0', at: [390000, 0, 0], star: { class: 'G', color: '#fff4ea', size: 150 }, planets: [planet('E:5,0:0:0', 'rock', [390400, 0, 0])] },
    { id: 'E:5,0:1', at: [390000, 0, 50000], star: { class: 'M', color: '#ffb56c', size: 90 }, planets: [planet('E:5,0:1:0', 'ocean', [390000, 0, 50400])] },
  ],
  wonders: ['nebula', 'pulsar', 'derelict'].map((kind, k) => ({ id: `E:5,0:w${k}`, kind, at: [392000 + k * 1000, 0, -22000], size: 400 })),
});

// the far layer's writer, recording
const writer = () => {
  const got = [];
  return {
    got,
    begin: () => (got.length = 0),
    push: (x, y, z, r, cr, cg, cb, lx, ly, lz, alpha, key, rough, weather, stellarNear) => got.push({ at: [x, y, z], r, c: [cr, cg, cb], l: [lx, ly, lz], alpha, key, rough, weather, stellarNear }),
    end() {},
  };
};

describe('pickDiscs', () => {
  const xyzr = Float64Array.from([0, 0, -100, 1, 0, 0, -5000, 1, 0, 0, -60000, 100, 0, 0, -2000, 1, 0, 0, -2000, 1]);
  it('keeps what is within the far plane and its own size, the nearest, far to near, ties by index', () => {
    expect([...pickDiscs(xyzr, 5, [0, 0, 0], { far: 45000, max: 10 })]).toEqual([1, 3, 4, 0]);
    expect([...pickDiscs(xyzr, 5, [0, 0, 0], { far: 45000, max: 2 })]).toEqual([3, 0]);
    expect([...pickDiscs(xyzr, 5, [0, 0, 0], { far: 59950, max: 9 })]).toEqual([2, 1, 3, 4, 0]); // (60,000 off, 100 across: in reach of 59,950)
  });
});

describe('the discs fed', () => {
  it('pushes a near system’s star and planets whole, a far one fading, and the wonders but the nebula', () => {
    const w = writer();
    const discs = createDiscs(w, { budget: { discs: 100 } });
    const cam = [390000, 0, -10000]; // (10,000 from A, 60,000 from B: past the far plane)
    discs.feed([HAND], cam, 1000);
    const byAt = (at) => w.got.find((d) => d.at.every((v, i) => Math.abs(v - at[i]) < 1e-6));
    const starA = byAt([390000, 0, 0]);
    expect(starA).toMatchObject({ r: 150, l: [0, 0, 0], alpha: 1, rough: 0 });
    expect(starA.stellarNear).toBeGreaterThanOrEqual(3000);
    expect(starA.stellarNear).toBeLessThan(5000);
    expect(byAt(HAND.wonders[1].at).stellarNear).toBeGreaterThan(0);
    expect(byAt(HAND.wonders[2].at).stellarNear).toBe(0);
    // (from 10,000 off, the system is its star alone: its planet is no disc, levels.js's planetShown)
    expect(byAt(orbitAt(HAND.systems[0].planets[0], 1000))).toBeUndefined();
    const nearW = writer();
    createDiscs(nearW, { budget: { discs: 100 } }).feed([HAND], [390000, 0, -2000], 1000);
    const pA = nearW.got.find((d) => d.at.every((v, i) => Math.abs(v - orbitAt(HAND.systems[0].planets[0], 1000)[i]) < 1e-6));
    expect(pA.alpha).toBe(1);
    expect(pA.r).toBe(30);
    expect(pA.stellarNear).toBe(0);
    // (lit from its star)
    const toStar = [390000 - pA.at[0], 0 - pA.at[1], 0 - pA.at[2]];
    pA.l.forEach((v, i) => expect(v).toBeCloseTo(toStar[i], 6));
    expect(byAt([390000, 0, 50000])).toBeUndefined();
    expect(w.got.filter((d) => d.r === 400 * 0.15 || d.r === 400 * 0.12)).toHaveLength(2); // (the pulsar and the derelict; no nebula)
    expect(discs.count()).toBe(w.got.length);
  });

  it('draws a disturbed world’s disc where the physics has it, and none for a world gone', () => {
    const p = HAND.systems[0].planets[0];
    const cam = [390000, 0, -2000];
    const moved = [390000, 0, 700];
    const near = (w, at) => w.got.find((d) => d.at.every((v, i) => Math.abs(v - at[i]) < 1e-6));
    // (universe/cataclysm/cosmos.js's place: 1, moved, its place written in; 2, gone)
    let how = 1;
    const disturb = { place: (row, planet, sys, at) => (row.id !== p.id ? 0 : (how === 1 && (at[0] = moved[0], at[1] = moved[1], at[2] = moved[2]), how)) };
    const w = writer();
    const discs = createDiscs(w, { budget: { discs: 100 }, disturb });
    discs.feed([HAND], cam, 1000);
    expect(near(w, moved)).toMatchObject({ r: 30 });
    expect(near(w, orbitAt(p, 1000))).toBeUndefined();
    how = 2;
    discs.feed([HAND], cam, 1000);
    expect(w.got.some((d) => d.r === 30)).toBe(false);
  });

  it('draws no disc for a star something has blown, nor for its worlds no record names', () => {
    const s = HAND.systems[0];
    const cam = [390000, 0, -2000];
    // (universe/cataclysm/cosmos.js's star: { heat, gone }; its place answers 2 for a gone star's worlds)
    const disturb = { star: (sys) => (sys.id === s.id ? { heat: 0, gone: true } : null), place: (row, planet, sys) => (sys.id === s.id ? 2 : 0) };
    const w = writer();
    const discs = createDiscs(w, { budget: { discs: 100 }, disturb });
    discs.feed([HAND], cam, 0);
    expect(w.got.some((d) => d.r === s.star.size)).toBe(false);
    expect(w.got.some((d) => d.r === s.planets[0].radius)).toBe(false);
    // (with nothing blown, the same feed draws it)
    const plain = writer();
    createDiscs(plain, { budget: { discs: 100 } }).feed([HAND], cam, 0);
    expect(plain.got.some((d) => d.r === s.star.size)).toBe(true);
  });

  it('draws no disc for a blown star’s companions, gone with it', () => {
    // (a seed that draws it two: gen/companions.js)
    const sector = addBodies({ id: 'E:5,0', origin: [400000, 0, 0], systems: [{ id: 'E:5,0:2', seed: 10n, at: [390000, 0, 0], star: { class: 'G', color: '#fff4ea', size: 150 }, planets: [{ ...planet('E:5,0:2:0', 'rock', [390900, 0, 0]), orbit: 900 }] }], wonders: [] });
    const s = sector.systems[0];
    const sizes = companionsOf(s).map((c) => c.size);
    const cam = [390000, 0, -2000];
    const drawn = (disturb) => {
      const w = writer();
      createDiscs(w, { budget: { discs: 100 }, disturb }).feed([sector], cam, 0);
      return w.got.filter((d) => sizes.includes(d.r)).length;
    };
    expect(sizes).toHaveLength(2);
    expect(drawn(undefined)).toBe(2);
    expect(drawn({ star: () => ({ heat: 0, gone: true }), place: () => 2 })).toBe(0);
  });

  it('fades a system out over the far plane’s last fifth', () => {
    const w = writer();
    const discs = createDiscs(w, { budget: { discs: 100 } });
    discs.feed([HAND], [390000, 0, 50000 - 40000], 0); // (B 40,000 off: in the fade)
    const starB = w.got.find((d) => d.r === 90);
    expect(starB.alpha).toBeGreaterThan(0);
    expect(starB.alpha).toBeLessThan(1);
  });

  it('leaves out a system drawn whole, and keeps no more than the budget', () => {
    const w = writer();
    const discs = createDiscs(w, { budget: { discs: 1 } });
    discs.feed([HAND], [390000, 0, -10000], 0, new Set(['E:5,0:0']));
    expect(w.got).toHaveLength(1);
    expect(w.got[0].r).not.toBe(150);
  });

  it('leaves a wonder near enough to be a mesh to nearThings.js', () => {
    const w = writer();
    createDiscs(w, { budget: { discs: 100 } }).feed([HAND], [391800, 0, -22000], 0);
    expect(w.got.filter((d) => d.r === 400 * 0.15)).toHaveLength(0); // (the pulsar, 60 across, 1,200 off: a mesh within 1,800)
    expect(w.got.filter((d) => d.r === 400 * 0.12)).toHaveLength(1); // (the derelict, 48 across, 2,200 off: past its 1,440, a disc)
  });

  // a rogue world's ball wears its own generated look (rogues.js): its disc is
  // that look's colour, so one gives way to the other without a change
  it('lights a planet’s disc as its body is lit: by the square of how far out it goes round, never lost', () => {
    const at = (out) => [390000 + out, 0, 0];
    const sector = addBodies({
      id: 'E:5,0',
      origin: [400000, 0, 0],
      systems: [{ id: 'E:5,0:0', at: [390000, 0, 0], star: { class: 'G', color: '#fff4ea', size: 150 }, planets: [500, 1650, 9000].map((out, i) => planet(`E:5,0:0:${i}`, 'rock', at(out))) }],
      wonders: [],
    });
    const w = writer();
    createDiscs(w, { budget: { discs: 100 } }).feed([sector], [390000, 300, -1500], 0); // (inside the system: past its reach a planet is no disc, levels.js)
    const full = fullOf(sector.systems[0].star);
    // each disc's colour against its own look's: what is left is how much of the star's light it is in
    const liftOf = (k) => {
      const row = sector.systems[0].planets[k];
      const p = orbitAt(row, 0);
      const d = w.got.find((x) => Math.hypot(x.at[0] - p[0], x.at[1] - p[1], x.at[2] - p[2]) < 1e-3);
      const hex = planetSwatch(row);
      const ch = [1, 3, 5].map((c) => parseInt(hex.slice(c, c + 2), 16) / 255);
      const best = ch.indexOf(Math.max(...ch));
      return d.c[best] / ch[best];
    };
    expect(liftOf(0)).toBeCloseTo(STARLIGHT.most, 6);
    expect(liftOf(1)).toBeCloseTo(lightShare(1650, full), 6);
    expect(liftOf(1)).toBeLessThan(liftOf(0) / 4);
    expect(liftOf(2)).toBeCloseTo(0.08, 6);
  });

  it('carries each generated giant’s Astra jets and largest storm in its existing disc', () => {
    const planets = ['gas', 'ringed', 'rock'].map((type, i) => planet(`E:5,0:7:${i}`, type, [390400 + 500 * i, 0, 0]));
    const sector = addBodies({ id: 'E:5,0', origin: [400000, 0, 0], systems: [{ ...HAND.systems[0], id: 'E:5,0:7', planets }], wonders: [] });
    const w = writer();
    const view = createDiscs(w);
    const feed = (t) => {
      view.feed([sector], [390000, 300, -1500], t);
      return w.got.map((d) => d.weather);
    };
    const start = feed(0);
    expect(start).toHaveLength(4);
    expect(start[0]).toBeNull();
    expect(start[3]).toBeNull();
    for (const i of [0, 1]) {
      const profile = astraOf(planets[i]);
      const [storm] = giantTracks(profile);
      expect(start[i + 1]).toMatchObject({ seed: profile.seed, longitude: storm.longitude, y: Math.sin(storm.latitude), r: storm.radius / profile.radiusKm });
      expect(Math.sign(start[i + 1].bands)).toBe(profile.k === 4 ? -1 : 1);
    }
    expect(start[1]).not.toEqual(start[2]);
    const later = feed(913);
    expect(later[1]).toBe(start[1]);
    expect(later[2]).toBe(start[2]);
  });

  it('colours a rogue world’s disc as the look it is built with, dim: it has no star', () => {
    // (rewritten 2026-12-15: a rogue's type is Astra's world's, its old id's, shared/rogues.js's context, which the
    // body is built from as well; so its kind goes with its id, not its seed, and a gas one and a rock one are found by id)
    const rogue = (seed, w = 7) => addBodies({ id: 'E:5,0', origin: [400000, 0, 0], systems: [], wonders: [{ id: `E:5,0:w${w}`, kind: 'rogue', at: [392000, 0, -22000], size: 400, ...(seed == null ? {} : { seed }) }] });
    const typeOf = (seed, w = 7) => rogueContext({ wonder: rogue(seed, w).wonders[0] }).type;
    const discOf = (sector) => {
      const w = writer();
      createDiscs(w, { budget: { discs: 100 } }).feed([sector], [392000, 0, -2000], 0);
      expect(w.got).toHaveLength(1);
      return w.got[0];
    };
    const a = discOf(rogue(5n));
    const hex = rogueSwatch('E:5,0:w7', 5n, typeOf(5n));
    // (the look's own colour, in the light of space: it has no star, so three tenths of a lit world's)
    expect(a.c.map((v) => Math.round((v / 0.3) * 255))).toEqual([1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16)));
    const ws = Array.from({ length: 200 }, (_, i) => i);
    const gas = ws.find((w) => ['gas', 'ringed'].includes(typeOf(5n, w)));
    const rock = ws.find((w) => typeOf(5n, w) === 'rock');
    expect(gas).toBeDefined();
    expect(rock).toBeDefined();
    expect(discOf(rogue(5n, gas)).weather.seed).toBe(astraOf({ id: `E:5,0:w${gas}`, seed: 5n, type: typeOf(5n, gas), rogue: true }).seed);
    expect(discOf(rogue(5n, rock)).weather).toBeNull();
    expect(discOf(rogue(6n)).c).not.toEqual(a.c);
    // (one with no seed to make a look from keeps the kind's own brown)
    expect(discOf(rogue(null)).c).not.toEqual(a.c);
    expect(discOf(rogue(null)).r).toBe(a.r);
  });

  it('draws the lattice’s things past where they are meshes, to THING_DISC, fading', () => {
    const sector = fullSector(UNIVERSE, 3, 0, 0);
    const sectorAt = (sx, sy, sz) => (sx === 3 && sy === 0 && sz === 0 ? sector : null);
    const t = sector.things;
    const i = [...t.size].findIndex((s) => s < 140);
    const at = [sector.origin[0] + t.at[i * 3], sector.origin[1] + t.at[i * 3 + 1], sector.origin[2] + t.at[i * 3 + 2]];
    const discAt = (w) => w.got.find((d) => d.at.every((v, k) => Math.abs(v - at[k]) < 0.5));
    const look = (dy) => {
      const w = writer();
      createDiscs(w, { budget: { discs: 4000 } }).feed([], [at[0], at[1] + dy, at[2]], 0, null, sectorAt);
      return discAt(w);
    };
    expect(look(15000)).toMatchObject({ r: t.size[i], alpha: 1 });
    // (a rock, ice or a derelict lumpy; a rogue world smooth)
    expect(look(15000).rough > 0).toBe(['rock', 'ice', 'derelict'].includes(THING_KINDS[t.kind[i]].kind));
    const fading = look(18000);
    expect(fading.alpha).toBeGreaterThan(0);
    expect(fading.alpha).toBeLessThan(1);
    expect(look(21000)).toBeUndefined(); // (past THING_DISC)
    expect(look(t.size[i] * 20)).toBeUndefined(); // (a mesh there)
  });

  it('draws no disc for a lattice thing or a wonder something has eaten, and every other as before', () => {
    // (universe/mawEats.js's eaten: whether what is at a point is torn up now)
    const sector = fullSector(UNIVERSE, 3, 0, 0);
    const sectorAt = (sx, sy, sz) => (sx === 3 && sy === 0 && sz === 0 ? sector : null);
    const t = sector.things;
    const i = [...t.size].findIndex((s) => s < 140);
    const at = [sector.origin[0] + t.at[i * 3], sector.origin[1] + t.at[i * 3 + 1], sector.origin[2] + t.at[i * 3 + 2]];
    const same = (a, b) => a.every((v, k) => Math.abs(v - b[k]) < 0.5);
    const eaten = { place: () => 0, eaten: (p) => same(p, at) || p[2] === -22000 };
    const feed = (disturb) => {
      const e = writer();
      createDiscs(e, { budget: { discs: 4000 }, disturb }).feed([HAND], [390000, 0, -10000], 0);
      const l = writer();
      createDiscs(l, { budget: { discs: 4000 }, disturb }).feed([], [at[0], at[1] + 15000, at[2]], 0, null, sectorAt);
      return { wonders: e.got.filter((d) => d.r === 400 * 0.15 || d.r === 400 * 0.12).length, thing: l.got.some((d) => same(d.at, at)), all: l.got.length };
    };
    const plain = feed(null);
    expect(plain.wonders).toBe(2);
    expect(plain.thing).toBe(true);
    const torn = feed(eaten);
    expect(torn.wonders).toBe(0);
    expect(torn.thing).toBe(false);
    expect(torn.all).toBe(plain.all - 1);
  });

  it('fades a sector’s discs with its specks, and draws none of one not shown', () => {
    const half = writer();
    createDiscs(half, { budget: { discs: 100 } }).feed([HAND], [390000, 0, -10000], 0, null, null, () => 0.5);
    const starA = half.got.find((d) => d.r === 150);
    expect(starA.alpha).toBe(0.5);
    const none = writer();
    createDiscs(none, { budget: { discs: 100 } }).feed([HAND], [390000, 0, -10000], 0, null, null, () => 0);
    expect(none.got).toHaveLength(0);
  });

  it('eases every disc in again after a jump, over ten frames at least', () => {
    const w = writer();
    const discs = createDiscs(w, { budget: { discs: 100 } });
    const starA = () => w.got.find((d) => d.r === 150)?.alpha ?? 0;
    discs.feed([HAND], [390000, 0, -10000], 0);
    expect(starA()).toBe(1);
    discs.feed([HAND], [390000, 0, -5000], 0, null, null, null, 1 / 60); // (a jump of 5,000)
    expect(starA()).toBe(0);
    const seen = [];
    for (let i = 0; i < 12; i++) {
      discs.feed([HAND], [390000, 0, -5000], 0, null, null, null, 2); // (slow frames, two seconds each)
      seen.push(starA());
    }
    for (let i = 1; i < seen.length; i++) expect(seen[i] - seen[i - 1]).toBeLessThanOrEqual(0.1 + 1e-9);
    expect(seen.at(-1)).toBe(1);
  });

  it('keys each disc by its id when asked, the same every frame', () => {
    const w = writer();
    const discs = createDiscs(w, { budget: { discs: 100 }, keyed: true });
    discs.feed([HAND], [390000, 0, -10000], 0);
    const keys = w.got.map((d) => d.key);
    discs.feed([HAND], [390000, 0, -10000], 5);
    expect(w.got.map((d) => d.key)).toEqual(keys);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.every((k) => k >= 0)).toBe(true);
  });
});
