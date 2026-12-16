import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { LEVELS, OUT, SIZES, SPECIES, SPRAYS, credits, kept, mapName, modelCredits, pieces, sizesFor, split } from './astra-plants.mjs';

describe('Astra’s sourced plants', () => {
  it('names every form once, with its model, its title and what it is in a stand', () => {
    const uids = new Set();
    for (const [kind, s] of Object.entries(SPECIES)) {
      expect(kind).toMatch(/^[a-z][a-z-]+$/);
      expect(s.licence).toMatch(/^CC (BY|0)/);
      expect(new Set(s.forms.map((f) => f.slug)).size).toBe(s.forms.length);
      for (const f of s.forms) {
        expect(f.uid).toMatch(/^[0-9a-f]{32}$/);
        expect(uids.has(f.uid), f.uid).toBe(false);
        uids.add(f.uid);
        expect(f.title.length).toBeGreaterThan(8);
        expect(f.role.length).toBeGreaterThan(4);
      }
    }
  });
  it('keeps fewer triangles at each level, and never over a level’s most', () => {
    expect(Object.keys(LEVELS)).toEqual(['near', 'mid', 'far']);
    for (const source of [300, 78337, 723120, 3e6]) {
      const [near, mid, far] = ['near', 'mid', 'far'].map((l) => kept(source, l));
      expect(near).toBeGreaterThanOrEqual(mid);
      expect(mid).toBeGreaterThanOrEqual(far);
      for (const l of Object.keys(LEVELS)) expect(kept(source, l)).toBeLessThanOrEqual(LEVELS[l].most);
    }
    expect(kept(78337, 'near')).toBe(78337);
    expect(SIZES[0]).toBe(4096);
    // a map is written at every size up to its own, never enlarged into a second file
    expect(sizesFor(8192)).toEqual([4096, 2048]);
    expect(sizesFor(2048)).toEqual([2048]);
    expect(sizesFor(256)).toEqual([2048]);
  });
  it('thins a crown by whole pieces, evenly, and keeps one of a mesh that has few', () => {
    // 100 separate triangles, then two that share an edge (one piece)
    const idx = [];
    for (let t = 0; t < 100; t++) idx.push(3 * t, 3 * t + 1, 3 * t + 2);
    idx.push(300, 301, 302, 301, 302, 303);
    const p = pieces(idx, 304, 0.25);
    expect(p.count).toBe(101);
    expect(p.of[100]).toBe(p.of[101]);
    const keptCount = [...p.keep].reduce((a, b) => a + b, 0);
    expect(keptCount).toBeGreaterThan(18);
    expect(keptCount).toBeLessThan(32);
    // no long run dropped or kept: the thinning is spread through the mesh
    let run = 0, longest = 0;
    for (const k of p.keep) { run = k ? 0 : run + 1; longest = Math.max(longest, run); }
    expect(longest).toBeLessThan(8);
    expect([...pieces([0, 1, 2], 3, 0.001).keep]).toEqual([1]);
    expect(SPRAYS.test('leaf-01c') && SPRAYS.test('twig-02') && !SPRAYS.test('bark')).toBe(true);
  });
  it('gives a thinned level mostly to its leaves, and what one kind cannot use to the others', () => {
    const have = { leaf: 66000, twig: 137000, wood: 56000 };
    const far = split(have, 8000, LEVELS.far.split);
    const tris = (s) => Object.keys(have).reduce((n, k) => n + have[k] * s[k], 0);
    expect(Math.abs(tris(far) - 8000)).toBeLessThan(2);
    expect(far.leaf * have.leaf).toBeGreaterThan(0.7 * 8000);
    expect(far.twig).toBeLessThan(far.leaf);
    // a snag has no leaves: its triangles go to twigs and wood, all 8,000 of them
    const snag = split({ leaf: 0, twig: 20000, wood: 120000 }, 8000, LEVELS.far.split);
    expect(snag.leaf).toBe(1);
    expect(Math.abs(20000 * snag.twig + 120000 * snag.wood - 8000)).toBeLessThan(2);
    // a kind with fewer than its part is kept whole
    expect(split({ leaf: 100, twig: 50000, wood: 50000 }, 8000, LEVELS.far.split).leaf).toBe(1);
    for (const l of Object.values(LEVELS)) expect(l.split.leaf + l.split.twig + l.split.wood).toBeCloseTo(1);
  });
  it('names a map by its material, without the author’s species prefix', () => {
    expect(mapName('Quercus_rub_bark')).toBe('bark');
    expect(mapName('Quercus_rub_leaf_01c')).toBe('leaf-01c');
    expect(mapName('Quercus_rub_br_cut_02')).toBe('br-cut-02');
    expect(mapName('bark')).toBe('bark');
  });
  it('credits every form in the assets page: its link, its author and its licence', () => {
    const table = credits();
    const pageText = readFileSync('docs/assets/astra-plants.md', 'utf8');
    for (const s of Object.values(SPECIES)) for (const f of s.forms) {
      expect(table).toContain(`https://sketchfab.com/3d-models/${f.uid}`);
      expect(pageText, f.title).toContain(`https://sketchfab.com/3d-models/${f.uid}`);
    }
    expect(pageText).toContain(table);
    expect(table).toContain('creativecommons.org/licenses/by/4.0');
    // and in the site's own list, which the credits page and CREDITS.md are made from
    const site = JSON.parse(readFileSync('src/data/modelCredits.json', 'utf8'));
    // (all of them once a stand draws them, none before: that list holds only what a page draws and credits)
    const listed = Object.keys(modelCredits()).filter((key) => site[key]);
    expect([0, Object.keys(modelCredits()).length]).toContain(listed.length);
    for (const key of listed) expect(site[key], key).toEqual(modelCredits()[key]);
  });
  it('holds what the index says it packed', () => {
    for (const [kind, s] of Object.entries(SPECIES)) {
      const dir = `${OUT}/${kind}`;
      const index = JSON.parse(readFileSync(`${dir}/index.json`, 'utf8'));
      expect(Object.keys(index.forms)).toEqual(s.forms.map((f) => f.slug));
      for (const [slug, form] of Object.entries(index.forms)) {
        expect(form.height, slug).toBeGreaterThan(0.2);
        for (const level of Object.keys(LEVELS)) {
          expect(existsSync(`${dir}/${slug}.${level}.glb`), `${slug}.${level}`).toBe(true);
          expect(form.triangles[level]).toBeLessThanOrEqual(LEVELS[level].most);
          expect(form.triangles[level]).toBeGreaterThan(500);
        }
      }
      for (const [name, m] of Object.entries(index.materials)) for (const size of m.sizes) {
        // (a material with no colour map in its source is its `colour` factor and its normal map alone)
        if (m.colour) expect(m.colour).toHaveLength(3);
        else expect(existsSync(`${dir}/maps/${name}.${size}.webp`), name).toBe(true);
        if (m.normal) expect(existsSync(`${dir}/maps/${name}_n.${size}.webp`), `${name}_n`).toBe(true);
      }
    }
  });
});
