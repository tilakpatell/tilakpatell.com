import { describe, expect, it } from 'vitest';
import { TUFT, TUFT_COVERS, TUFT_WHERE, appearOf, fadeOf, tuftBase, tuftFull, tuftKindOn, tuftRadius, tuftRow, tuftsFor } from './tufts';
import { COVER_KIT, coverOf } from './landmarkTables';
import { coverWeight } from './growth';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { makeLeaf } from './leafMesh';
import { heightOn } from './sample';
import { MAX_DEPTH, leafOf, sizeAt } from './quadtree';
import { planetField } from './field';
import { rowSpecOf as generatedSpecOf } from './planetSpec';
import { rowSpecOf as planetSpecOf } from './fixtures/expanse.js';
import { lookupOf, randomSystems } from './fixtures/generated';

const rows = randomSystems(200, 7).flat();
const lookup = lookupOf(rows);
const all = rows.map((r) => generatedSpecOf(r.id, { expanse: lookup })).filter(Boolean);
const specs = all.filter((s) => tuftRow(s));
const wet = specs.find((s) => s.water && s.flora?.family === 'forest');
const field = planetField(wet);
// (a chunk on land with a sea near it: the first, out from the spot, that grows tufts and has a chunk that grows none)
const land = (() => {
  for (let r = 2; r < 200; r += 3)
    for (let a = 0; a < 16; a++) {
      const ix = Math.round(Math.cos((a / 16) * Math.PI * 2) * r), iz = Math.round(Math.sin((a / 16) * Math.PI * 2) * r);
      if (tuftsFor(wet, { ix, iz }, { field, tier: 'high', n: 65 }).length > 30) return { ix, iz };
    }
  return { ix: 0, iz: 0 };
})();
// (chunks round that one)
const around = (spec, f, reach = 4) => {
  const out = [];
  for (let iz = -reach; iz < reach; iz++) for (let ix = -reach; ix < reach; ix++) out.push(...tuftsFor(spec, { ix: land.ix + ix, iz: land.iz + iz }, { field: f, tier: 'high', n: 65 }));
  return out;
};

