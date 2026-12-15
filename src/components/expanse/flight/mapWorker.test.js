import { afterAll, describe, expect, it } from 'vitest';
import { MAP_N, rasterKey } from '../../../lib/land/flight/mapRaster';
import { leafOf } from '../../../lib/land/flight/quadtree';
import { planetSpecOf as hostedSpecOf } from './planets';
import { roundSpec } from '../../../lib/land/flight/fixtures/generated';
// (this file tests the site's own drawing of a generated planet, which stays behind ?astra=0: a hosted
// planet is Astra's to draw, and ./hosted/ is tested apart)
const planetSpecOf = (id, o = {}) => hostedSpecOf(id, { astra: false, ...o });

// the terrain worker as the page sees it: a message in, one answer out
const posted = [];
globalThis.self = { postMessage: (data, transfer) => posted.push({ data, transfer }) };
await import('./terrain.worker.js');
afterAll(() => delete globalThis.self);
const ask = (msg) => {
  posted.length = 0;
  globalThis.self.onmessage({ data: msg });
  return posted[0];
};

describe('the terrain worker’s raster job', () => {
  const spec = planetSpecOf('hoth');

  it('answers a raster job with the raster, its buffers handed over', () => {
    const key = rasterKey(0, -1);
    const out = ask({ type: 'raster', key, spec, leaf: leafOf(3, 0, -1) });
    expect(out.data.key).toBe(key);
    expect(out.data.biome.length).toBe(MAP_N * MAP_N);
    expect(out.data.height.length).toBe(MAP_N * MAP_N);
    expect(out.transfer).toEqual([out.data.biome.buffer, out.data.height.buffer]);
    expect(out.data.positions).toBeUndefined();
  });

  it('answers a leaf as before, with no raster on it', () => {
    const leaf = leafOf(6, 3, 3);
    const out = ask({ key: leaf.key, spec, leaf, n: 9, tier: 'mid' });
    expect(out.data.key).toBe(leaf.key);
    expect(out.data.heights.length).toBe(81);
    expect(out.data.biome).toBeUndefined();
  });
});

describe('the terrain worker on a round planet', () => {
  it('hands the tints over', () => {
    const leaf = leafOf(6, 0, 0);
    const out = ask({ key: 'tinted', spec: roundSpec({ type: 'forest', kind: 'continents' }), leaf, n: 9, tier: 'mid' });
    expect(out.data.tints.length).toBe((81 + 32) * 4);
    expect(out.transfer).toContain(out.data.tints.buffer);
    expect(out.transfer).toHaveLength(6);
    // (a plane planet's leaf has none, and hands over what it did)
    const plane = ask({ key: leaf.key, spec: planetSpecOf('hoth'), leaf, n: 9, tier: 'mid' });
    expect(plane.data.tints).toBeNull();
    expect(plane.transfer).toEqual(['positions', 'normals', 'indices', 'heights', 'clutter'].map((k) => plane.data[k].buffer));
  });

  it('keeps a round planet’s fields apart by spot', () => {
    const leaf = leafOf(6, 0, 0);
    const a = roundSpec();
    const b = { ...a, round: { ...a.round, at: [0, 0, 1] } };
    const first = ask({ key: 'a', spec: a, leaf, n: 9, tier: 'mid' }).data.heights;
    const second = ask({ key: 'b', spec: b, leaf, n: 9, tier: 'mid' }).data.heights;
    expect([...second]).not.toEqual([...first]);
  });
});

describe('the terrain worker’s tuft job', () => {
  it('answers a tuft job with its chunk’s rows, handed over, and nothing of a leaf', () => {
    // (Noufou, a forest with ferns for cover)
    const spec = planetSpecOf('e:-12,0:2:0');
    let out = null;
    for (let i = 0; i < 40 && !(out?.data.tufts.length > 0); i++) out = ask({ type: 'tufts', key: `tuft:${i}:0`, spec, chunk: { ix: i * 7, iz: -i * 5 }, tier: 'high', n: 65 });
    expect(out.data.tufts).toBeInstanceOf(Float32Array);
    expect(out.data.tufts.length).toBeGreaterThan(0);
    expect(out.data.tufts.length % 6).toBe(0);
    expect(out.transfer).toEqual([out.data.tufts.buffer]);
    expect(out.data.positions).toBeUndefined();
    expect(out.data.ms).toBeGreaterThanOrEqual(0);
    // (on low, none)
    expect(ask({ type: 'tufts', key: 'tuft:low', spec, chunk: { ix: 0, iz: 0 }, tier: 'low', n: 33 }).data.tufts.length).toBe(0);
  });
});
