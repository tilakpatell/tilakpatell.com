import { describe, expect, it } from 'vitest';
import { BIOME_TINT, MARK_PULL, biomeTints, paintAt, paintOf, tintAt, tintOf } from './biomeTint';
import { weightsAt } from './biomes';
import { leanColour } from './biomeSets';
import { groundColour } from './orbitMap';
import { sphereField } from './sphereField';
import { chartOf, dirOfUv } from './sphere';
import { ROUND_ROUGH, roundBiomes } from './planetTables';
import { rowSpecOf as specWith } from './planetSpec';
import { lookupOf, randomDirs, randomSystems, roundSpec } from './fixtures/generated';
import { rowSpecOf as planetSpecOf } from './fixtures/expanse.js';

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
    // (a generated biome leans by its own lean, ./biomeSets.js: the slot's colour of the ground's palette, turned)
    const i2 = ocean.biomes.findIndex((b) => b.lean[0] === 'accent');
    expect(i2).toBeGreaterThanOrEqual(0);
    const hex = leanColour(ocean.ground.palette, ocean.biomes[i2].lean);
    expect(hex).not.toBe(leanColour(ocean.palette, ocean.biomes[i2].lean));
    expect(biomeTints(ocean)[i2].slice(0, 3)).toEqual([1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16)));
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

describe('paintOf: the tint with the land’s marks over it', () => {
  const spec = roundSpec({ type: 'rock', kind: 'mesas' });
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const dir = randomDirs(1, 3)[0];
  const w = weightsAt(spec.biomes, ...sphereField(spec).climateAt(dir));

  it('is the tint where the land has no mark, and nothing on a plane planet', () => {
    expect(paintOf(spec, w)).toEqual(tintOf(spec, w));
    expect(paintOf(spec, w, 0, 0)).toEqual(tintOf(spec, w));
    expect(paintOf(planetSpecOf('hoth'), [1], 1, 1)).toEqual([0, 0, 0, 0]);
  });

  it('is the palette’s rock on a wall: pulled MARK_PULL.rock of the way and more, to within a byte or two of it', () => {
    const p = paintOf(spec, w, 1, 0);
    expect(p[3]).toBeGreaterThanOrEqual(MARK_PULL.rock - 1 / 255);
    // what the ground wears there: its own colour leaned p[3] toward p's
    const rock = hex(spec.palette.rock);
    const worn = groundColour(spec, { h: 50, slope: 0, tint: p }).rgb;
    const bare = groundColour(spec, { h: 50, slope: 0, tint: tintOf(spec, w) }).rgb;
    const off = (c) => Math.max(...c.map((v, i) => Math.abs(v - rock[i] * 0.99)));
    expect(off(worn)).toBeLessThan(off(bare));
    expect(off(worn)).toBeLessThanOrEqual(40);
  });

  it('leans a silted floor toward the deep, less than a wall leans to rock, and holds its pull to a byte', () => {
    const withDeep = { ...spec, ground: { palette: { ...spec.palette, deep: '#201810' } } };
    const p = paintOf(withDeep, w, 0, 1);
    const t = tintOf(withDeep, w);
    expect(p[3]).toBeGreaterThan(t[3]);
    expect(p[3]).toBeLessThan(paintOf(withDeep, w, 1, 0)[3]);
    expect(Number.isInteger(Math.round(p[3] * 255 * 1e6) / 1e6)).toBe(true);
    // (no deep in the palette: no pull, the low is the land's own colour)
    const noDeep = { ...spec, ground: { palette: { low: spec.palette.low, high: spec.palette.high, rock: spec.palette.rock } } };
    expect(paintOf(noDeep, w, 0, 1)).toEqual(tintOf(noDeep, w));
  });

  it('grows with the mark, never stepping: a wall fades into the land round it', () => {
    let last = paintOf(spec, w, 0, 0)[3];
    for (let r = 0.05; r <= 1.0001; r += 0.05) {
      const k = paintOf(spec, w, r, 0)[3];
      expect(k).toBeGreaterThanOrEqual(last);
      expect(k - last).toBeLessThan(0.08);
      last = k;
    }
  });

  it('is what the field paints there: paintAt(spec, dir) from the field’s own marks', () => {
    for (const d of randomDirs(200, 23)) {
      const g = sphereField(spec).groundAt(d);
      expect(paintAt(spec, d)).toEqual(paintOf(spec, g.w, g.rock, g.sed));
    }
    expect(paintAt(planetSpecOf('hoth'), [0, 1, 0])).toEqual([0, 0, 0, 0]);
  });
});

describe('generated soil and plant cover', () => {
  const forest = planetSpecOf('e:1,0:0:1');
  const view = (spec, id, rock = 0) => {
    const weights = spec.biomes.map((b) => Number(b.id === id));
    expect(weights).toContain(1);
    return groundColour(spec, { h: 80, slope: 0, tint: paintOf(spec, weights, rock) }).rgb;
  };

  it('gets its distant green from the cover planted there and keeps bare biomes clear', () => {
    const cleared = { ...forest, clutter: [] };
    const airless = { ...forest, astra: { ...forest.astra, air: 0 } };
    const planted = view(forest, 'plains');
    const bare = view(cleared, 'plains');
    expect(planted[1]).toBeGreaterThan(planted[0] + 20);
    expect(bare[0]).toBeGreaterThan(bare[1]);
    expect(view(airless, 'plains')).toEqual(bare);
    expect(view({ ...forest, flora: { ...forest.flora, density: 0 } }, 'plains')).toEqual(bare);
    expect(view(forest, 'desert')).toEqual(view(cleared, 'desert'));
    expect(view(forest, 'redwoods')[1]).toBeLessThan(planted[1] - 15);
    const wall = view(forest, 'plains', 1);
    expect(wall[1] - wall[0]).toBeLessThan(10);
  });

  it('keeps exposed sand and rock mineral where the original palette has a green cast', () => {
    for (const id of ['e:1,0:0:6', 'e:1,0:0:4']) {
      const spec = planetSpecOf(id);
      const original = { ...spec.ground.palette };
      for (const b of spec.biomes) {
        const [r, g] = view(spec, b.id);
        expect(r).toBeGreaterThan(g);
      }
      expect(spec.ground.palette).toEqual(original);
    }
  });
});