describe('tufts', () => {
  it('shares the seeded cover’s biome weights with distant terrain', () => {
    const row = { where: { meadow: 0.63, jungle: 0, dunes: 1 } };
    expect(coverWeight(null, 'meadow')).toBe(0);
    expect(coverWeight(row, 'meadow')).toBe(0.63);
    expect(coverWeight(row, 'jungle')).toBe(0);
    expect(coverWeight(row, 'dunes')).toBe(0);
    expect(coverWeight(row, 'woods')).toBe(1);
  });

  it('grows on a generated world with cover only, never on low or on hand-built terrain', () => {
    expect(specs.length).toBeGreaterThan(10);
    expect(tuftRadius('low')).toBe(0);
    expect(tuftRadius('mid')).toBe(20);
    expect(tuftRadius('high')).toBe(90);
    expect(tuftRadius('ultra')).toBe(90);
    expect(tuftRadius('high', true)).toBe(20);
    expect([tuftFull('high'), tuftFull('ultra'), tuftFull('mid'), tuftFull('high', true)]).toEqual([20, 20, 10, 10]);
    // (Mid's 0.4 as thick as High's, before the tier's own density)
    expect(tuftBase(wet, 'mid') / tuftBase(wet, 'high')).toBeCloseTo(0.4 * 0.7, 2);
    expect(tuftBase(wet, 'low')).toBe(0);
    expect(tuftsFor(wet, { ix: 0, iz: 0 }, { field, tier: 'low' }).length).toBe(0);
    expect(tuftBase(wet, 'mid', true)).toBeCloseTo(tuftBase(wet, 'mid') / 2, 2);
    for (const id of ['endor', 'tatooine', 'kashyyyk']) expect(tuftRow(planetSpecOf(id))).toBe(null);
    const forest = planetSpecOf('e:1,0:0:1');
    expect(tuftRow(forest)).toMatchObject({ kind: 'debris', dry: true });
    expect(tuftBase(forest, 'high')).toBeGreaterThan(0);
    const bare = { ...wet, clutter: wet.clutter.map((c) => ({ ...c, dry: false })) };
    expect(tuftsFor(bare, { ix: 0, iz: 0 }, { field, tier: 'high' }).length).toBe(0);
  });

  it('uses cut-out kit covers and grows procedural blades on worlds with a grass row', () => {
    // (a cover's materials, from its file: every tufted one wears only `Leaves`, alpha-cut)
    const root = fileURLToPath(new URL('../../../../public/kit/', import.meta.url));
    const index = JSON.parse(readFileSync(`${root}naturemega/index.json`, 'utf8'));
    const materialsOf = (file) => {
      const b = readFileSync(`${root}naturemega/${file}`);
      return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')).materials.map((m) => m.name);
    };
    for (const c of Object.values(COVER_KIT).flat()) {
      const mats = materialsOf(index.models[c.name].file);
      expect(TUFT_COVERS.test(c.name), c.name).toBe(mats.every((m) => index.materials[m]?.leaf && index.materials[m]?.alpha === 'mask'));
    }
    const grass = all.filter((s) => s.clutter?.some((c) => c.kind === 'debris' && c.dry) && /^Grass_/.test(coverOf(s)?.name ?? ''));
    expect(grass.length).toBeGreaterThan(0);
    for (const s of grass) {
      expect(TUFT_COVERS.test(coverOf(s).name)).toBe(false);
      expect(tuftBase(s, 'high')).toBeGreaterThan(0);
      expect(tuftBase(s, 'mid', true)).toBeGreaterThan(0);
      expect(tuftBase(s, 'low')).toBe(0);
    }
    const s = { ...grass[0], pois: [], water: null };
    const flat = { heightAt: () => 8 };
    expect(tuftsFor(s, { ix: -1, iz: 1 }, { field: flat, tier: 'high' }).length).toBeGreaterThan(0);
    for (const type of ['ice', 'desert', 'lava', 'rock']) expect(tuftRow({ ...s, type })).toBeNull();
    expect(tuftRow({ ...s, astra: { air: 0 } })).toBeNull();
  });

  it('gates each kind by tier: a fern or a plant on every tier but Low, clover on High and Ultra only', () => {
    expect(Object.keys(TUFT_WHERE).sort()).toEqual(['Clover', 'Fern', 'Grass', 'Plant']);
    for (const name of ['Fern_1', 'Fern_2', 'Plant_4', 'Plant_1_Big', 'Grass_Common_Short']) {
      for (const tier of ['mid', 'high', 'ultra']) expect(tuftKindOn(name, tier), `${name} ${tier}`).toBe(true);
      expect(tuftKindOn(name, 'mid', true)).toBe(true);
    }
    expect([tuftKindOn('Clover_1', 'high'), tuftKindOn('Clover_1', 'ultra')]).toEqual([true, true]);
    expect([tuftKindOn('Clover_1', 'mid'), tuftKindOn('Clover_1', 'high', true), tuftKindOn('Grass_Common_Short', 'low')]).toEqual([false, false, false]);
    // Clover plants stay off on Mid. Their understory still grows blades.
    const many = randomSystems(1500, 11).flat();
    const more = lookupOf(many);
    const find = (re) => {
      for (const r of many) {
        const s = generatedSpecOf(r.id, { expanse: more });
        if (s && tuftRow(s) && re.test(coverOf(s).name)) return s;
      }
      return null;
    };
    const clover = find(/^Clover_/);
    const fern = find(/^Fern_/);
    expect(clover && fern).toBeTruthy();
    expect(tuftBase(clover, 'mid')).toBe(0);
    expect(tuftBase(clover, 'high', true)).toBe(0);
    expect(tuftBase(clover, 'high')).toBeGreaterThan(0);
    const flat = { heightAt: () => 40 };
    const onMeadow = { ...clover, pois: [], water: null };
    expect(tuftsFor(onMeadow, { ix: 0, iz: 0 }, { field: flat, tier: 'mid' }).length).toBeGreaterThan(0);
    expect(tuftBase(fern, 'mid')).toBeGreaterThan(0);
  });

  it('keeps the same root positions on light and heavy hardware, with a shorter draw on touch', () => {
    const forest = { ...planetSpecOf('e:1,0:0:1'), pois: [], water: null };
    const roots = (tier, touch) => tuftsFor(forest, { ix: 0, iz: 0 }, { field: { heightAt: () => 40 }, tier, touch });
    const desktop = roots('ultra', false);
    const tablet = roots('mid', true);
    expect(tablet.length / 6).toBeGreaterThan(45);
    expect(tablet.length).toEqual(desktop.length);
    for (let i = 0; i < tablet.length; i += 6) {
      expect(tablet.slice(i, i + 5)).toEqual(desktop.slice(i, i + 5));
      expect(tablet[i + 5]).toBe(20);
    }
  });

  it('is the same on every load, one a cell at most, each in its own cell and chunk', () => {
    const a = tuftsFor(wet, land, { field, tier: 'high', n: 65 });
    expect(a.length).toBeGreaterThan(0);
    expect(tuftsFor(wet, land, { field: planetField(wet), tier: 'high', n: 65 })).toEqual(a);
    const cells = new Set();
    for (let r = 0; r < a.length; r += 6) {
      const cx = Math.floor(a[r] / TUFT.cell), cz = Math.floor(a[r + 2] / TUFT.cell);
      expect(Math.floor(a[r] / TUFT.chunk)).toBe(land.ix);
      expect(Math.floor(a[r + 2] / TUFT.chunk)).toBe(land.iz);
      expect(cells.has(`${cx},${cz}`)).toBe(false);
      cells.add(`${cx},${cz}`);
    }
    expect(cells.size).toBeLessThanOrEqual((TUFT.chunk / TUFT.cell) ** 2);
  });

  it('grows thicker, taller patches on moist soil at the same anchors, clearing pads and bare biomes', () => {
    const s = { ...wet, water: null, pois: [{ at: [0, 0], r: 10, edge: 80 }] };
    const patch = (moist, rock, biome = 'meadow') => {
      const flat = {
        heightAt: () => 10,
        biomeAt: () => 0,
        groundAt(x, z, step, climate) {
          climate.set([128, moist, rock, 0]);
          return { h: 10 };
        },
      };
      const clutter = [{ kind: 'debris', dry: true }];
      const rows = tuftsFor({ ...s, clutter, biomes: [{ id: biome }] }, { ix: 0, iz: 0 }, { field: flat, tier: 'high', n: 65 });
      const anchors = new Map();
      for (let i = 0; i < rows.length; i += 6) {
        expect(Math.hypot(rows[i], rows[i + 2])).toBeGreaterThanOrEqual(10);
        anchors.set(`${rows[i]},${rows[i + 2]}`, rows[i + 4]);
      }
      return anchors;
    };
    const green = patch(255, 0), stony = patch(0, 255);
    expect(stony.size).toBeGreaterThan(0);
    expect(green.size).toBeGreaterThan(1.5 * stony.size);
    for (const [key, size] of stony) expect(green.get(key)).toBeGreaterThan(size);
    for (const id of ['desert', 'dunes', 'volcano', 'deep', 'reef', 'shoals']) expect(patch(255, 0, id).size).toBe(0);
  });

  it('thins by each cell’s own threshold: a tuft shown at a distance shows at every nearer one, and fades in', () => {
    const base = 0.8;
    for (const radius of [20, 30, 90])
      for (let u = 0; u < 1; u += 0.013) {
        const appear = appearOf(u, base, radius);
        if (u >= base) {
          expect(appear).toBe(-1);
          continue;
        }
        expect(appear).toBeGreaterThanOrEqual(Math.min(TUFT.near, radius) - 1e-9);
        expect(appear).toBeLessThanOrEqual(radius);
        let was = 0;
        for (let d = radius + 5; d >= 0; d -= 0.5) {
          const f = fadeOf(d, appear);
          expect(f).toBeGreaterThanOrEqual(was);
          was = f;
        }
        // (whole by FADE in from its appear, nothing at it)
        expect(fadeOf(appear, appear)).toBe(0);
        expect(fadeOf(appear - TUFT.fade, appear)).toBe(1);
      }
    // (the eye's share at NEAR is the base, at the radius a quarter of it)
    const share = (d, radius) => {
      let n = 0;
      for (let i = 0; i < 4000; i++) if (appearOf((i + 0.5) / 4000, base, radius) > d) n++;
      return n / 4000;
    };
    expect(share(TUFT.near - 1, 90)).toBeCloseTo(base, 2);
    expect(share(89.9, 90)).toBeCloseTo(base * TUFT.keepFar, 2);
  });

  it('stands on the drawn ground, the finest leaf’s triangles', () => {
    for (const n of [33, 65]) {
      const t = tuftsFor(wet, land, { field, tier: n === 65 ? 'high' : 'mid', n });
      expect(t.length).toBeGreaterThan(0);
      const size = sizeAt(MAX_DEPTH);
      const leaves = new Map();
      for (let r = 0; r < t.length; r += 6) {
        const ix = Math.floor(t[r] / size), iz = Math.floor(t[r + 2] / size);
        const key = `${ix},${iz}`;
        if (!leaves.has(key)) {
          const leaf = leafOf(MAX_DEPTH, ix, iz);
          leaves.set(key, { leaf, heights: makeLeaf(wet, leaf, { n, field, tier: 'mid' }).heights });
        }
        const { leaf, heights } = leaves.get(key);
        expect(t[r + 1]).toBeCloseTo(heightOn(leaf, heights, n, t[r], t[r + 2]), 2);
      }
    }
  });

  it('keeps the cover’s rules: over the sea, off the steep, off the places, out of the biomes it leaves', () => {
    const all = around(wet, field);
    expect(all.length).toBeGreaterThan(200);
    for (let r = 0; r < all.length; r += 6) {
      expect(all[r + 1]).toBeGreaterThanOrEqual(wet.water.level + 0.3 - 1e-4);
      const x = all[r], z = all[r + 2];
      const slope = Math.hypot((field.heightAt(x + 1, z) - field.heightAt(x - 1, z)) / 2, (field.heightAt(x, z + 1) - field.heightAt(x, z - 1)) / 2);
      expect(slope).toBeLessThanOrEqual(0.7);
      for (const p of wet.pois ?? []) expect(Math.hypot(x - p.at[0], z - p.at[1])).toBeGreaterThanOrEqual(p.r);
    }
    // (a row kept from every biome grows none; one kept to all grows what it grew)
    const ids = wet.biomes.map((b) => b.id);
    const kept = (share) => ({ ...wet, clutter: wet.clutter.map((c) => (c.kind === 'debris' ? { ...c, where: Object.fromEntries(ids.map((id) => [id, share])) } : c)) });
    expect(around(kept(0), field, 2).length).toBe(0);
    expect(around(kept(1), field, 2)).toEqual(around({ ...wet, clutter: wet.clutter.map((c) => (c.kind === 'debris' ? { ...c, where: undefined } : c)) }, field, 2));
  });

  it('tufts the ground as thick as its base says, on open land', () => {
    // (a chunk's share of cells under the base: the eye's own density, before the rules drop any)
    const base = tuftBase(wet, 'high');
    expect(base).toBeGreaterThan(0.2);
    let shown = 0, cells = 0;
    for (let iz = -4; iz < 4; iz++)
      for (let ix = -4; ix < 4; ix++) {
        const t = tuftsFor(wet, { ix: land.ix + ix, iz: land.iz + iz }, { field, tier: 'high', n: 65 });
        cells += (TUFT.chunk / TUFT.cell) ** 2;
        shown += t.length / 6;
      }
    expect(shown / cells).toBeLessThanOrEqual(base + 0.02);
    expect(shown / cells).toBeGreaterThan(base * 0.3);
  });
});
