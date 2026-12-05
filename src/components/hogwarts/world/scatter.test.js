import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import MEGAKIT from '../../../../public/kit/naturemega/index.json';
import KIT from '../../../../public/kit/hogwarts/index.json';
import { CLEAR, MESHY_PACK, ROWS, TREES, placementsFor, rngOf } from './scatter';
import { bakeLand } from './land';
import { LAKE } from './terrain';

// (a coarse bake: the rule is the same, the test a tenth of a second)
const land = bakeLand({ step: 20 });

// the materials a kit model wears, by name (its file's glTF JSON chunk: the mesh of the model's name)
const materialsOf = (model) => {
  const b = readFileSync(new URL(`../../../../public/kit/hogwarts/${KIT.models[model].file}`, import.meta.url));
  const j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
  return j.meshes.find((m) => m.name === model).primitives.map((p) => j.materials[p.material].name);
};

describe('what grows on the grounds', () => {
  it('names only the kit’s models, and tints only its materials', () => {
    for (const row of ROWS) {
      expect(MEGAKIT.models[row.model]).toBeDefined();
      for (const name of Object.keys(row.tint ?? {})) expect(MEGAKIT.materials[name]).toBeDefined();
    }
  });

  it('tints what a tinted model wears: every leaf of it, and its bark where the tint names a bark', () => {
    for (const row of ROWS) {
      if (!row.tint) continue;
      const keys = Object.keys(row.tint);
      for (const name of materialsOf(row.model)) {
        if (name.startsWith('Leaves') || (name.startsWith('Bark') && keys.some((k) => k.startsWith('Bark')))) expect(keys, `${row.model} ${name}`).toContain(name);
      }
    }
  });

  it('places a cell the same way every time', () => {
    expect(placementsFor(land, 2, 3)).toEqual(placementsFor(land, 2, 3));
    const a = rngOf(5);
    const b = rngOf(5);
    for (let i = 0; i < 10; i++) expect(a()).toBe(b());
  });

  it('keeps out of the water, off the worn ways and out of the castle and the buildings', () => {
    for (const [i, j] of [[3, 3], [2, 3], [1, 2], [4, 3], [0, 1], [5, 1]]) {
      for (const it of placementsFor(land, i, j)) {
        expect(land.heightAt(it.x, it.z)).toBeGreaterThan(LAKE);
        const row = ROWS.find((r) => r.model === it.model || r.meshy?.name === it.model);
        if (row.on === 'strand' || row.on === 'steep') continue;
        expect(land.pathAt(it.x, it.z)).toBeGreaterThan(0);
        for (const c of CLEAR.filter((c) => c.r)) if (c.at) expect(Math.hypot(it.x - c.at[0], it.z - c.at[1])).toBeGreaterThan(c.r - 1e-6);
      }
    }
  });

  it('grows the forest thick and the lawn open, and thins it on low', () => {
    const forest = placementsFor(land, 1, 1).filter((it) => it.model.includes('Pine')).length;
    const lawn = placementsFor(land, 4, 3).filter((it) => it.model.includes('Pine')).length;
    expect(forest).toBeGreaterThan(lawn * 5);
    expect(placementsFor(land, 1, 1, { tier: 'low' }).length).toBeLessThan(placementsFor(land, 1, 1).length);
  });

  it('thins mid and low as subsets of high, every tree on mid where high has it', () => {
    // (by place: low plants the kit's tree where mid and up plant the grounds' own)
    const key = (it) => `${it.x.toFixed(3)}:${it.z.toFixed(3)}`;
    for (const [i, j] of [[1, 1], [4, 3], [2, 3]]) {
      const high = new Set(placementsFor(land, i, j, { tier: 'high' }).map(key));
      const mid = placementsFor(land, i, j, { tier: 'mid' });
      const low = placementsFor(land, i, j, { tier: 'low' });
      for (const it of [...mid, ...low]) expect(high.has(key(it)), key(it)).toBe(true);
      const trees = (list) => list.filter((it) => TREES[it.model]).map(key).sort();
      expect(trees(mid)).toEqual(trees(placementsFor(land, i, j, { tier: 'high' })));
    }
  });

  it('plants the grounds’ own pine and oak in the lone trees’ places on mid and up, and the kit’s on low', () => {
    const own = JSON.parse(readFileSync(new URL('../../../../public/kit/hogwarts-trees/index.json', import.meta.url)));
    const ids = (tier) => [1, 2, 3, 4].flatMap((i) => [2, 3, 4].flatMap((j) => placementsFor(land, i, j, { tier })));
    const high = ids('high').filter((it) => it.pack === MESHY_PACK);
    expect(high.length).toBeGreaterThan(0);
    for (const it of high) {
      expect(own.models[it.model]).toBeDefined();
      expect(TREES[it.model].height).toBeCloseTo(own.models[it.model].height, 1);
      expect(it.tint).toBeNull();
    }
    expect(ids('low').some((it) => it.pack)).toBe(false);
    // (the oak as tall as the kit’s tree it stands in for; the pine no taller, its crown where the kit pine’s was)
    for (const row of ROWS.filter((r) => r.meshy)) {
      const [s0] = row.scale;
      const own = TREES[row.meshy.name].height * s0 * row.meshy.scale;
      if (row.meshy.name === 'OldOak') expect(own).toBeCloseTo(TREES[row.model].height * s0, 1);
      else expect(own).toBeLessThan(TREES[row.model].height * s0);
    }
    // (and none on a worn way or a place: there the kit’s smaller tree stands)
    for (const it of high) expect(land.pathAt(it.x, it.z)).toBeGreaterThan(2.9);
  });
});
