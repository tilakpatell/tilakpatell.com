import {
  BoxGeometry, Group, InstancedMesh, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, Texture,
} from 'three';
import { describe, expect, it, vi } from 'vitest';
import { collectWarmTargets, createFramePacer, shaderSignature, warmFirstPaced } from './index.js';

const mesh = (type = 'test', extra = {}) => ({ isMesh: true, material: { type }, children: [], ...extra });
const sampleScene = (count) => ({ children: Array.from({ length: count }, (_, i) => mesh(`material-${i}`)) });

describe('shader permutations', () => {
  it('matches independent materials and geometry with the same shader inputs', () => {
    const material = new MeshStandardMaterial({ map: new Texture() });
    const a = new Mesh(new BoxGeometry(), material);
    const b = new Mesh(new BoxGeometry(1, 1, 1, 3, 3, 3), new MeshStandardMaterial({ map: new Texture() }));
    expect(shaderSignature(a)).toBe(shaderSignature(b));
    const instances = new InstancedMesh(a.geometry, material, 4);
    expect(shaderSignature(instances)).not.toBe(shaderSignature(a));
    b.material.map.channel = 1;
    expect(shaderSignature(a)).not.toBe(shaderSignature(b));
  });

  it('distinguishes material settings, texture slots, and geometry features', () => {
    const base = mesh();
    const permutations = [
      mesh('test', { isSkinnedMesh: true }),
      mesh('test', { material: { type: 'test', vertexColors: true } }),
      mesh('test', { material: { type: 'test', customProgramCacheKey: () => 'variant' } }),
      mesh('test', { material: { type: 'test', transparent: true, side: 2, blending: 3, depthWrite: false } }),
      mesh('test', { material: { type: 'test', map: {} } }),
      mesh('test', { material: { type: 'test', normalMap: {} } }),
      mesh('test', { geometry: { morphAttributes: { position: [{ itemSize: 3 }] } } }),
      mesh('test', { geometry: { attributes: { color: { itemSize: 4 } } } }),
    ];
    expect(new Set([base, ...permutations].map(shaderSignature)).size).toBe(permutations.length + 1);
  });

  it('visits hidden descendants and avoids recounting overlapping roots', () => {
    const scene = new Scene();
    const hidden = new Group();
    hidden.visible = false;
    const a = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
    const b = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
    hidden.add(a, b);
    scene.add(hidden);
    expect(collectWarmTargets([scene, hidden, b])).toEqual({
      objects: [a], uniqueSignatures: 1, skippedDuplicates: 1, totalVisited: 4,
    });
  });
});

describe('frame pacer', () => {
  it('handles empty and reset windows and rejects invalid samples', () => {
    const pacer = createFramePacer();
    const blank = {
      count: 0, meanMs: 0, minMs: 0, maxMs: 0, p50Ms: 0, p95Ms: 0, p99Ms: 0,
      fps: 0, jankCount16ms: 0, jankCount33ms: 0, hitchRatio: 0,
    };
    expect(pacer.summary()).toEqual(blank);
    for (const sample of [NaN, Infinity, '10', -1]) pacer.record(sample);
    expect(pacer.summary()).toEqual(blank);
    pacer.record(0);
    expect(pacer.summary()).toEqual({ ...blank, count: 1 });
    pacer.reset();
    expect(pacer.summary()).toEqual(blank);
  });

  it('keeps the latest samples and applies configurable frame thresholds', () => {
    const pacer = createFramePacer({ windowSize: 4, targetMs: 15, hitchMs: 30 });
    for (const sample of [80, 10, 15, 30, 45]) pacer.record(sample);
    expect(pacer.summary()).toEqual({
      count: 4, meanMs: 25, minMs: 10, maxMs: 45, p50Ms: 15, p95Ms: 45, p99Ms: 45,
      fps: 40, jankCount16ms: 2, jankCount33ms: 1, hitchRatio: 0.25,
    });
  });

  it('compares percentile deltas, hitch reduction and speedup', () => {
    const pacer = createFramePacer();
    [10, 20, 40, 50].forEach(pacer.record);
    const before = pacer.summary();
    pacer.reset();
    [5, 10, 20, 25].forEach(pacer.record);
    expect(pacer.compare(before, pacer.summary())).toEqual({
      p50DeltaMs: -10, p95DeltaMs: -25, p99DeltaMs: -25, maxDeltaMs: -25,
      hitchReductionPct: 100, speedupP95: 2,
    });
  });
});

