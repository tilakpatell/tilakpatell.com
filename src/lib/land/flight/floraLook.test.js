import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CROWN_DEEP, FLORA_MATERIALS, floraLookOf } from './floraLook';
import { COVER_KIT, FLORA_TRUNKS, clutterKitOf } from './landmarkTables';
import { rowSpecOf as specWith } from './planetSpec';
import { lookupOf, randomSystems } from './fixtures/generated';
import { rowSpecOf as planetSpecOf } from './fixtures/expanse.js';

const lin = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
const rows = randomSystems(300, 4).flat();
const lookup = lookupOf(rows);
const forests = rows.filter((r) => r.type === 'forest').slice(0, 12).map((r) => specWith(r.id, { expanse: lookup }));

describe('floraLookOf', () => {
  it('keeps authored kits and tints the buildable Expanse forest from its ground', () => {
    for (const id of ['hoth', 'endor', 'kashyyyk']) expect(floraLookOf(planetSpecOf(id))).toBeNull();
    expect(floraLookOf(null)).toBeNull();
    const spec = planetSpecOf('e:1,0:0:1');
    expect(floraLookOf(spec).rock).toBe(spec.ground.palette.rock.toLowerCase());
  });

  it('colours a crown from the accent its ground wears, leaned toward its deep, and a boulder as its rock', () => {
    expect(forests.length).toBe(12);
    for (const spec of forests) {
      const look = floraLookOf(spec);
      const p = spec.ground.palette;
      const a = lin(p.accent), d = lin(p.deep), c = lin(look.crown);
      // (to a byte's rounding, unless the crown was lifted out of the dark)
      const want = a.map((v, i) => v + (d[i] - v) * CROWN_DEEP);
      const lifted = 0.2126 * want[0] + 0.7152 * want[1] + 0.0722 * want[2] < 0.035;
      if (!lifted) for (let i = 0; i < 3; i++) expect(Math.abs(c[i] - want[i])).toBeLessThan(0.01);
      expect(look.rock).toBe(p.rock.toLowerCase());
      expect(look.tones[0].every((v, i) => v < look.tones[1][i] || v === 0)).toBe(true);
    }
  });

  it('is the planet’s own: two forests’ crowns differ, and the same spec answers the same look', () => {
    expect(new Set(forests.map((s) => floraLookOf(s).crown)).size).toBeGreaterThan(8);
    expect(floraLookOf(forests[0])).toBe(floraLookOf(forests[0]));
  });

  it('never leaves a crown a hole in the picture', () => {
    const dark = { round: { radius: 1 }, ground: { palette: { low: '#000000', high: '#010101', rock: '#101010', accent: '#020202', deep: '#000000' } } };
    const c = lin(floraLookOf(dark).crown);
    expect(0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]).toBeGreaterThan(0.02);
  });

  it('recolours every material a cover wears, so no cover keeps the kit’s own green', () => {
    const root = fileURLToPath(new URL('../../../../public/kit/', import.meta.url));
    const materialsOf = (path) => {
      const b = readFileSync(path);
      return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')).materials.map((m) => m.name);
    };
    for (const list of Object.values(COVER_KIT)) {
      for (const c of list) {
        const index = JSON.parse(readFileSync(`${root}${c.kit}/index.json`, 'utf8'));
        for (const name of materialsOf(`${root}${c.kit}/${index.models[c.name].file}`)) expect(FLORA_MATERIALS[c.kit].cover, `${c.name}/${name}`).toContain(name);
      }
    }
  });

  it('recolours materials the kits have: every name in the pack’s index, and every tree a generated forest stands', () => {
    const root = fileURLToPath(new URL('../../../../public/kit/', import.meta.url));
    for (const [pack, m] of Object.entries(FLORA_MATERIALS)) {
      const index = JSON.parse(readFileSync(`${root}${pack}/index.json`, 'utf8'));
      for (const name of [...m.leaves, ...m.cover, ...m.rocks]) expect(index.materials[name], `${pack}/${name}`).toBeTruthy();
      const look = floraLookOf(forests[0]);
      expect(Object.keys(look.tints[pack]).sort()).toEqual([...m.leaves, ...m.cover, ...m.rocks].sort());
    }
    // (a generated forest's trees are FLORA_TRUNKS' and its type's: each of the nature pack's has leaves the look names)
    const families = { giantpine: 'Leaves_GiantPine', commontree: 'Leaves_NormalTree', tallthick: 'Leaves_TallThick', twistedtree: 'Leaves_TwistedTree', pine: 'Leaves_Pine', birch: 'Leaves_Birch' };
    const index = JSON.parse(readFileSync(`${root}naturemega/index.json`, 'utf8'));
    for (const t of [...FLORA_TRUNKS, clutterKitOf(forests[0]).trunk]) {
      if (t.kit !== 'naturemega') continue;
      expect(FLORA_MATERIALS.naturemega.leaves).toContain(families[index.models[t.name].family]);
    }
  });
});
