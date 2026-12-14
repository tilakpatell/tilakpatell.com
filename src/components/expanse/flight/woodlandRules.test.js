import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { FORM_HEIGHT, TREE_FORMS, marshForm, standOf, woodlandSpecies } from './woodlandRules';

const file = (name) => fileURLToPath(new URL(`../../../../public/astra/${name}`, import.meta.url));
const count = (stand, at, n = 4000) => {
  const seen = new Map();
  for (let i = 0; i < n; i++) {
    const form = stand.pick(i * 7.31 - 9000, (i * 13.7) % 6000, at(i));
    seen.set(form, (seen.get(form) ?? 0) + 1);
  }
  return seen;
};
const slugs = (seen) => [...seen.keys()].map((i) => TREE_FORMS[i].slug);
const forest = { type: 'forest', astra: { seed: 793.99, temp: 288 }, water: { kind: 'sea', level: 0 }, ground: { palette: { hLow: 20, hHigh: 420 } }, flora: { density: 0.8 } };

describe('the woodland’s forms', () => {
  it('names Astra’s eighteen, each with its baked model, its leaf cutout and its bark in every cut', () => {
    expect(TREE_FORMS).toHaveLength(18);
    expect(new Set(TREE_FORMS.map((f) => f.slug)).size).toBe(18);
    for (const form of TREE_FORMS) {
      expect(existsSync(file(`woodland/${form.slug}.glb`)), form.slug).toBe(true);
      expect(existsSync(file(`woodland/${form.leaf}.webp`)), form.leaf).toBe(true);
      const scan = form.bark ?? 'bark_brown_01';
      for (const cut of ['.2k', '.1k']) for (const map of ['diff', 'nor_gl', 'arm']) expect(existsSync(file(`bark/${scan}_${map}${cut}.webp`)), `${scan} ${map}${cut}`).toBe(true);
      expect(existsSync(file(`bark/${scan}_arm.webp`)), scan).toBe(true);
      if (form.bark) for (const map of ['diff', 'nor_gl']) expect(existsSync(file(`bark/${scan}_${map}.webp`)), scan).toBe(true);
      expect(form.h).toBeGreaterThan(form.base);
      expect(form.r).toBeGreaterThan(form.trunk);
      expect(form.conifer).toBe(form.leaf === 'pine');
    }
    // (a white pine and a cedar stand well over a pond cypress: the forms keep their own heights)
    expect(TREE_FORMS[13].h / TREE_FORMS[15].h).toBeGreaterThan(2.5);
    expect(FORM_HEIGHT).toBeGreaterThan(14);
    expect(FORM_HEIGHT).toBeLessThan(18);
  });
});

describe('Astra’s species rule', () => {
  it('keeps the wetland, the coast, the taiga and the alpine line as Astra has them', () => {
    expect(woodlandSpecies('wetland', 0.5, 0.5, 0, 0.5, 0.5, 0.1)).toBe(11);
    expect(woodlandSpecies('wetland', 0.5, 0.5, 0, 0.5, 0.5, 0.5)).toBe(10);
    expect(woodlandSpecies('wetland', 0.5, 0.5, 0, 0.5, 0.5, 0.9)).toBe(7);
    expect(woodlandSpecies('coast', 0.5, 0.5, 0, 0.5, 0.5, 0.5)).toBe(12);
    expect(woodlandSpecies('coast', 0.5, 0.5, 0, 0.5, 0.5, 0.9)).toBe(6);
    // (needles: select under the pine share)
    expect(woodlandSpecies('temperate', 0.6, 0.6, 0.7, 0.5, 0.1, 0.3)).toBe(4);
    expect(woodlandSpecies('temperate', 0.6, 0.4, 0, 0.5, 0.1, 0.3)).toBe(6);
    expect(woodlandSpecies('temperate', 0.6, 0.7, 0, 0.6, 0.1, 0.2)).toBe(13);
    expect(woodlandSpecies('taiga', 0.6, 0.6, 0, 0.5, 0.1, 0.3)).toBe(0);
    expect(woodlandSpecies('temperate', 0.6, 0.6, 0, 0.5, 0.1, 0.2)).toBe(5);
    // (broadleaves: select over it)
    expect(woodlandSpecies('taiga', 0.2, 0.6, 0, 0.5, 0.9, 0.3)).toBe(7);
    expect(woodlandSpecies('temperate', 0.2, 0.6, 0, 0.9, 0.9, 0.9)).toBe(7);
    expect(woodlandSpecies('temperate', 0.2, 0.8, 0, 0.5, 0.9, 0.1)).toBe(10);
    expect(woodlandSpecies('temperate', 0.2, 0.6, 0, 0.5, 0.9, 0.95)).toBe(2);
    for (let i = 0; i < 500; i++) {
      const k = (n) => ((i * n) % 97) / 97;
      const form = woodlandSpecies(['temperate', 'taiga', 'coast', 'wetland'][i % 4], k(3), k(5), k(7), k(11), k(13), k(17));
      expect(form).toBeGreaterThanOrEqual(0);
      expect(form).toBeLessThan(18);
    }
  });

  it('stands cypress in a strand’s water and hammock hardwoods on its dry ground', () => {
    expect(marshForm('strand', NaN, 0.5, 0.5, 0)).toBeNull();
    expect([11, 14, 15, 16]).toContain(marshForm('strand', -0.3, 0.5, 0.5, 0).species);
    expect([10, 11, 16, 17]).toContain(marshForm('strand', 0.4, 0.5, 0.5, 0).species);
    expect(marshForm('strand', -0.5, 0.5, 0.5, 0).stretch).toBeGreaterThan(marshForm('strand', 0.4, 0.5, 0.5, 0).stretch);
    expect(marshForm('glades', -0.1, 0.9, 0.5, 0).species).toBe(15);
    expect(marshForm('glades', -0.4, 0.2, 0.5, 0.5)).toBeNull();
  });
});

