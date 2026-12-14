import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createTuftField, TUFT_FAST, TUFT_FLYING, TUFT_PRIORITY } from './tuftField';
import { WORKER, inClearing } from './groundCore';
import { MAP_PRIORITY } from './map';
import { planetSpecOf } from './planets';
import { createWorkerPool } from '../../../runtime/workers';
import { TUFT, fadeOf } from '../../../lib/land/flight/tufts';
import { MAX_DEPTH } from '../../../lib/land/flight/quadtree';
import { clutterKitOf } from '../../../lib/land/flight/landmarkTables';

const tick = async (n = 4) => {
  for (let i = 0; i < n; i++) await Promise.resolve();
};

// Noufou, a forest whose cover is Fern_1
const spec = planetSpecOf('e:-12,0:2:0');
const part = () => ({ geometry: new THREE.BoxGeometry(1, 1, 1), material: new THREE.MeshLambertMaterial(), local: new THREE.Matrix4() });
const fakeKit = () => {
  const lod0 = [part()], lod1 = [part()];
  return { manifest: Promise.resolve({}), model: async () => ({ parts: lod0 }), lod1: async () => lod1, lod0, lod1s: lod1 };
};
// a pool that records the asks; the test answers them
const fakeWorkers = () => {
  const asked = [];
  const cancelled = [];
  return {
    asked,
    cancelled,
    request: (name, msg) => new Promise((resolve) => asked.push({ name, msg, resolve })),
    cancel: (name, key) => cancelled.push(key),
  };
};
const make = (opts = {}) => {
  const root = new THREE.Group();
  const workers = fakeWorkers();
  const kit = fakeKit();
  const field = createTuftField(root, { workers, spec, tier: 'high', n: 65, kitOf: () => kit, ...opts });
  return { root, workers, kit, field };
};

