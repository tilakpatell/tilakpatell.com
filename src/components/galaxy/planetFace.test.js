// A generated rock world's and moon's own face from orbit, a settled world's lights by night, and
// a giant's own colours, ovals and pole (lib/space/planetLook.js), on the body shader's families (./bodies.js).
import { describe, expect, it } from 'vitest';
import { FLAG_SETS, GIANT_FAMILIES, GIANT_NAMES, MINERAL, giantFamilyOf, planetLook } from '../../lib/space/planetLook.js';
import { SETTLED, varietyOf } from '../../lib/space/variety.js';
import { FAMILIES, LOOKS } from './bodies.js';

// rows as the universe hands them over: planets of a type, and moons of a planet
const seedOf = (i) => String((BigInt(i) * 0x9e3779b97f4a7c15n + 0x632be59bd9b4e019n) & 0xffffffffffffffffn);
const planet = (i, type) => ({ id: `e:${i % 23},-${i % 17}:${i % 5}:${i % 7}`, type, seed: seedOf(i), radius: 40, moons: 1, rings: false });
const moon = (i, type) => ({ id: `e:${i % 23},-${i % 17}:${i % 5}:${i % 7}:${i % 3}`, type, seed: seedOf(i + 7777), radius: 4, parent: `e:${i % 23},-${i % 17}:${i % 5}:${i % 7}` });
const FACE = ['size', 'rays', 'bands', 'tint', 'albedo'];
const FAMILIES_GAS_SLOTS = 8;

describe('a rock world’s and a moon’s own face from orbit', () => {
  const rocks = Array.from({ length: 400 }, (_, i) => planetLook(planet(i, 'rock')));
  const moons = Array.from({ length: 400 }, (_, i) => planetLook(moon(i, i % 2 ? 'icy' : 'rocky')));

  it('fills the moon shader’s spare params, every one a number in its range', () => {
    expect(FAMILIES.moon.params.slice(3)).toEqual(FACE);
    for (const l of [...rocks, ...moons]) {
      expect(l.family).toBe('moon');
      expect(Math.abs(l.p.size)).toBeGreaterThanOrEqual(0.05);
      expect(l.p.size).toBeGreaterThanOrEqual(-0.6);
      expect(l.p.size).toBeLessThanOrEqual(0.9);
      for (const k of ['rays', 'bands', 'tint', 'albedo']) expect(l.p[k] >= 0 && l.p[k] <= 1, k).toBe(true);
      expect(l.p.tint).toBeGreaterThan(0);
      expect(l.p.albedo).toBeGreaterThan(0);
    }
  });

  it('gives rays to about half and bands to about a third, never bands to an icy moon', () => {
    const share = (ls, k) => ls.filter((l) => l.p[k] > 0).length / ls.length;
    expect(share(rocks, 'rays')).toBeGreaterThan(0.35);
    expect(share(rocks, 'rays')).toBeLessThan(0.55);
    expect(share(rocks, 'bands')).toBeGreaterThan(0.25);
    expect(share(rocks, 'bands')).toBeLessThan(0.45);
    expect(moons.filter((_, i) => i % 2).every((l) => l.p.bands === 0)).toBe(true);
  });

  it('keeps its colours to minerals’: none olive, green or teal', () => {
    const hsl = (hex) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
      const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
      if (d === 0) return [0, 0, 0];
      const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      return [(h * 60 + 360) % 360, d / (1 - Math.abs(2 * l - 1)), d * 255];
    };
    const rows = [...Array.from({ length: 400 }, (_, i) => planet(i, 'rock')), ...Array.from({ length: 400 }, (_, i) => moon(i, i % 2 ? 'icy' : 'rocky'))];
    for (const row of rows)
      for (const k of ['base', 'dark', 'bright', 'crack']) {
        const l = planetLook(row);
        const [h, sat, chroma] = hsl(l.pal[k]);
        // (a hue a byte’s rounding off the end is the end; a near grey, its channels under 8 bytes apart,
        // has no hue to speak of, its hue the rounding’s; a glowing world’s cracks are its glow)
        if (sat < 0.05 || chroma < 8 || (k === 'crack' && varietyOf(row).exotic === 'glowing')) continue;
        expect(h <= MINERAL[0] + 3 || h >= MINERAL[1] - 3, `${l.name} ${k} ${l.pal[k]} at ${h.toFixed(0)}°`).toBe(true);
      }
  });

  it('makes every face its own: no two of 400 rock worlds alike in it', () => {
    expect(new Set(rocks.map((l) => FACE.map((k) => l.p[k].toFixed(3)).join())).size).toBe(rocks.length);
  });

  it('leaves the galaxy’s own moons without one: their params stop at three, so the shader draws them as it did', () => {
    const canon = Object.values(LOOKS).filter((l) => l.family === 'moon');
    expect(canon.length).toBeGreaterThan(0);
    for (const l of canon) for (const k of FACE) expect(l.p?.[k], `${l.name} ${k}`).toBeUndefined();
  });
});