describe('a planet’s stand', () => {
  it('gives the same tree at the same place on every visit, and another planet another wood', () => {
    const a = standOf(forest, { scale: 4 }), b = standOf(forest, { scale: 4 });
    const other = standOf({ ...forest, astra: { seed: 12.5, temp: 288 } }, { scale: 4 });
    let same = 0;
    for (let i = 0; i < 300; i++) {
      expect(a.pick(i * 41.3, -i * 17.9, 100)).toBe(b.pick(i * 41.3, -i * 17.9, 100));
      same += Number(a.pick(i * 41.3, -i * 17.9, 100) === other.pick(i * 41.3, -i * 17.9, 100));
    }
    expect(same).toBeLessThan(200);
  });

  it('is a mixed wood: several forms on mild ground, none of them most of it', () => {
    const seen = count(standOf(forest, { scale: 4 }), () => 120);
    expect(seen.size).toBeGreaterThanOrEqual(6);
    expect(Math.max(...seen.values())).toBeLessThan(0.5 * 4000);
  });

  it('gathers its species in pockets a couple of hundred metres across', () => {
    const stand = standOf(forest, { scale: 4 });
    const share = (x0, z0) => {
      let pines = 0;
      for (let i = 0; i < 200; i++) pines += Number(TREE_FORMS[stand.pick(x0 + (i % 14) * 6, z0 + Math.floor(i / 14) * 6, 120)].conifer);
      return pines / 200;
    };
    const shares = Array.from({ length: 60 }, (_, i) => share(i * 613, i * 331));
    // (Astra moves the pine share by 0.27 across a pocket)
    expect(Math.max(...shares) - Math.min(...shares)).toBeGreaterThan(0.15);
  });

  it('puts coastal and Scots pine on the shore, and only there', () => {
    const stand = standOf(forest, { scale: 4 });
    expect(slugs(count(stand, () => 12)).sort()).toEqual(['coastal-pine', 'scots-pine']);
    expect(count(stand, () => 200).has(12)).toBe(false);
  });

  it('turns to firs toward the top of the planet’s relief', () => {
    const stand = standOf(forest, { scale: 4 });
    const low = count(stand, () => 60), top = count(stand, () => 415);
    expect((top.get(4) ?? 0)).toBeGreaterThan(5 * (low.get(4) ?? 0) + 100);
  });

  it('is spruce, birch and aspen on a cold world, and broadleaf on a warm one', () => {
    const cold = count(standOf({ ...forest, astra: { seed: 3, temp: 258 } }, { scale: 4 }), () => 100);
    const warm = count(standOf({ ...forest, astra: { seed: 3, temp: 296 } }, { scale: 4 }), () => 100);
    const conifers = (seen) => [...seen].reduce((sum, [i, n]) => sum + (TREE_FORMS[i].conifer ? n : 0), 0) / 4000;
    expect(conifers(cold)).toBeGreaterThan(0.7);
    expect(conifers(warm)).toBeLessThan(0.3);
    for (const i of cold.keys()) expect([0, 1, 4, 5, 6, 7, 8, 13]).toContain(i);
  });

  it('reads the place’s own climate: cypress in a swamp, cedar and white pine in the tall woods, evergreen oak in the hot ones', () => {
    const at = (biome, warm = 0.5, moist = 0.6) => standOf(forest, { scale: 4, sample: () => ({ biome, warm, moist }) });
    const swamp = count(at('swamp'), () => 40);
    for (const i of swamp.keys()) expect([10, 11, 14, 15, 16, 17]).toContain(i);
    const river = count(at('rivers'), () => 200);
    for (const i of river.keys()) expect([7, 10, 11]).toContain(i);
    const tall = count(at('redwoods'), () => 120);
    expect(((tall.get(13) ?? 0) + (tall.get(5) ?? 0)) / 4000).toBeGreaterThan(0.3);
    const hot = count(at('jungle', 0.9, 0.9), () => 120);
    for (const i of hot.keys()) expect([9, 10, 16, 17]).toContain(i);
    // (a cold corner of a mild world is boreal all the same)
    const north = count(at('woods', 0.05, 0.5), () => 120);
    expect((north.get(0) ?? 0) + (north.get(1) ?? 0)).toBeGreaterThan(1000);
  });

  it('lists every form its ground can give, the shore’s and the heights’ with the rest', () => {
    const stand = standOf(forest, { scale: 4 });
    const forms = stand.forms();
    expect(forms).toContain(12);
    expect(forms).toContain(4);
    expect(forms.length).toBeGreaterThan(8);
    for (const [form] of count(stand, (i) => (i % 5) * 100)) expect(forms).toContain(form);
    // (no sea, no shore pine)
    expect(standOf({ ...forest, water: null }, { scale: 4 }).forms()).not.toContain(12);
  });
});
