import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  REST_REFINE_DEFAULTS,
  createInteriorPathTracer,
  createRestRefineState,
  prepareSceneForParity,
  recommendedWebGPUOptions,
} from './interiorPathTrace';

describe('recommendedWebGPUOptions', () => {
  it('enables trackTimestamp and lifts buffer limits from the adapter', () => {
    const opts = recommendedWebGPUOptions({
      limits: {
        maxStorageBufferBindingSize: 1024 * 1024 * 1024,
        maxBufferSize: 2 * 1024 * 1024 * 1024,
      },
    });
    expect(opts.trackTimestamp).toBe(true);
    expect(opts.powerPreference).toBe('high-performance');
    expect(opts.requiredLimits).toEqual({
      maxStorageBufferBindingSize: 1024 * 1024 * 1024,
      maxBufferSize: 2 * 1024 * 1024 * 1024,
    });
  });

  it('omits requiredLimits cleanly when adapter limits are unavailable', () => {
    expect(recommendedWebGPUOptions(null)).toEqual({
      trackTimestamp: true,
      powerPreference: 'high-performance',
    });
  });
});

describe('prepareSceneForParity', () => {
  it('raises anisotropy and smooths static curved meshes while skipping rigs, tangents, quads and transparent panes', () => {
    const root = new THREE.Group();
    const tex = new THREE.Texture();
    const mat = new THREE.MeshStandardMaterial({ map: tex });

    const sphere = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), mat);
    const tangentGeom = new THREE.SphereGeometry(1, 8, 6);
    tangentGeom.setAttribute('tangent', new THREE.Float32BufferAttribute(new Float32Array(tangentGeom.attributes.position.count * 4), 4));
    const withTangents = new THREE.Mesh(tangentGeom, mat);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    const glass = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.2 }));
    const skinned = new THREE.SkinnedMesh(new THREE.SphereGeometry(1, 8, 6), mat);
    const noSmooth = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), mat);
    noSmooth.userData.noCreaseSmooth = true;

    root.add(sphere, withTangents, quad, glass, skinned, noSmooth);

    const first = prepareSceneForParity(root, { anisotropy: 16, creaseDeg: 48 });
    expect(first.anisotropyUpdated).toBe(1);
    expect(tex.anisotropy).toBe(16);
    expect(first.smoothedGeometries).toBe(1);
    expect(first.skippedGeometries).toBe(5);
    expect(sphere.geometry.userData.creaseSmoothed).toBe(true);

    // Re-running is idempotent
    const second = prepareSceneForParity(root, { anisotropy: 16, creaseDeg: 48 });
    expect(second.anisotropyUpdated).toBe(0);
    expect(second.smoothedGeometries).toBe(0);
  });
});

describe('createRestRefineState', () => {
  it('waits restDelayMs after input, accumulates to completion, and drops instantaneously on input', () => {
    const sm = createRestRefineState({ restDelayMs: 180, maxSamples: 16 });
    expect(sm.step(0).state).toBe('disabled');

    sm.enable(100);
    expect(sm.step(200)).toEqual({ state: 'waiting', shouldTrace: false, shouldPresent: false, samples: 0 });
    expect(sm.step(279).shouldTrace).toBe(false);
    expect(sm.step(280)).toEqual({ state: 'accumulating', shouldTrace: true, shouldPresent: true, samples: 0 });

    sm.recordFrame(16, { min: 1, avg: 1, renderTime: 16, finished: 0 }, 296);
    expect(sm.snapshot().samples).toBe(1);

    // Any movement/aim/click/combat event immediately drops back to real-time
    expect(sm.notifyInput(310, 'move')).toBe(true);
    expect(sm.snapshot().state).toBe('waiting');
    expect(sm.snapshot().samples).toBe(0);
    expect(sm.step(400).shouldTrace).toBe(false);
    expect(sm.step(490).shouldTrace).toBe(true);

    sm.recordFrame(12, { min: 16, avg: 16, renderTime: 200, finished: 1 }, 600);
    expect(sm.snapshot().state).toBe('complete');
    expect(sm.step(700)).toEqual({ state: 'complete', shouldTrace: false, shouldPresent: true, samples: 16 });

    // Input interrupts completed frame as well
    expect(sm.notifyInput(750, 'fire')).toBe(true);
    expect(sm.snapshot().state).toBe('waiting');
  });

  it('backs off on sustained slow frames (GPU-share guard) and recovers after cooldown', () => {
    const sm = createRestRefineState({ restDelayMs: 100, maxFrameMs: 120, slowFrameLimit: 3, guardBackoffMs: 1000 });
    sm.enable(0);
    expect(sm.step(100).shouldTrace).toBe(true);

    sm.recordFrame(150, null, 250);
    sm.recordFrame(160, null, 410);
    expect(sm.snapshot().state).toBe('accumulating');
    sm.recordFrame(170, null, 580);

    expect(sm.snapshot().state).toBe('backoff');
    expect(sm.snapshot().lastFallback?.reason).toBe('slow-frames');
    expect(sm.step(900).shouldTrace).toBe(false);

    // After cooldown it enters waiting, then waits restDelayMs again
    expect(sm.step(1580).state).toBe('waiting');
    expect(sm.step(1600).shouldTrace).toBe(false);
    expect(sm.step(1680).shouldTrace).toBe(true);
  });

  it('backs off when sample rate collapses below minSamplesPerSecond after afterMs', () => {
    const sm = createRestRefineState({ restDelayMs: 0, afterMs: 400, minSamplesPerSecond: 12, guardBackoffMs: 500 });
    sm.enable(0);
    sm.step(0);
    sm.recordFrame(20, { min: 1, avg: 1, renderTime: 50, finished: 0 }, 50);
    sm.recordFrame(20, { min: 2, avg: 2, renderTime: 550, finished: 0 }, 550); // 2 spp/s < 12
    expect(sm.snapshot().state).toBe('backoff');
    expect(sm.snapshot().lastFallback?.reason).toBe('low-sample-rate');
  });
});

