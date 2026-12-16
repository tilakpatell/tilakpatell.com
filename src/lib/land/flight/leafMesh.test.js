import { CLUTTER_FOOT, seatOn } from './seat.js';
import { describe, expect, it } from 'vitest';
import { CLUTTER_DEPTHS, CLUTTER_KINDS, DENSITY, SKIRT, SOLID, makeLeaf } from './leafMesh';
import { heightOn } from './sample';
import { leafOf } from './quadtree';
import { planetField } from './field';
import { planetSpecOf } from './planetSpec';
import { roundSpec } from './fixtures/generated';

const bare = { clutter: [], pois: [] };
const n = 9;
const ring = 4 * n - 4;

describe('makeLeaf', () => {
  it('keeps the spec’s constants', () => {
    expect(SKIRT).toBe(12);
    expect(CLUTTER_DEPTHS).toEqual([5, 6]);
    expect(DENSITY).toEqual({ low: 0.4, mid: 0.7, high: 1, ultra: 1 });
    expect(CLUTTER_KINDS).toEqual(['rock', 'spire', 'debris', 'trunk', 'hive', 'crystal', 'block', 'tower', 'slab', 'needle']);
  });

  it('lays flat ground flat, the skirt SKIRT under its edge', () => {
    const m = makeLeaf(bare, leafOf(6, 0, 0), { n, field: { heightAt: () => 5 } });
    for (let v = 0; v < n * n; v++) {
      expect(m.positions[v * 3 + 1]).toBe(5);
      expect(m.normals[v * 3]).toBeCloseTo(0, 9);
      expect(m.normals[v * 3 + 1]).toBe(1);
      expect(m.normals[v * 3 + 2]).toBeCloseTo(0, 9);
    }
    for (let v = n * n; v < n * n + ring; v++) expect(m.positions[v * 3 + 1]).toBe(5 - SKIRT);
  });

  it('puts every skirt vertex straight under an edge vertex', () => {
    const m = makeLeaf(bare, leafOf(6, 2, 1), { n, field: { heightAt: (x, z) => Math.sin(x * 0.02) * 40 + z * 0.05 } });
    const top = new Map();
    for (let v = 0; v < n * n; v++) top.set(`${m.positions[v * 3]},${m.positions[v * 3 + 2]}`, m.positions[v * 3 + 1]);
    for (let v = n * n; v < n * n + ring; v++) {
      const y = top.get(`${m.positions[v * 3]},${m.positions[v * 3 + 2]}`);
      expect(m.positions[v * 3 + 1]).toBeCloseTo(y - SKIRT, 4);
    }
  });

  it('closes a steep ravine at a coarse edge without changing contact heights', () => {
    const field = { heightAt: (x) => Math.max(0, 90 - Math.abs(x - 32) * 3) };
    const spec = { ...bare, round: {}, astra: {} };
    // The 32 m samples catch the crest between the neighbour's 64 m samples.
    const fine = makeLeaf(spec, leafOf(5, 0, 0), { n: 17, field });
    const coarse = makeLeaf(spec, leafOf(4, 0, -1), { n: 17, field });
    expect(fine.heights[1]).toBe(90);
    expect(coarse.heights[16 * 17]).toBe(0);
    expect(fine.positions[(17 * 17 + 1) * 3 + 1]).toBeLessThan(0);
    expect(fine.heights).toEqual(makeLeaf(bare, leafOf(5, 0, 0), { n: 17, field }).heights);
  });

  it('tilts the normals on a slope, at the edges too', () => {
    const m = makeLeaf(bare, leafOf(6, 0, 0), { n, field: { heightAt: (x) => x } });
    for (let v = 0; v < n * n; v++) {
      expect(m.normals[v * 3]).toBeCloseTo(-Math.SQRT1_2, 6);
      expect(m.normals[v * 3 + 1]).toBeCloseTo(Math.SQRT1_2, 6);
      expect(m.normals[v * 3 + 2]).toBeCloseTo(0, 6);
    }
  });

  it('sizes its buffers, every index a vertex', () => {
    const m = makeLeaf(bare, leafOf(5, 0, 0), { n, field: { heightAt: () => 0 } });
    const verts = n * n + ring;
    expect(m.positions.length).toBe(verts * 3);
    expect(m.normals.length).toBe(verts * 3);
    expect(m.indices.length).toBe((n - 1) ** 2 * 6 + ring * 6);
    for (const i of m.indices) expect(i).toBeLessThan(verts);
    expect(m.heights.length).toBe(n * n);
    expect(m.step).toBe(512 / (n - 1));
  });

  it('round-trips its heights through heightOn', () => {
    const leaf = leafOf(6, -3, 4);
    const m = makeLeaf(bare, leaf, { n, field: { heightAt: (x, z) => x * 0.3 - z * 0.1 } });
    for (let iz = 0; iz < n; iz++) for (let ix = 0; ix < n; ix++) expect(heightOn(leaf, m.heights, n, leaf.x0 + ix * m.step, leaf.z0 + iz * m.step)).toBe(m.heights[iz * n + ix]);
  });

  describe('on Hoth', () => {
    const hoth = planetSpecOf('hoth');
    const field = planetField(hoth);
    const poi = hoth.pois[0];
    // the depth-6 leaves round Echo Base
    const near = [];
    for (let iz = -6; iz <= 0; iz++) for (let ix = 3; ix <= 8; ix++) near.push(leafOf(6, ix, iz));

    it('scatters on the two finest depths only', () => {
      const fine = near.map((l) => makeLeaf(hoth, l, { n, field }));
      expect(fine.reduce((a, m) => a + m.clutter.length / 6, 0)).toBeGreaterThan(0);
      expect(makeLeaf(hoth, leafOf(4, 0, 0), { n, field }).clutter.length).toBe(0);
    });

    it('keeps clear of Echo Base, and sits on the drawn ground', () => {
      for (const leaf of near) {
        const m = makeLeaf(hoth, leaf, { n, field });
        for (let r = 0; r < m.clutter.length; r += 6) {
          const [x, y, z, , scale, kind] = m.clutter.subarray(r, r + 6);
          expect(Math.hypot(x - poi.at[0], z - poi.at[1])).toBeGreaterThanOrEqual(poi.r + poi.edge);
          // (on the lowest ground its footprint covers, never above the drawn ground under any of it:
          // ./seat.js's rule, so nothing hovers on a slope's high corner)
          const r0 = CLUTTER_FOOT[CLUTTER_KINDS[kind]] * scale;
          const under = [[0, 0], ...Array.from({ length: 8 }, (_, k) => [Math.cos((k / 8) * Math.PI * 2) * r0, Math.sin((k / 8) * Math.PI * 2) * r0])]
            .map(([dx, dz]) => heightOn(leaf, m.heights, n, x + dx, z + dz))
            .map((h, k) => (Number.isFinite(h) ? h : field.heightAt(x + (k ? Math.cos(((k - 1) / 8) * Math.PI * 2) * r0 : 0), z + (k ? Math.sin(((k - 1) / 8) * Math.PI * 2) * r0 : 0))));
          for (const h of under) expect(y).toBeLessThanOrEqual(h + 1e-3 + 0.01 * r0); // (rows are Float32; the drawn ground bends at its triangles' edges between the seat's points)
          // (and buried no deeper than a slope's hidden low between the seat's points asks)
          expect(y).toBeGreaterThan(Math.min(...under) - 0.1 * r0 - 0.01);
          expect(scale).toBeGreaterThanOrEqual(0.7);
          expect(scale).toBeLessThanOrEqual(1.3);
          expect(CLUTTER_KINDS[kind]).toBeTruthy();
        }
      }
    });

    it('keeps a depth-5 kind where it stood when its leaf splits', () => {
      const parent = leafOf(5, 10, 10);
      const spires = (m) => {
        const out = [];
        for (let r = 0; r < m.clutter.length; r += 6) if (CLUTTER_KINDS[m.clutter[r + 5]] === 'spire') out.push(`${m.clutter[r]},${m.clutter[r + 2]}`);
        return out;
      };
      const whole = spires(makeLeaf(hoth, parent, { n, field, tier: 'high' }));
      const parts = [0, 1].flatMap((dz) => [0, 1].flatMap((dx) => spires(makeLeaf(hoth, leafOf(6, 20 + dx, 20 + dz), { n, field, tier: 'high' }))));
      expect(parts.sort()).toEqual(whole.sort());
    });

    it('scatters fewer on a lower tier', () => {
      const count = (tier) => near.reduce((a, l) => a + makeLeaf(hoth, l, { n, field, tier }).clutter.length, 0);
      expect(count('low')).toBeLessThan(count('high'));
    });

    it('gives the same buffers twice', () => {
      const a = makeLeaf(hoth, near[3], { n, field });
      const b = makeLeaf(hoth, near[3], { n, field });
      for (const k of ['positions', 'normals', 'indices', 'heights', 'clutter']) expect(b[k]).toEqual(a[k]);
    });
  });

  it('places a planet’s own kinds by name, sized as its table says', () => {
    const kashyyyk = planetSpecOf('kashyyyk');
    const f = planetField(kashyyyk);
    let trunks = 0;
    for (let ix = 0; ix < 6; ix++) {
      const m = makeLeaf(kashyyyk, leafOf(5, 20 + ix, 7), { n, field: f, tier: 'high' });
      for (let r = 0; r < m.clutter.length; r += 6) {
        if (CLUTTER_KINDS[m.clutter[r + 5]] !== 'trunk') continue;
        trunks++;
        // (wroshyrs: 3.5 times a trunk's own size)
        expect(m.clutter[r + 4]).toBeGreaterThanOrEqual(0.7 * 3.5 - 1e-5);
        expect(m.clutter[r + 4]).toBeLessThanOrEqual(1.3 * 3.5 + 1e-5);
      }
    }
    expect(trunks).toBeGreaterThan(0);
    const unknown = { ...kashyyyk, clutter: [{ kind: 'dragon', perKm2: 900 }] };
    expect(makeLeaf(unknown, leafOf(6, 3, 3), { n, field: f }).clutter.length).toBe(0);
  });

  it('keeps a row to its biomes by their share: all where 1, none where 0 or left out, some between', () => {
    const spec = roundSpec({ type: 'forest', kind: 'continents' });
    const f = planetField(spec);
    const ids = spec.biomes.map((b) => b.id);
    const rows = (where) => {
      const s = { ...spec, clutter: [{ kind: 'trunk', perKm2: 400, depth: 5, ...(where ? { where } : {}) }] };
      const out = [];
      for (let ix = 0; ix < 4; ix++) out.push(...makeLeaf(s, leafOf(5, 30 + ix, 30), { n, field: f, tier: 'high' }).clutter);
      return out;
    };
    const all = rows(null);
    expect(all.length).toBeGreaterThan(60);
    expect(rows(Object.fromEntries(ids.map((id) => [id, 1])))).toEqual(all);
    expect(rows(Object.fromEntries(ids.map((id) => [id, 0])))).toEqual([]);
    expect(rows({})).toEqual([]);
    const some = rows(Object.fromEntries(ids.map((id) => [id, 0.3])));
    expect(some.length).toBeGreaterThan(0);
    expect(some.length).toBeLessThan(all.length * 0.5);
    // (a kept one is the same placement as without the rule: no draw added)
    const at = new Set();
    for (let r = 0; r < all.length; r += 6) at.add(`${all[r]},${all[r + 2]}`);
    for (let r = 0; r < some.length; r += 6) expect(at.has(`${some[r]},${some[r + 2]}`)).toBe(true);
  });

  it('keeps Astra groves on the same roots from the far hills to landing', () => {
    const spec = {
      ...roundSpec({ type: 'forest', kind: 'continents' }),
      astra: { seed: 277 },
      biomes: [{ id: 'redwoods' }, { id: 'meadow' }],
      clutter: [{ kind: 'trunk', perKm2: 33.4, depth: 5, where: { redwoods: 1, meadow: 0.12 } }],
    };
    const field = { heightAt: () => 12, biomeAt: () => 0 };
    const trees = (d, tier, f = field, s = spec) => {
      const all = [];
      const k = 2 ** (d - 4);
      for (let iz = 0; iz < k; iz++) for (let ix = -k; ix < 0; ix++) {
        const leaf = leafOf(d, ix, iz);
        const rows = makeLeaf(s, leaf, { n, field: f, tier }).clutter;
        for (let i = 0; i < rows.length; i += 6) all.push(Array.from(rows.subarray(i, i + 6)));
      }
      return all.sort((a, b) => a[0] - b[0]);
    };
    const hill = trees(4, 'high');
    expect(hill.length).toBeGreaterThan(135);
    expect(hill.length).toBeLessThan(480);
    expect(hill).toEqual(trees(5, 'high'));
    expect(hill).toEqual(trees(6, 'high'));
    expect(hill).toEqual(trees(4, 'ultra'));
    expect(hill.every(([x, y, z]) => y === 12 && Math.hypot(x, z) >= 220)).toBe(true);
    const meadow = trees(4, 'high', { ...field, biomeAt: () => 1 });
    expect(meadow.length).toBeGreaterThan(0);
    expect(meadow.length).toBeLessThan(0.25 * hill.length);
    expect(trees(4, 'high', { ...field, heightAt: () => -1 })).toEqual([]);
    expect(trees(4, 'high', { ...field, heightAt: (x) => x + 2000 })).toEqual([]);
    expect(trees(4, 'high', field, { ...spec, astra: null })).toEqual([]);
    expect(trees(4, 'low')).toEqual([]);
    expect(trees(5, 'mid').length).toBeLessThan(hill.length);
    expect(makeLeaf(spec, leafOf(3, -1, 0), { n, field, tier: 'ultra' }).clutter.length).toBe(0);
  });

  it('keeps a dry row over the sea, the rest where they stood', () => {
    const spec = roundSpec({ type: 'forest', kind: 'continents' });
    const f = planetField(spec);
    const rows = (dry, level) => {
      const s = { ...spec, water: { kind: 'sea', level }, clutter: [{ kind: 'debris', perKm2: 400, depth: 5, ...(dry ? { dry } : {}) }] };
      const out = [];
      for (let ix = 0; ix < 4; ix++) out.push(...makeLeaf(s, leafOf(5, 30 + ix, 30), { n, field: f, tier: 'high' }).clutter);
      return out;
    };
    const all = rows(false, 0);
    const ys = [];
    for (let r = 0; r < all.length; r += 6) ys.push(all[r + 1]);
    const level = ys.sort((a, b) => a - b)[Math.floor(ys.length / 2)];
    expect(rows(false, level)).toEqual(all);
    const dry = rows(true, level);
    expect(dry.length).toBeGreaterThan(0);
    expect(dry.length).toBeLessThan(all.length);
    const at = new Set();
    for (let r = 0; r < all.length; r += 6) at.add(`${all[r]},${all[r + 2]}`);
    for (let r = 0; r < dry.length; r += 6) {
      expect(dry[r + 1]).toBeGreaterThanOrEqual(level + 0.3);
      expect(at.has(`${dry[r]},${dry[r + 2]}`)).toBe(true);
    }
  });

  it('carries the biome’s tint on a round planet, none on a plane', () => {
    const spec = roundSpec({ type: 'forest', kind: 'continents' });
    const field = planetField(spec);
    // (a coarse leaf, 8 km a side, so it spans more than one biome)
    const leaf = leafOf(1, 0, -1);
    const m = makeLeaf(spec, leaf, { n, field });
    expect(m.tints).toBeInstanceOf(Uint8Array);
    expect(m.tints.length).toBe((n * n + ring) * 4);
    const bytes = (v) => [...m.tints.subarray(v * 4, v * 4 + 4)];
    // a grid vertex's: the field's tint there as a sampler the leaf's step coarse keeps it, its pull a byte
    const seen = new Set();
    for (let iz = 0; iz < n; iz++)
      for (let ix = 0; ix < n; ix++) {
        const [r, g, b, k] = field.tintAt(leaf.x0 + ix * m.step, leaf.z0 + iz * m.step, m.step);
        expect(bytes(iz * n + ix)).toEqual([r, g, b, Math.round(k * 255)]);
        seen.add(bytes(iz * n + ix).join());
      }
    // (and not one tint across the leaf: the biomes blend over it)
    expect(seen.size).toBeGreaterThan(1);
    // a skirt vertex's: its edge vertex's, the one straight over it
    const top = new Map();
    for (let v = 0; v < n * n; v++) top.set(`${m.positions[v * 3]},${m.positions[v * 3 + 2]}`, v);
    for (let v = n * n; v < n * n + ring; v++) expect(bytes(v)).toEqual(bytes(top.get(`${m.positions[v * 3]},${m.positions[v * 3 + 2]}`)));
    // the fifty's plane ground has none, and a field without tints gives none
    const hoth = planetSpecOf('hoth');
    expect(makeLeaf(hoth, leafOf(6, 3, 3), { n, field: planetField(hoth) }).tints).toBeNull();
    expect(makeLeaf(bare, leafOf(6, 0, 0), { n, field: { heightAt: () => 5 } }).tints).toBeNull();
  });

  describe('a city: towers on a lot grid', () => {
    const city = { id: 'c', clutter: [{ kinds: ['tower', 'slab', 'needle'], grid: 140, cover: 0.85, scale: [1.5, 6], depth: 3 }], pois: [{ at: [0, 0], r: 300, edge: 120 }] };
    const flat = { heightAt: () => -30 };

    it('stands one tower a lot, on the lot’s middle, never two together, out to the far leaves', () => {
      const leaf = leafOf(3, 2, -3);
      const m = makeLeaf(city, leaf, { n, field: flat });
      const rows = m.clutter.length / 6;
      // (2048 m / 140 m)² lots, about 85 % built
      expect(rows).toBeGreaterThan(150);
      expect(rows).toBeLessThan(214);
      const seen = new Set();
      for (let r = 0; r < m.clutter.length; r += 6) {
        const [x, y, z, , scale, kind] = m.clutter.subarray(r, r + 6);
        const lot = `${Math.floor(x / 140)},${Math.floor(z / 140)}`;
        expect(seen.has(lot)).toBe(false);
        seen.add(lot);
        expect(Math.abs(x - (Math.floor(x / 140) + 0.5) * 140)).toBeLessThan(140 * 0.15 + 1e-3);
        expect(y).toBe(-30);
        expect(scale).toBeGreaterThanOrEqual(1.5);
        expect(scale).toBeLessThanOrEqual(6);
        expect(['tower', 'slab', 'needle']).toContain(CLUTTER_KINDS[kind]);
      }
    });

    it('builds the same lots on a leaf and on its four children', () => {
      const lots = (m) => {
        const out = [];
        for (let r = 0; r < m.clutter.length; r += 6) out.push(`${m.clutter[r].toFixed(2)},${m.clutter[r + 2].toFixed(2)},${m.clutter[r + 4].toFixed(3)}`);
        return out.sort();
      };
      const whole = lots(makeLeaf(city, leafOf(4, 5, 5), { n, field: flat }));
      const parts = [0, 1].flatMap((dz) => [0, 1].flatMap((dx) => lots(makeLeaf(city, leafOf(5, 10 + dx, 10 + dz), { n, field: flat }))));
      expect(parts.sort()).toEqual(whole);
    });

    it('leaves the POIs clear and the coarsest leaves bare', () => {
      const m = makeLeaf(city, leafOf(3, -1, -1), { n, field: flat });
      for (let r = 0; r < m.clutter.length; r += 6) expect(Math.hypot(m.clutter[r], m.clutter[r + 2])).toBeGreaterThan(420);
      expect(makeLeaf(city, leafOf(2, 0, 0), { n, field: flat }).clutter.length).toBe(0);
    });

    it('knows how big a solid kind is', () => {
      for (const k of ['tower', 'slab', 'needle']) expect(SOLID[k]).toMatchObject({ r: expect.any(Number), h: 100 });
      expect(SOLID.rock).toBeUndefined();
    });
  });

  describe('on a hosted planet', () => {
    // (a generated world Astra draws, given a row of pieces to stand on it: the leaf is a coarser copy of the
    // ground Astra marches, so a piece seated on the leaf floats or sinks in Astra's picture by the copy's error)
    const base = planetSpecOf('e:1,0:0:3');
    const spec = { ...base, clutter: [{ kind: 'debris', perKm2: 600, depth: 5 }] };
    const field = planetField(spec);
    const leaves = [leafOf(5, 31, 31), leafOf(5, 32, 31), leafOf(5, 31, 32), leafOf(5, 32, 32)];

    it('stands each piece on Astra’s own height, as the ship and the walker stand', () => {
      expect(base.hosted).toBeTruthy();
      let pieces = 0, leafOff = 0;
      for (const leaf of leaves) {
        const m = makeLeaf(spec, leaf, { n, field, tier: 'high' });
        for (let r = 0; r < m.clutter.length; r += 6) {
          const [x, y, z, , scale, kind] = m.clutter.subarray(r, r + 6);
          const want = seatOn((a, b) => field.heightAt(a, b), x, z, (CLUTTER_FOOT[CLUTTER_KINDS[kind]] ?? 0) * scale).y;
          expect(Math.abs(y - want)).toBeLessThan(0.01);
          leafOff = Math.max(leafOff, Math.abs(heightOn(leaf, m.heights, n, x, z) - want));
          pieces++;
        }
      }
      expect(pieces).toBeGreaterThan(10);
      // (and the leaf's copy is off the true ground there by more than a piece can hide)
      expect(leafOff).toBeGreaterThan(0.1);
    });
  });
});
