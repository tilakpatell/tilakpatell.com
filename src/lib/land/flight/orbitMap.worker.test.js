import { Buffer } from 'node:buffer';
import { afterAll, describe, expect, it } from 'vitest';
import { MOONS, roundSpec } from './fixtures/generated';
import { bakeOrbitMap, bakeOrbitStrip } from './orbitMap';
import { planetSpecOf } from './planetSpec';

// the worker as the page sees it: a message in, one answer out
const posted = [];
globalThis.self = { postMessage: (data, transfer) => posted.push({ data, transfer }) };
await import('./orbitMap.worker.js');
afterAll(() => delete globalThis.self);
const ask = (msg) => {
  posted.length = 0;
  globalThis.self.onmessage({ data: msg });
  return posted[0];
};

describe('the orbit-map worker', () => {
  it('transfers only its assigned rows of a large map', () => {
    const out = ask({ key: 'rows', row: MOONS[0], width: 24, height: 12, start: 3, rows: 4 });
    expect(out.data).toMatchObject({ key: 'rows', width: 24, start: 3, rows: 4 });
    expect(out.data.rgba).toHaveLength(24 * 4 * 4);
    expect(out.data.biome).toHaveLength(24 * 4);
    expect(out.transfer).toEqual([out.data.rgba.buffer, out.data.biome.buffer, out.data.relief.buffer]);
  });

  it('answers a bake with its buffers handed over', () => {
    const out = ask({ key: 'k', spec: roundSpec(), width: 16, height: 8 });
    expect(out.data).toMatchObject({ key: 'k', width: 16, height: 8 });
    expect(out.data.rgba).toHaveLength(16 * 8 * 4);
    expect(out.data.biome).toHaveLength(16 * 8);
    expect(out.data.relief).toHaveLength(16 * 8 * 4);
    expect(out.transfer).toEqual([out.data.rgba.buffer, out.data.biome.buffer, out.data.relief.buffer]);
  });

  it('bakes from a row, making the spec itself', () => {
    const out = ask({ key: 'm', row: MOONS[0], width: 16, height: 8 });
    expect(out.data).toMatchObject({ key: 'm', width: 16, height: 8 });
    expect(out.transfer).toEqual([out.data.rgba.buffer, out.data.biome.buffer, out.data.relief.buffer]);
    expect(out.data.rgba).toEqual(bakeOrbitMap(planetSpecOf(MOONS[0].id, { expanse: MOONS }), { width: 16, height: 8 }).rgba);
  });

  it('samples the same terrain at preview, 2K and 4K, across neighbouring Astra planets', () => {
    const forest = { id: 'e:2,-7:2:1', name: 'Test', seed: '197403838342', type: 'forest', radius: 30, moons: 0, rings: false };
    const sibling = { ...forest, id: 'e:2,-7:2:2' };
    for (const width of [512, 2048, 4096]) {
      const height = width / 2;
      const range = { width, height, start: height / 2, rows: 2, skinReady: true };
      const read = (row) => ask({ key: 'band', row, ...range }).data;
      const spec = planetSpecOf(forest.id, { expanse: [forest] });
      expect(spec.hosted).toBeTruthy();
      const reference = bakeOrbitStrip(spec, { ...range, skinReady: false });
      const band = read(forest);
      for (const [src, dst] of [[0, width], [width, 0]]) {
        const slice = (a, pos) => Buffer.from(a.buffer, pos * 4, width * 4);
        expect(slice(band.relief, dst).equals(slice(reference.relief, src))).toBe(true);
        const expected = Buffer.from(slice(reference.rgba, src));
        for (let i = 3; i < expected.length; i += 4) expected[i] = 255 - expected[i];
        expect(slice(band.rgba, dst).equals(expected)).toBe(true);
      }
      const other = read(sibling);
      expect(Buffer.from(other.rgba).equals(band.rgba)).toBe(false);
      expect(Buffer.from(other.relief).equals(band.relief)).toBe(false);
      expect(Buffer.from(read(forest).rgba).equals(band.rgba)).toBe(true);
    }
  });

  it('answers null for a row with no spec, or of another shape, and never throws', () => {
    for (const row of [{ id: 'nonsense' }, { ...MOONS[0], seed: {} }, { ...MOONS[0], type: 'nothing' }, null]) {
      const out = ask({ key: 'n', row, width: 16, height: 8 });
      expect(out.data, JSON.stringify(row)).toEqual({ key: 'n', width: 16, height: 8, rgba: null });
      expect(out.transfer).toEqual([]);
    }
  });

  it('says nothing to a cancel', () => {
    expect(ask({ type: 'cancel', key: 'k' })).toBeUndefined();
  });
});
