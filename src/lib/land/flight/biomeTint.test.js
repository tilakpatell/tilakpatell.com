import { describe, expect, it } from 'vitest';
import { BIOME_TINT, biomeTints, tintAt, tintOf } from './biomeTint';
import { weightsAt } from './biomes';
import { groundColour } from './orbitMap';
import { sphereField } from './sphereField';
import { chartOf, dirOfUv } from './sphere';
import { ROUND_ROUGH, roundBiomes } from './planetTables';
import { planetSpecOf as specWith } from './planetSpec';
import { lookupOf, randomDirs, randomSystems, roundSpec } from './fixtures/generated';
import { planetSpecOf } from './fixtures/expanse.js';

const SLOTS = ['low', 'high', 'rock', 'accent', 'deep'];
const bytesOf = (t) => [t[0], t[1], t[2], Math.round(t[3] * 255)];

describe('BIOME_TINT', () => {
  it('has a tint for every biome a round planet has', () => {
    // (a family with round ground is one ROUND_ROUGH gives roughness to: the giants have none)
    expect(Object.keys(BIOME_TINT).sort()).toEqual(Object.keys(ROUND_ROUGH).sort());
    for (const family of Object.keys(ROUND_ROUGH)) {
      for (const { id } of roundBiomes(family)) {
        const row = BIOME_TINT[family][id];
        expect(row, `${family} ${id}`).toBeDefined();
        const [slot, k] = row;
        expect(SLOTS, `${family} ${id}`).toContain(slot);
        expect(k).toBeGreaterThanOrEqual(0);
        expect(k).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('biomeTints and tintAt', () => {
  it('tints only round planets', () => {
    const hoth = planetSpecOf('hoth');
    expect(biomeTints(hoth)).toBeNull();
    expect(tintAt(hoth, [0, 1, 0])).toEqual([0, 0, 0, 0]);
    expect(tintOf(hoth, [1])).toEqual([0, 0, 0, 0]);
  });

  it('tints by the biomes’ weights as tintAt does, given them', () => {
    const spec = roundSpec({ type: 'forest', kind: 'continents' });
    const f = sphereField(spec);
    for (const d of randomDirs(60, 4)) expect(tintOf(spec, weightsAt(spec.biomes, ...f.climateAt(d)))).toEqual(tintAt(spec, d));
  });

  it('gives one tint a biome, from the palette the ground wears', () => {
    const spec = roundSpec({ type: 'desert', kind: 'dunes' });
    const tints = biomeTints(spec);
    expect(tints).toHaveLength(spec.biomes.length);
    for (const t of tints) {
      expect(t).toHaveLength(4);
      for (const c of t.slice(0, 3)) expect(Number.isInteger(c) && c >= 0 && c <= 255).toBe(true);
    }
    // desert's dunesea leans toward its high, the ground's own (#efd9a8 on the template)
    const i = spec.biomes.findIndex((b) => b.id === 'dunesea');
    expect(tints[i]).toEqual([0xef, 0xd9, 0xa8, BIOME_TINT.desert.dunesea[1]]);
    // the same object twice: a leaf's thousand vertices build them once
    expect(biomeTints(spec)).toBe(tints);
  });

  it('takes a slot the palette lacks as the ground shader does, still pulling', () => {
    // (the hand-made spec's palette is the template's, with no deep: the shader draws its low there)
    const spec = roundSpec({ type: 'forest', kind: 'continents' });
    expect(spec.palette.deep).toBeUndefined();
    const i = spec.biomes.findIndex((b) => b.id === 'redwoods');
    expect(biomeTints(spec)[i]).toEqual([0x3f, 0x5a, 0x30, BIOME_TINT.forest.redwoods[1]]);
    // and a generated planet's ground palette is the one read, not its variety's: an ocean's accent is its land's
    const rows = randomSystems(200, 6).flat();
    const ocean = specWith(rows.find((r) => r.type === 'ocean').id, { expanse: lookupOf(rows) });
    expect(ocean.ground.palette.accent).not.toBe(ocean.palette.accent);
    const reef = ocean.biomes.findIndex((b) => b.id === 'reef');
    const hex = ocean.ground.palette.accent;
    expect(biomeTints(ocean)[reef].slice(0, 3)).toEqual([1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16)));
  });

  it('is each biome’s own where it alone holds the ground, and holds k to a byte', () => {
    const spec = roundSpec({ type: 'forest', kind: 'continents' });
    const f = sphereField(spec);
    const tints = biomeTints(spec);
    let whole = 0;
    for (const dir of randomDirs(400, 9)) {
      const t = tintAt(spec, dir);
      expect(Number.isInteger(Math.round(t[3] * 255 * 1e6) / 1e6)).toBe(true);
      const w = f.climateAt(dir);
      const b = spec.biomes.findIndex((x) => Math.hypot(w[0] - x.at[0], w[1] - x.at[1]) < x.reach * 0.6);
      if (b < 0 || spec.biomes.some((x, k) => k !== b && Math.hypot(w[0] - x.at[0], w[1] - x.at[1]) < x.reach)) continue;
      whole++;
      expect(bytesOf(t)).toEqual(bytesOf(tints[b]));
    }
    expect(whole).toBeGreaterThan(20);
  });

  it('blends between biomes without a seam', () => {
    const spec = roundSpec({ type: 'forest', kind: 'continents' });
    const { radius } = spec.round;
    let worst = 0;
    for (const dir of randomDirs(500, 2)) {
      const there = chartOf(dir, radius).toDir(4, 0);
      const a = bytesOf(tintAt(spec, dir));
      const b = bytesOf(tintAt(spec, there));
      worst = Math.max(worst, ...a.map((v, c) => Math.abs(v - b[c])));
    }
    expect(worst).toBeLessThanOrEqual(2);
  });

  it('shows the biomes apart', () => {
    const rows = randomSystems(400, 11).flat();
    const lookup = lookupOf(rows);
    const forests = rows.filter((r) => r.type === 'forest').slice(0, 10).map((r) => specWith(r.id, { expanse: lookup }));
    expect(forests).toHaveLength(10);
    for (const spec of forests) {
      const f = sphereField(spec);
      const counts = spec.biomes.map(() => 0);
      for (let j = 0; j < 32; j++) for (let i = 0; i < 64; i++) counts[f.biomeAt(dirOfUv((i + 0.5) / 64, (j + 0.5) / 32))]++;
      const [a, b] = counts.map((n, i) => [n, i]).sort((x, y) => y[0] - x[0]).map(([, i]) => i);
      // the ground each wears at the middle of the palette's heights, flat: as the bake draws it
      const { hLow, hHigh } = spec.ground.palette;
      const at = { h: (hLow + hHigh) / 2, slope: 0 };
      const tints = biomeTints(spec);
      const ca = groundColour(spec, { ...at, tint: tints[a] }).rgb;
      const cb = groundColour(spec, { ...at, tint: tints[b] }).rgb;
      expect(Math.max(...ca.map((v, c) => Math.abs(v - cb[c]))), `${spec.id}: ${spec.biomes[a].id} against ${spec.biomes[b].id}`).toBeGreaterThanOrEqual(12);
    }
  });
});