describe('createInteriorPathTracer', () => {
  it('falls back cleanly without WebGPU backend', async () => {
    const pt = createInteriorPathTracer({ backend: { isWebGPUBackend: false } }, new THREE.Scene(), new THREE.PerspectiveCamera());
    const res = await pt.enable();
    expect(res.available).toBe(false);
    expect(res.reason).toMatch(/WebGPU/i);
    expect(pt.active).toBe(false);
    expect(pt.tick()).toBe(false);
    pt.dispose();
  });

  it('falls back cleanly when optional package is unavailable', async () => {
    const pt = createInteriorPathTracer(
      { backend: { isWebGPUBackend: true } },
      new THREE.Scene(),
      new THREE.PerspectiveCamera(),
      { createPathTracer: async () => ({ available: false, reason: 'Optional package unavailable' }) },
    );
    const res = await pt.enable();
    expect(res.available).toBe(false);
    expect(res.reason).toMatch(/unavailable/i);
    expect(pt.status().active).toBe(false);
  });

  it('progressively refines when idle, drops back immediately on input, calls present, and disposes cleanly', async () => {
    let clock = 0;
    const renderSample = vi.fn();
    const updateCamera = vi.fn();
    const setScene = vi.fn(async () => {});
    const dispose = vi.fn();
    const present = vi.fn();
    const onFallback = vi.fn();
    let resolveCounts;

    const fakePT = {
      frameTime: 14,
      complete: false,
      renderSample,
      updateCamera,
      getSampleCountsAsync: vi.fn(() => new Promise((r) => { resolveCounts = r; })),
    };
    const createPathTracer = vi.fn(async (_r, _s, _c, passedOpts) => {
      expect(passedOpts.renderToCanvas).toBe(false);
      expect(passedOpts.maxSamples).toBe(REST_REFINE_DEFAULTS.maxSamples);
      expect(passedOpts.maxBounces).toBe(REST_REFINE_DEFAULTS.maxBounces);
      expect(passedOpts.clampIndirect).toBe(REST_REFINE_DEFAULTS.clampIndirect);
      return { available: true, pathTracer: fakePT, denoiser: { dispose: vi.fn() }, setScene, dispose };
    });

    const ctrl = createInteriorPathTracer(
      { backend: { isWebGPUBackend: true } },
      new THREE.Scene(),
      new THREE.PerspectiveCamera(),
      { now: () => clock, createPathTracer, present, onFallback, restDelayMs: 180 },
    );

    const enabled = await ctrl.enable();
    expect(enabled.available).toBe(true);
    expect(enabled.hasDenoiser).toBe(true);
    expect(setScene).toHaveBeenCalledTimes(1);
    expect(ctrl.needsFrame).toBe(true);

    // Before restDelayMs, tick returns false so real-time raster draws
    clock = 100;
    expect(ctrl.tick()).toBe(false);
    expect(renderSample).not.toHaveBeenCalled();

    // After restDelayMs, tick starts accumulating and presenting
    clock = 200;
    expect(ctrl.tick()).toBe(true);
    expect(renderSample).toHaveBeenCalledTimes(1);
    expect(present).toHaveBeenCalledWith(fakePT);

    // Resolve sample counts to complete
    resolveCounts({ min: 16, avg: 16, renderTime: 220, finished: 1 });
    await Promise.resolve();
    expect(ctrl.status().state.state).toBe('complete');
    expect(ctrl.needsFrame).toBe(false);

    // Input instantaneously interrupts back to real-time waiting
    ctrl.notifyInput('move');
    expect(ctrl.status().state.state).toBe('waiting');
    expect(ctrl.tick()).toBe(false);
    expect(ctrl.needsFrame).toBe(true);

    // Next idle tick flushes updateCamera before sampling
    clock = 400;
    expect(ctrl.tick()).toBe(true);
    expect(updateCamera).toHaveBeenCalledTimes(1);
    expect(renderSample).toHaveBeenCalledTimes(2);

    ctrl.dispose();
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(ctrl.active).toBe(false);
  });

  it('prevents leaking handles when dispose() runs while enable() is still pending', async () => {
    const dispose = vi.fn();
    let resolveCreate;
    const ctrl = createInteriorPathTracer(
      { backend: { isWebGPUBackend: true } },
      new THREE.Scene(),
      new THREE.PerspectiveCamera(),
      { createPathTracer: () => new Promise((r) => { resolveCreate = r; }) },
    );
    const pending = ctrl.enable();
    ctrl.dispose();
    resolveCreate({ available: true, pathTracer: {}, denoiser: null, setScene: async () => {}, dispose });
    const res = await pending;
    expect(res.available).toBe(false);
    expect(dispose).toHaveBeenCalledTimes(1);
  });
});