describe('paced shader warm-up', () => {
  it('compiles only unique representatives in adaptive slices and yields between them', async () => {
    let time = 0;
    const scene = sampleScene(5);
    scene.children.push(mesh('material-1'));
    const onProgress = vi.fn();
    const pacer = createFramePacer();
    const sizes = [];
    const renderer = {
      compile: vi.fn(),
      compileAsync: vi.fn(async (batch, camera, targetScene) => {
        expect(camera).toBe('camera');
        expect(targetScene).toBe(scene);
        sizes.push(batch.children.length);
        time += 2 * batch.children.length;
      }),
    };
    const yieldFrame = vi.fn(() => { time += 8; });
    const result = await warmFirstPaced({
      renderer, scene, camera: 'camera', now: () => time, yieldFrame, onProgress, pacer,
    });
    expect(result).toEqual({
      compiled: 5, skippedDuplicates: 1, batches: 3, failed: 0,
      aborted: false, elapsedMs: 26, maxBatchMs: 4, budgetExceededBatches: 0, settled: true,
    });
    expect(sizes).toEqual([1, 2, 2]);
    expect(renderer.compile).not.toHaveBeenCalled();
    expect(yieldFrame).toHaveBeenCalledTimes(2);
    expect(onProgress.mock.calls.map(([fraction]) => fraction)).toEqual([0, 0.2, 0.6, 1]);
    expect(pacer.summary()).toMatchObject({ count: 3, maxMs: 4 });
  });

  it('uses the synchronous fallback without reparenting or revealing the originals', async () => {
    const scene = new Scene();
    const parent = new Group();
    const original = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
    const camera = new PerspectiveCamera();
    camera.layers.set(3);
    original.visible = false;
    original.add(new Group());
    parent.add(original);
    scene.add(parent);
    let captured;
    const renderer = { compile: vi.fn((root) => { [captured] = root.children; }) };
    expect(await warmFirstPaced({ renderer, scene, camera })).toMatchObject({ compiled: 1, settled: true });
    expect(captured).toMatchObject({ visible: true, frustumCulled: false, children: [] });
    expect(captured.layers.mask).toBe(camera.layers.mask);
    expect(captured.geometry).toBe(original.geometry);
    expect(original.visible).toBe(false);
    expect(original.parent).toBe(parent);
    expect(original.children).toHaveLength(1);
  });

  it('counts compilation failures and overruns and continues within the time cap', async () => {
    let time = 0;
    const renderer = { compile: vi.fn(() => { time += 9; throw new Error('context lost'); }) };
    const result = await warmFirstPaced({
      renderer, scene: sampleScene(4), now: () => time, maxTotalMs: 15, yieldFrame: () => {},
    });
    expect(result).toMatchObject({
      compiled: 0, batches: 2, failed: 2, elapsedMs: 18, maxBatchMs: 9,
      budgetExceededBatches: 2, aborted: false, settled: false,
    });
  });

  it('stops immediately on abort even while an async compile is pending', async () => {
    const controller = new AbortController();
    const compileAsync = vi.fn(() => {
      queueMicrotask(() => controller.abort());
      return new Promise(() => {});
    });
    const yieldFrame = vi.fn();
    const result = await warmFirstPaced({
      renderer: { compileAsync }, scene: sampleScene(2), signal: controller.signal, yieldFrame,
    });
    expect(result).toMatchObject({ compiled: 0, failed: 0, batches: 1, aborted: true, settled: false });
    expect(compileAsync).toHaveBeenCalledOnce();
    expect(yieldFrame).not.toHaveBeenCalled();
  });

  it('times out a stalled compile and distinguishes timeout from abort', async () => {
    vi.useFakeTimers();
    try {
      const result = warmFirstPaced({
        renderer: { compileAsync: () => new Promise(() => {}) },
        scene: sampleScene(2), now: Date.now, maxTotalMs: 25,
      });
      await vi.advanceTimersByTimeAsync(25);
      await expect(result).resolves.toMatchObject({
        compiled: 0, batches: 1, failed: 0, elapsedMs: 25, maxBatchMs: 25, aborted: false, settled: false,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('skips work pre-abort and settles an empty scene', async () => {
    const controller = new AbortController();
    controller.abort();
    const renderer = { compile: vi.fn() };
    const onProgress = vi.fn();
    const canceled = await warmFirstPaced({ renderer, scene: sampleScene(2), signal: controller.signal, onProgress });
    expect(canceled).toMatchObject({ aborted: true, batches: 0, settled: false });
    expect(onProgress).not.toHaveBeenCalled();
    const empty = await warmFirstPaced({ renderer, scene: sampleScene(0), onProgress });
    expect(empty).toMatchObject({ aborted: false, batches: 0, settled: true });
    expect(onProgress).toHaveBeenCalledExactlyOnceWith(1, 'shaders');
    expect(renderer.compile).not.toHaveBeenCalled();
  });
});