describe('a settled world’s lights by night', () => {
  // (seeds of their own: a look is kept by its id and seed, and these ids are the rock worlds')
  const lush = Array.from({ length: 600 }, (_, i) => planet(i + 100000, i % 2 ? 'forest' : 'ocean'));

  it('settles about SETTLED of the forest and ocean worlds, and no other kind', () => {
    const share = lush.filter((r) => varietyOf(r).settled).length / lush.length;
    expect(share).toBeGreaterThan(SETTLED - 0.08);
    expect(share).toBeLessThan(SETTLED + 0.08);
    for (const type of ['rock', 'ice', 'desert', 'lava', 'gas']) for (let i = 0; i < 60; i++) expect(varietyOf(planet(i + 200000, type)).settled).toBe(false);
  });

  it('lights a look exactly when its world is settled, with a flag set the scene knows', () => {
    for (const r of lush) {
      const l = planetLook(r);
      expect(l.flags.includes('LIGHTS')).toBe(varietyOf(r).settled);
      expect(FLAG_SETS.lush.map(String)).toContain(String(l.flags));
    }
  });

  it('never lights a galaxy world: no canon look carries the flag', () => {
    for (const l of Object.values(LOOKS)) expect(l.flags ?? []).not.toContain('LIGHTS');
  });
});

describe('a generated giant’s own, from space', () => {
  const giants = Array.from({ length: 400 }, (_, i) => planet(i + 300000, i % 4 ? 'gas' : 'ringed'));

  it('draws its colours from one of eight families, each whole', () => {
    expect(GIANT_FAMILIES).toHaveLength(FAMILIES_GAS_SLOTS);
    expect(GIANT_NAMES).toHaveLength(FAMILIES_GAS_SLOTS);
    for (const f of GIANT_FAMILIES.filter(Boolean)) {
      expect(f).toHaveLength(6);
      for (const c of f) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    }
    const seen = new Set(giants.map((r) => giantFamilyOf(varietyOf(r))));
    expect(seen.size).toBe(FAMILIES_GAS_SLOTS);
  });

  it('never gives two giants of one system the same family', () => {
    // (siblings take different slots of the generator's eight, variety.js; each slot is a family)
    for (const sys of ['e:3,-2:1', 'e:-17,40:6', 'e:250,-9:2']) {
      const fams = Array.from({ length: 8 }, (_, i) => giantFamilyOf(varietyOf({ id: `${sys}:${i}`, type: 'gas', seed: seedOf(i + 9000), radius: 90, moons: 2, rings: false })));
      expect(new Set(fams).size, sys).toBe(8);
    }
  });

  it('packs its ovals, pole hexagon and bands’ wander into the gas family’s one spare param', () => {
    expect(FAMILIES.gas.params.at(-1)).toBe('pack');
    let chains = 0, hexes = 0;
    for (const r of giants) {
      const l = planetLook(r);
      const pk = l.p.pack;
      expect(Number.isInteger(pk) && pk >= 0 && pk <= 919).toBe(true);
      const c = pk % 10, hx = Math.floor(pk / 10) % 10, w = Math.floor(pk / 100);
      expect(c === 0 || (c >= 2 && c <= 5)).toBe(true);
      expect(hx === 0 || hx === 1).toBe(true);
      expect(w).toBeLessThanOrEqual(9);
      if (c) chains++;
      if (hx) hexes++;
    }
    expect(chains / giants.length).toBeGreaterThan(0.3);
    expect(chains / giants.length).toBeLessThan(0.5);
    expect(hexes / giants.length).toBeGreaterThan(0.17);
    expect(hexes / giants.length).toBeLessThan(0.33);
  });

  it('leaves the galaxy’s own giants without it: no pack, so the shader draws them as it did', () => {
    const canon = Object.values(LOOKS).filter((l) => l.family === 'gas');
    expect(canon.length).toBeGreaterThanOrEqual(3);
    for (const l of canon) expect(l.p?.pack, l.name).toBeUndefined();
  });
});
