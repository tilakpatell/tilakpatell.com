import { describe, expect, it } from 'vitest';
import { dirOf } from './cubeface.js';
import { buildChunk } from './chunk.js';
import { mapTiles, mapWorld } from './mapworld.js';

const T = 4;
const R = 5232500;
// a map of two levels: level 0 everywhere (h = 100·face + i + 10·j), level 1 only tile (0, 0) of face 0 (h = 1000 + i + j)
function tiles() {
  const have = new Map();
  for (let f = 0; f < 6; f++) {
    const a = new Uint16Array(T * T);
    for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) a[j * T + i] = 100 * f + i + 10 * j;
    have.set(`0/${f}/0_0`, a);
  }
  const b = new Uint16Array(T * T);
  for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) b[j * T + i] = 1000 + i + j;
  have.set('1/0/0_0', b);
  return (L, face, tj, ti) => have.get(`${L}/${face}/${tj}_${ti}`) || null;
}
const world = mapWorld({ R, tile: T, levels: 2, heightMinM: 0, heightStepM: 1, hmin: 0, hmax: 2000, getTile: tiles() });
const centre = (L, face, i, j) => dirOf(face, -1 + (2 * i + 1) / (T << L), -1 + (2 * j + 1) / (T << L));

describe('a world from the published planet map', () => {
  it('reads a sample at its own centre exactly, on every face', () => {
    for (let f = 0; f < 6; f++) expect(world.heightFn(centre(0, f, 2, 1), 1e9)).toBeCloseTo(100 * f + 12, 9);
  });

  it('blends the four samples round a direction', () => {
    const d = dirOf(0, -1 + 2 / T * 1.0, -1 + 2 / T * 1.0); // the corner shared by samples (0..1, 0..1)
    expect(world.heightFn(d, 1e9)).toBeCloseTo((0 + 1 + 10 + 11) / 4, 6);
  });

  it('reads the finer level where its tile is there, and falls back to the coarser where it is not', () => {
    const fine = world.levelFor(1);
    expect(fine).toBe(1);
    expect(world.heightFn(centre(1, 0, 1, 2), 1)).toBeCloseTo(1003, 9);
    // face 0's level-1 tile (0, 1) is missing: level 0 answers
    expect(world.heightFn(centre(1, 0, 6, 2), 1)).toBeCloseTo(world.heightFn(centre(1, 0, 6, 2), 1e9), 9);
  });

  it('builds the engine\'s chunks on it with every vertex at a finite height', () => {
    const c = buildChunk(world, 0, 0, 0, 0);
    expect(c.position.every(Number.isFinite)).toBe(true);
    expect(c.hmin).toBeGreaterThanOrEqual(0);
    expect(c.hmax).toBeLessThanOrEqual(2000);
  });

  it('fetches a tile once and keeps it', async () => {
    let n = 0;
    const cache = mapTiles(async (path) => {
      n++;
      expect(path).toBe('tiles/3/0/1_2.h.bin');
      return new Uint16Array([1, 2, 3]).buffer;
    });
    expect(cache.getTile(3, 0, 1, 2)).toBe(null);
    await Promise.all([cache.need(3, 0, 1, 2), cache.need(3, 0, 1, 2)]);
    await cache.need(3, 0, 1, 2);
    expect(n).toBe(1);
    expect(Array.from(cache.getTile(3, 0, 1, 2))).toEqual([1, 2, 3]);
  });
});