describe('the tuft field', () => {
  it('grows nothing on low, on the fifty, or without the cover’s kit', () => {
    for (const opts of [{ tier: 'low' }, { spec: planetSpecOf('endor') }, { kitOf: () => null }]) {
      const { root, workers, field } = make(opts);
      field.update({ x: 0, z: 0 });
      expect(workers.asked).toHaveLength(0);
      expect(root.children).toHaveLength(0);
      expect(field.stats()).toEqual({ chunks: 0, flying: 0, waiting: 0, drawn: [0, 0], tris: 0, landed: 0, jobMs: 0, jobMax: 0, clearings: 0 });
    }
  });

  it('asks its chunks behind everything, one at a time, nearest first, and lets go of those left behind', async () => {
    expect(TUFT_PRIORITY).toBeGreaterThan(MAP_PRIORITY);
    expect(TUFT_PRIORITY).toBeGreaterThan(MAX_DEPTH);
    const { workers, field } = make();
    field.update({ x: 15, z: 15 });
    expect(workers.asked).toHaveLength(TUFT_FLYING);
    expect(workers.asked.every((a) => a.name === WORKER && a.msg.type === 'tufts' && a.msg.priority === TUFT_PRIORITY && a.msg.tier === 'high' && a.msg.n === 65)).toBe(true);
    // (the eye's own chunk first)
    expect(workers.asked[0].msg.chunk).toEqual({ ix: 0, iz: 0 });
    for (const a of workers.asked.splice(0)) a.resolve({ key: a.msg.key, tufts: new Float32Array(0) });
    await tick();
    field.update({ x: 15, z: 15 });
    expect(workers.asked).toHaveLength(TUFT_FLYING);
    expect(field.stats().flying).toBe(1);
    // (far off: every chunk dropped, the flying ones cancelled)
    field.update({ x: 5000, z: 5000 });
    expect(workers.cancelled.length).toBe(TUFT_FLYING);
    const near = workers.asked.slice(-TUFT_FLYING).map((a) => a.msg.chunk);
    for (const c of near) expect(Math.hypot(c.ix * TUFT.chunk - 5000, c.iz * TUFT.chunk - 5000)).toBeLessThan(200);
  });

  it('shows a chunk only over the finest ground, and hides it the frame that ground goes', async () => {
    let depth = MAX_DEPTH;
    const { workers, field } = make({ depthUnder: () => depth, heightUnder: () => 0 });
    const rows = new Float32Array([10, 1, 5, 0, 1, 90]);
    for (let i = 0; i < 6; i++) {
      field.update({ x: 0, z: 5 });
      for (const a of workers.asked.splice(0)) a.resolve({ key: a.msg.key, tufts: a.msg.chunk.ix === 0 && a.msg.chunk.iz === 0 ? rows : new Float32Array(0) });
      await tick(8);
    }
    field.update({ x: 0, z: 5 });
    expect(field.stats().drawn).toEqual([1, 0]);
    // (a stale parent or a cover under it: none, though the eye hasn't moved)
    depth = MAX_DEPTH - 1;
    field.update({ x: 0, z: 5 });
    expect(field.stats().drawn).toEqual([0, 0]);
    depth = -1;
    field.update({ x: 0, z: 5 });
    expect(field.stats().drawn).toEqual([0, 0]);
    depth = MAX_DEPTH;
    field.update({ x: 0, z: 5 });
    expect(field.stats().drawn).toEqual([1, 0]);
    // (none too fast or too high, and nothing asked; back as the eye slows or comes down)
    const asked = workers.asked.length;
    field.update({ x: 0, z: 5, speed: TUFT_FAST + 1 });
    expect(field.stats().drawn).toEqual([0, 0]);
    field.update({ x: 0, z: 5, speed: 30 });
    expect(field.stats().drawn).toEqual([1, 0]);
    field.update({ x: 0, z: 5, y: 200 });
    expect(field.stats().drawn).toEqual([0, 0]);
    expect(workers.asked.length).toBe(asked);
    field.update({ x: 0, z: 5, y: 3 });
    expect(field.stats().drawn).toEqual([1, 0]);
    // (and as flown, whatever the ship says: 20 m in a tenth of a second is 200 m/s; a jump of a kilometre isn't flight)
    let now = 1000;
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => now);
    field.update({ x: 0, z: 5 });
    now += 100;
    field.update({ x: 0, z: 25 });
    expect(field.stats().drawn).toEqual([0, 0]);
    now += 100;
    field.update({ x: 0, z: 26 });
    now += 100;
    field.update({ x: 0, z: 5 });
    now += 100;
    field.update({ x: 0, z: 5 });
    expect(field.stats().drawn).toEqual([1, 0]);
    // (the jump isn't off: the field asks round where it landed)
    const before = workers.asked.length;
    now += 16;
    field.update({ x: 1000, z: 5 });
    expect(workers.asked.length).toBeGreaterThan(before);
    expect(workers.asked.at(-1).msg.chunk.ix).toBe(Math.floor(1000 / TUFT.chunk));
    clock.mockRestore();
    // (gone with its chunk the frame the eye leaves it a chunk behind)
    field.update({ x: 400, z: 5 });
    expect(field.stats().drawn).toEqual([0, 0]);
  });

  it('never keeps a ground leaf waiting more than one tuft job: the pool sends a leaf asked while a tuft runs next', async () => {
    const sent = [];
    const pool = createWorkerPool();
    const worker = { onmessage: null, postMessage: (msg) => sent.push(msg), terminate() {} };
    pool.define(WORKER, () => worker, { size: 1 });
    // (a tuft job running, the one in flight, and another queued behind it)
    pool.request(WORKER, { key: 'tuft:0:0', type: 'tufts', priority: TUFT_PRIORITY });
    pool.request(WORKER, { key: 'tuft:1:0', type: 'tufts', priority: TUFT_PRIORITY });
    expect(sent.map((m) => m.key)).toEqual(['tuft:0:0']);
    // (the ground asks its leaves while it runs: the ship's own first, then a finer one)
    pool.request(WORKER, { key: '6:0:0', priority: MAX_DEPTH });
    pool.request(WORKER, { key: '5:0:0', priority: -2 });
    worker.onmessage({ data: { key: 'tuft:0:0' } });
    await tick();
    expect(sent.map((m) => m.key)).toEqual(['tuft:0:0', '5:0:0']);
    worker.onmessage({ data: { key: '5:0:0' } });
    await tick();
    worker.onmessage({ data: { key: '6:0:0' } });
    await tick();
    expect(sent.map((m) => m.key)).toEqual(['tuft:0:0', '5:0:0', '6:0:0', 'tuft:1:0']);
  });

  it('clears the tufts in a crash’s way by groundCore’s own shapes, a chunk in later too', async () => {
    const { workers, field } = make();
    // (four tufts east of the eye at z 5: one in the furrow, one just past its side, one in the rest circle, one clear of it)
    const rows = new Float32Array([
      10, 0, 5, 0, 1, 90,
      10, 0, 8.6, 0, 1, 90,
      40, 0, 5, 0, 1, 90,
      40, 0, 11.2, 0, 1, 90,
    ]);
    const furrow = { a: [0, 5], b: [20, 5], r: 3.5 };
    const rest = { a: [40, 5], b: [40, 5], r: 6 };
    expect([inClearing(10, 5, [furrow]), inClearing(10, 8.6, [furrow]), inClearing(40, 5, [rest]), inClearing(40, 11.2, [rest])]).toEqual([true, false, true, false]);
    // (the clearing comes first: the chunk lands after it, and is cleared as it is drawn)
    field.clear([furrow, rest]);
    expect(field.stats().clearings).toBe(2);
    // (asked one at a time, nearest first: answered till both chunks are in)
    for (let i = 0; i < 60 && field.stats().landed < 60; i++) {
      field.update({ x: 0, z: 5 });
      for (const a of workers.asked.splice(0)) a.resolve({ key: a.msg.key, tufts: a.msg.chunk.iz === 0 && a.msg.chunk.ix >= 0 && a.msg.chunk.ix <= 1 ? rows.filter((_, k) => Math.floor(rows[Math.floor(k / 6) * 6] / TUFT.chunk) === a.msg.chunk.ix) : new Float32Array(0) });
      await tick(8);
    }
    field.update({ x: 0, z: 5 });
    // (the one past the furrow's side, 10 m off, full; the one clear of the rest circle, its LOD1)
    expect(field.stats().drawn).toEqual([1, 1]);
    // (cleared no more: all four, the eye not having moved)
    field.clear([]);
    field.update({ x: 0, z: 5 });
    expect(field.stats().drawn).toEqual([2, 2]);
    // (and cleared again, the frame it's said)
    field.clear([furrow]);
    field.update({ x: 0, z: 5 });
    expect(field.stats().drawn).toEqual([1, 2]);
  });

  it('draws a tuft at its level, scaled in before its appear, never past it; takes shadows, casts none', async () => {
    const { root, workers, kit, field } = make();
    // (three tufts east of the eye: near, far and fading, far and past its appear)
    const rows = new Float32Array([
      10, 1, 5, 0, 1, 90,
      50, 2, 5, 0, 1, 90,
      70, 3, 5, 0.5, 1, 74,
      80, 3, 5, 0, 1, 60,
    ]);
    // (asked one at a time: answered till the eye's own chunk is in)
    for (let i = 0; i < 6; i++) {
      field.update({ x: 0, z: 5 });
      for (const a of workers.asked.splice(0)) a.resolve({ key: a.msg.key, tufts: a.msg.chunk.ix === 0 && a.msg.chunk.iz === 0 ? rows : new Float32Array(0) });
      await tick(8);
    }
    field.update({ x: 0, z: 5 });
    const meshes = root.children[0].children;
    expect(meshes).toHaveLength(2);
    const [full, lod1] = meshes;
    expect(full.geometry).toBe(kit.lod0[0].geometry);
    expect(lod1.geometry).toBe(kit.lod1s[0].geometry);
    for (const m of meshes) {
      expect(m.castShadow).toBe(false);
      expect(m.receiveShadow).toBe(true);
    }
    expect(full.count).toBe(1);
    expect(lod1.count).toBe(2);
    expect(field.stats().drawn).toEqual([1, 2]);
    const scale = (mesh, i) => {
      const m = new THREE.Matrix4().fromArray(mesh.instanceMatrix.array, i * 16);
      return new THREE.Vector3().setFromMatrixScale(m).y;
    };
    expect(scale(full, 0)).toBeCloseTo(clutterKitOf(spec).debris.size, 5);
    // (the one 70 m off, 4 m short of its appear: part grown)
    const fading = [0, 1].map((i) => scale(lod1, i)).sort((a, b) => a - b)[0];
    expect(fading).toBeCloseTo((clutterKitOf(spec).debris.size) * fadeOf(70, 74), 4);
    field.dispose();
    expect(root.children).toHaveLength(0);
  });
});
