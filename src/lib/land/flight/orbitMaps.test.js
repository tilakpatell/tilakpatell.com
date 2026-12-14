import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { ORBIT_WORKER, ORBIT_ULTRA_WORKER, createOrbitMaps } from './orbitMaps';

const map = (msg) => ({ key: msg.key, width: msg.width, height: msg.height, rgba: new Uint8ClampedArray(4), biome: new Uint8Array(1), relief: new Uint8Array(4) });
let answers;
let pool;
beforeEach(() => {
  answers = [];
  pool = { define: vi.fn(), request: vi.fn(async (name, msg) => answers.shift()?.(msg) ?? null), close: vi.fn() };
});
const spec = { id: 'e:3,-2:1:0' };
const other = (id) => ({ id });

describe('createOrbitMaps', () => {
  it('assembles real 4096 × 2048 bands in a separate pool and leaves the first maps in their cache', async () => {
    const maps = createOrbitMaps({ workers: pool });
    answers.push(map);
    const first = await maps.forRow(spec, 'high', { first: true });
    pool.request.mockImplementation(async (name, { width, height, start, rows, skinReady }) => {
      expect(name).toBe(ORBIT_ULTRA_WORKER);
      expect(skinReady).toBe(true);
      const rgba = new Uint8Array(width * rows * 4);
      rgba[0] = (height - start - rows) / 16;
      return { width, height, start, rows, rgba, skinReady, biome: new Uint8Array(width * rows), relief: new Uint8Array(width * rows * 4) };
    });
    const job = maps.forRow(spec, 'high', { ultra: true });
    expect(maps.forRow(spec, 'ultra', { ultra: true })).toBe(job);
    const result = await job;
    expect(result.width).toBe(4096);
    expect(result.height).toBe(2048);
    expect(result.skinReady).toBe(true);
    expect(result.rgba).toBeInstanceOf(Uint8Array);
    expect(result.rgba).toHaveLength(4096 * 2048 * 4);
    expect(result.rgba[4096 * 4 * 1024]).toBe(64);
    expect(maps.peek(spec, 'high', { first: true })).toBe(first);
    expect(pool.close).toHaveBeenCalledWith(ORBIT_ULTRA_WORKER);
    expect(pool.close).not.toHaveBeenCalledWith(ORBIT_WORKER);
  });

  it('yields between fine strips, bounds assembly memory and cancels a partial map', async () => {
    const held = holding();
    const maps = createOrbitMaps({ workers: pool, textureOrder: true });
    const next = other('e:3,-2:1:1');
    const a = maps.forRow(spec, 'high');
    const b = maps.forRow(next, 'ultra');
    const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
    await tick();
    expect(held.size).toBe(1);
    const [{ msg, settle }] = held.values();
    const n = msg.width * msg.rows;
    expect(msg).toMatchObject({ width: 2048, height: 1024, rows: 64, start: 0, priority: 1, skinReady: true });
    settle({ ...msg, rgba: new Uint8Array(n * 4), biome: new Uint8Array(n), relief: new Uint8Array(n * 4) });
    await tick();
    expect(held.get(msg.key).msg.start).toBe(64);
    maps.release(spec, 'high');
    expect(await a).toBeNull();
    await tick();
    const [last] = held.values();
    expect(last.msg.row).toBe(next);
    last.settle({ ...last.msg, rgba: new Uint8Array(1) });
    expect(await b).toBeNull();
    expect(maps.stats()).toEqual({ cached: 0, flying: 0 });
    maps.dispose();
  });

  it('stops active 4K workers on last release, a new destination or disposal', async () => {
    const waiting = new Set();
    pool.request = vi.fn(() => new Promise((resolve) => waiting.add(resolve)));
    pool.close = vi.fn(() => { for (const resolve of waiting) resolve(null); waiting.clear(); });
    const maps = createOrbitMaps({ workers: pool });
    const ask = (row = spec) => maps.forRow(row, 'ultra', { ultra: true });
    const release = () => maps.release(spec, 'ultra', { ultra: true });
    const a = ask();
    expect(ask()).toBe(a);
    await Promise.resolve();
    release();
    expect(pool.close).not.toHaveBeenCalled();
    release();
    expect(pool.close).toHaveBeenCalledWith(ORBIT_ULTRA_WORKER);
    expect(await a).toBeNull();
    const b = ask();
    const c = ask(other('e:20,20:1:0'));
    expect(await b).toBeNull();
    maps.dispose();
    expect(await c).toBeNull();
    expect(await ask()).toBeNull();
  });

  it('bakes once for two asks at once, and serves the next from memory', async () => {
    answers.push(map);
    const maps = createOrbitMaps({ workers: pool, make: () => null });
    expect(pool.define).toHaveBeenCalledTimes(1);
    expect(pool.define.mock.calls[0][0]).toBe(ORBIT_WORKER);
    const [a, b] = await Promise.all([maps.get(spec, 'mid'), maps.get(spec, 'mid')]);
    expect(a).toBe(b);
    expect(pool.request).toHaveBeenCalledTimes(1);
    expect(pool.request.mock.calls[0][1]).toMatchObject({ key: `${spec.id}:256x128`, width: 256, height: 128, spec });
    expect(await maps.get(spec, 'low')).toBe(a);
    expect(maps.peek(spec, 'mid')).toBe(a);
  });

  it('asks the high tier for the big map, behind every first one', async () => {
    answers.push(map, map);
    const maps = createOrbitMaps({ workers: pool });
    await maps.get(spec, 'high');
    expect(pool.request.mock.calls[0][1]).toMatchObject({ key: `${spec.id}:2048x1024`, width: 2048, height: 1024, priority: 1 });
    // (its first map, the size the tier had, at the pool's first priority)
    await maps.get(spec, 'high', { first: true });
    expect(pool.request.mock.calls[1][1].key).toMatch(/:512x256$/);
    expect(pool.request.mock.calls[1][1]).not.toHaveProperty('priority');
  });

  it('is one bake for the first and the fine on a tier with no first, released as two asks', async () => {
    holding();
    const maps = createOrbitMaps({ workers: pool });
    const row = { id: spec.id };
    const a = maps.forRow(row, 'mid', { first: true });
    const b = maps.forRow(row, 'mid');
    await Promise.resolve();
    expect(pool.request).toHaveBeenCalledTimes(1);
    expect(pool.request.mock.calls[0][1]).not.toHaveProperty('priority');
    maps.release(row, 'mid', { first: true });
    expect(pool.cancel).not.toHaveBeenCalled();
    maps.release(row, 'mid');
    expect(pool.cancel).toHaveBeenCalledWith(ORBIT_WORKER, KEY);
    expect(await a).toBeNull();
    expect(await b).toBeNull();
  });

  it('weighs a map by its texels against the cap, a 512 × 256 one each', async () => {
    const maps = createOrbitMaps({ workers: pool, cap: 4 });
    for (const id of ['A', 'B']) {
      answers.push(map, map);
      await maps.get(other(id), 'high', { first: true });
      await maps.get(other(id), 'high'); // (sixteen times the texels: sixteen of the cap)
    }
    expect(maps.peek(other('B'), 'high')).not.toBeNull();
    expect(maps.peek(other('A'), 'high')).toBeNull();
    expect(maps.peek(other('B'), 'high', { first: true })).toBeNull();
    expect(maps.stats().cached).toBe(1);
    // (small maps weigh a whole one still: the cap counts no fewer of them than it did)
    for (const id of ['C', 'D', 'E', 'F', 'G']) {
      answers.push(map);
      await maps.get(other(id), 'mid');
    }
    expect(maps.stats().cached).toBe(4);
  });

  it('forgets the least recently used past its cap', async () => {
    answers.push(map, map, map, map);
    const maps = createOrbitMaps({ workers: pool, cap: 2 });
    for (const id of ['A', 'B', 'C', 'A']) await maps.get(other(id), 'mid');
    expect(pool.request).toHaveBeenCalledTimes(4);
    expect(maps.peek(other('C'), 'mid')).not.toBeNull();
    expect(maps.peek(other('B'), 'mid')).toBeNull();
  });

  it('answers null for a cancelled or failed bake, keeps nothing, asks again next time', async () => {
    answers.push(() => null, map);
    const maps = createOrbitMaps({ workers: pool });
    expect(await maps.get(spec, 'mid')).toBeNull();
    expect(maps.peek(spec, 'mid')).toBeNull();
    expect(await maps.get(spec, 'mid')).not.toBeNull();
    expect(pool.request).toHaveBeenCalledTimes(2);
    pool.request.mockImplementationOnce(async () => {
      throw new Error('worker died');
    });
    expect(await maps.get(other('Z'), 'mid')).toBeNull();
  });

  it('closes its workers on dispose', async () => {
    answers.push(map);
    const maps = createOrbitMaps({ workers: pool });
    await maps.get(spec, 'mid');
    maps.dispose();
    expect(pool.close).toHaveBeenCalledWith(ORBIT_WORKER);
    expect(maps.stats().cached).toBe(0);
  });

  it('answers null for no spec, and never throws', async () => {
    const maps = createOrbitMaps({ workers: pool });
    expect(await maps.get(null, 'mid')).toBeNull();
    expect(maps.peek(undefined, 'mid')).toBeNull();
    expect(pool.request).not.toHaveBeenCalled();
  });

  it('keeps nothing a bake brings back after dispose', async () => {
    let finish;
    pool.request.mockImplementationOnce((name, msg) => new Promise((r) => (finish = () => r(map(msg)))));
    const maps = createOrbitMaps({ workers: pool });
    const asked = maps.get(spec, 'mid');
    await Promise.resolve();
    maps.dispose();
    finish();
    expect(await asked).toBeNull();
    expect(maps.stats()).toEqual({ cached: 0, flying: 0 });
  });

  it('bakes from a row, once for two asks, sharing get’s cache', async () => {
    answers.push(map);
    const maps = createOrbitMaps({ workers: pool });
    const row = { id: spec.id, name: 'Zurktar', type: 'rock', seed: '9081726354', radius: 30 };
    const [a, b] = await Promise.all([maps.forRow(row, 'mid'), maps.forRow(row, 'mid')]);
    expect(a).toBe(b);
    expect(pool.request).toHaveBeenCalledTimes(1);
    const msg = pool.request.mock.calls[0][1];
    expect(msg).toEqual({ key: `${row.id}:256x128`, row, width: 256, height: 128 });
    expect(a).toEqual({ width: 256, height: 128, rgba: expect.any(Uint8ClampedArray), biome: expect.any(Uint8Array), relief: expect.any(Uint8Array) });
    expect(await maps.forRow(row, 'mid')).toBe(a);
    expect(await maps.get(spec, 'mid')).toBe(a);
    expect(maps.peek(spec, 'mid')).toBe(a);
    expect(pool.request).toHaveBeenCalledTimes(1);
  });

  it('answers null for a row with no id, a null bake, or after dispose', async () => {
    answers.push(() => ({ key: `${spec.id}:256x128`, width: 256, height: 128, rgba: null }));
    const maps = createOrbitMaps({ workers: pool });
    expect(await maps.forRow(null, 'mid')).toBeNull();
    expect(await maps.forRow({ name: 'no id' }, 'mid')).toBeNull();
    expect(await maps.forRow({ id: spec.id }, 'mid')).toBeNull();
    expect(maps.stats()).toEqual({ cached: 0, flying: 0 });
    maps.dispose();
    expect(await maps.forRow({ id: spec.id }, 'mid')).toBeNull();
    expect(pool.request).toHaveBeenCalledTimes(1);
  });

  // a pool that holds each ask till it's answered, and settles a cancelled one with null, as
  // runtime/workers.js's does
  const holding = () => {
    const held = new Map(); // key → { msg, settle }
    pool.request = vi.fn((name, msg) => new Promise((settle) => held.set(msg.key, { msg, settle })));
    pool.cancel = vi.fn((name, key) => {
      held.get(key)?.settle(null);
      held.delete(key);
    });
    return held;
  };
  const KEY = `${spec.id}:256x128`;

  it('lets a bake go once no ask still wants it, and bakes afresh when asked again', async () => {
    const held = holding();
    const maps = createOrbitMaps({ workers: pool });
    const row = { id: spec.id };
    const a = maps.forRow(row, 'mid');
    const b = maps.forRow(row, 'mid'); // (two asks, one bake)
    await Promise.resolve();
    expect(pool.request).toHaveBeenCalledTimes(1);
    maps.release(row, 'mid');
    expect(pool.cancel).not.toHaveBeenCalled(); // (one still wants it)
    maps.release(row, 'mid');
    expect(pool.cancel).toHaveBeenCalledWith(ORBIT_WORKER, KEY);
    expect(await a).toBeNull();
    expect(await b).toBeNull();
    expect(maps.stats()).toEqual({ cached: 0, flying: 0 });
    // (asked again: a fresh bake, kept)
    const c = maps.forRow(row, 'mid');
    await Promise.resolve();
    expect(pool.request).toHaveBeenCalledTimes(2);
    held.get(KEY).settle(map(held.get(KEY).msg));
    expect(await c).not.toBeNull();
    expect(maps.peek(row, 'mid')).toBe(await c);
    // (a release with nothing waiting: a map in hand, no row, another's, once too often)
    maps.release(row, 'mid');
    maps.release(null, 'mid');
    maps.release(other('nobody'), 'mid');
    expect(pool.cancel).toHaveBeenCalledTimes(1);
    expect(maps.peek(row, 'mid')).not.toBeNull();
  });

  it('never sends a bake let go before its ask reached the pool, and an ask after it bakes', async () => {
    const held = holding();
    const maps = createOrbitMaps({ workers: pool });
    const a = maps.get(spec, 'mid');
    maps.release(spec, 'mid');
    const b = maps.get(spec, 'mid'); // (a new ask, not the one let go)
    expect(await a).toBeNull();
    await Promise.resolve();
    expect(pool.request).toHaveBeenCalledTimes(1);
    held.get(KEY).settle(map(held.get(KEY).msg));
    expect(await b).not.toBeNull();
    expect(maps.stats()).toEqual({ cached: 1, flying: 0 });
  });

  it('reaches no noise', () => {
    const src = readFileSync(new URL('./orbitMaps.js', import.meta.url), 'utf8');
    expect(src).toMatch(/from '\.\/orbitMapSize\.js'/);
    expect(src).not.toMatch(/from '\.\/orbitMap(\.js)?'/);
    expect(readFileSync(new URL('./orbitMapSize.js', import.meta.url), 'utf8')).not.toMatch(/\bimport\b/);
  });

  it('stores nothing', () => {
    for (const f of ['./orbitMaps.js', './orbitMap.js', './orbitMapSize.js']) expect(readFileSync(new URL(f, import.meta.url), 'utf8')).not.toMatch(/localStorage|indexedDB|rt\.store|rt\.saves/);
  });
});
