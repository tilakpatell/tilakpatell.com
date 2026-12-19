import { describe, expect, it, vi } from 'vitest';
import { REFLECTION_TIERS, createHybridReflections, resolveReflectionTier, sanitizeClearcoatMaterials } from './hybridReflections';

describe('resolveReflectionTier', () => {
  it('enables default + rayTracing on ultra, performance + rayTracing on high, SSR-only on mid, and off on low', () => {
    expect(resolveReflectionTier('ultra')).toEqual({ enabled: true, preset: 'default', rayTracing: true });
    expect(resolveReflectionTier('high')).toEqual({ enabled: true, preset: 'performance', rayTracing: true });
    expect(resolveReflectionTier('mid')).toEqual({ enabled: true, preset: 'performance', rayTracing: false });
    expect(resolveReflectionTier('low')).toEqual({ enabled: false, preset: 'off', rayTracing: false });
    expect(REFLECTION_TIERS.ultra.rayTracing).toBe(true);
  });

  it('respects explicit rayTracing and preset overrides', () => {
    expect(resolveReflectionTier('ultra', { rayTracing: false, preset: 'performance' })).toEqual({
      enabled: true,
      preset: 'performance',
      rayTracing: false,
    });
  });
});

describe('createHybridReflections', () => {
  it('falls back cleanly without WebGPU or on low tier', async () => {
    const noGpu = await createHybridReflections({ backend: { isWebGPUBackend: false } }, {}, {});
    expect(noGpu.available).toBe(false);
    expect(noGpu.mode).toBe('fallback');
    expect(noGpu.render()).toBe(false);

    const low = await createHybridReflections({ backend: { isWebGPUBackend: true } }, {}, {}, { tier: 'low' });
    expect(low.available).toBe(false);
    expect(low.preset).toBe('off');
  });

  it('creates hybrid-rt handle, delegates bake/refit/render/dispose, and reports telemetry', async () => {
    const bake = vi.fn();
    const refit = vi.fn();
    const render = vi.fn();
    const dispose = vi.fn();
    const create = vi.fn(async () => ({
      trace: { refit },
      bake,
      render,
      dispose,
    }));
    const importer = vi.fn(async () => ({ Reflections: { create } }));
    const renderer = { backend: { isWebGPUBackend: true } };
    const scene = { id: 'scene' };
    const camera = { id: 'cam' };

    const h = await createHybridReflections(renderer, scene, camera, { tier: 'ultra', importer });
    expect(h.available).toBe(true);
    expect(h.mode).toBe('hybrid-rt');
    expect(h.hasRayTracing).toBe(true);
    expect(create).toHaveBeenCalledWith(renderer, scene, { preset: 'default', rayTracing: true });

    h.bake();
    h.refit();
    expect(h.render()).toBe(true);
    expect(bake).toHaveBeenCalledTimes(1);
    expect(refit).toHaveBeenCalledTimes(1);
    expect(render).toHaveBeenCalledWith(camera, undefined);
    expect(h.getState()).toMatchObject({ available: true, mode: 'hybrid-rt', hasRayTracing: true, frames: 1, bakes: 1, refits: 1, lastError: null });

    h.dispose();
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(h.render()).toBe(false);
  });

  it('downgrades gracefully to SSR+probes if rayTracing creation throws', async () => {
    const render = vi.fn();
    const create = vi.fn(async (_r, _s, opts) => {
      if (opts.rayTracing) throw new Error('bvh limit');
      return { trace: null, render, dispose: vi.fn() };
    });
    const importer = vi.fn(async () => ({ Reflections: { create } }));
    const h = await createHybridReflections({ backend: { isWebGPUBackend: true } }, { id: 's' }, { id: 'c' }, { tier: 'ultra', importer });
    expect(h.available).toBe(true);
    expect(h.mode).toBe('ssr-probes');
    expect(h.hasRayTracing).toBe(false);
    expect(create).toHaveBeenCalledTimes(2);
    expect(h.render()).toBe(true);
  });

  it('strips rogue clearcoat properties from non-physical MeshStandardMaterial before Reflections.create', () => {
    const stdMat = { isMeshStandardMaterial: true, isMeshPhysicalMaterial: false, clearcoat: 0.9, clearcoatRoughness: 0.1 };
    const physMat = { isMeshPhysicalMaterial: true, clearcoat: 0.9, clearcoatRoughness: 0.1 };
    const fakeScene = {
      traverse(fn) {
        fn({ isMesh: true, material: [stdMat, physMat] });
      },
    };
    expect(sanitizeClearcoatMaterials(fakeScene)).toBe(1);
    expect('clearcoat' in stdMat).toBe(false);
    expect(physMat.clearcoat).toBe(0.9);
  });
});
