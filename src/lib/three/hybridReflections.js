// Tier-1 Real-Time Hybrid Reflections (60-120 FPS) for WebGPU routes (+0 raw GLSL).
// Wraps `@pmndrs/reflections/three` (box-projected prefiltered reflection probes +
// screen-space reflections + WebGPU ray-traced fallback over `@pmndrs/raytracer` &
// `@pmndrs/bvh` GPU-refit BVH) via a lazy dynamic import so initial bundles and
// WebGL2 fallbacks stay untouched.
//
// Zero-rewrite site-wide contract for Waves 1-3:
//   createHybridReflections(renderer, scene, camera, opts) -> Promise<handle>
//   handle: { available, mode, hasRayTracing, preset, bake(), refit(),
//             render(camera?, opts?) -> boolean, getState(), dispose() }

export const REFLECTION_TIERS = Object.freeze({
  ultra: Object.freeze({ preset: 'default', rayTracing: true }),
  high: Object.freeze({ preset: 'performance', rayTracing: true }),
  mid: Object.freeze({ preset: 'performance', rayTracing: false }),
  low: Object.freeze({ preset: 'off', rayTracing: false }),
});

/**
 * Resolve reflection tier settings from a quality tier or explicit override.
 */
export function resolveReflectionTier(tier = 'ultra', { rayTracing = null, preset = null } = {}) {
  const base = REFLECTION_TIERS[tier] ?? REFLECTION_TIERS.ultra;
  const resolvedPreset = preset ?? base.preset;
  if (resolvedPreset === 'off') return { enabled: false, preset: 'off', rayTracing: false };
  return {
    enabled: true,
    preset: resolvedPreset,
    rayTracing: rayTracing !== null ? Boolean(rayTracing) : base.rayTracing,
  };
}

const defaultImporter = () => import('@pmndrs/reflections/three');

/**
 * Guard against Three.js r187 TSL G-buffer crash (`context.setupClearcoatNormal is not a function`)
 * when a non-physical MeshStandardMaterial has a rogue `clearcoat` property assigned.
 */
export function sanitizeClearcoatMaterials(scene) {
  let fixed = 0;
  scene?.traverse?.((obj) => {
    if (!obj?.isMesh || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (m && !m.isMeshPhysicalMaterial && 'clearcoat' in m) {
        delete m.clearcoat;
        delete m.clearcoatRoughness;
        fixed += 1;
      }
    }
  });
  return fixed;
}

const makeUnavailable = (reason, tier = 'off') => ({
  available: false,
  mode: 'fallback',
  hasRayTracing: false,
  preset: tier,
  reason,
  bake() {},
  refit() {},
  render() {
    return false;
  },
  getState() {
    return { available: false, mode: 'fallback', hasRayTracing: false, preset: tier, reason };
  },
  dispose() {},
});

/**
 * Create a lazy WebGPU Tier-1 hybrid reflections pass over a Three.js scene.
 * Returns a safe fallback handle (`available: false`, `render() => false`) on WebGL2,
 * on `low` tier, or if `@pmndrs/reflections` cannot initialize on the current device.
 */
export async function createHybridReflections(renderer, scene, camera = null, opts = {}) {
  const cfg = resolveReflectionTier(opts.tier ?? 'ultra', {
    rayTracing: opts.rayTracing ?? null,
    preset: opts.preset ?? null,
  });

  if (!cfg.enabled) return makeUnavailable('Hybrid reflections disabled for tier', cfg.preset);
  if (!renderer?.backend?.isWebGPUBackend) return makeUnavailable('WebGPU backend is not available', cfg.preset);
  if (!scene) return makeUnavailable('A THREE.Scene is required', cfg.preset);

  const loadModule = opts.importer ?? defaultImporter;
  let mod;
  try {
    mod = await loadModule();
  } catch (err) {
    return makeUnavailable(`@pmndrs/reflections unavailable: ${err?.message ?? err}`, cfg.preset);
  }

  const Reflections = mod?.Reflections;
  if (!Reflections || typeof Reflections.create !== 'function') {
    return makeUnavailable('@pmndrs/reflections/three did not export Reflections.create', cfg.preset);
  }

  let instance = null;
  let disposed = false;
  let frames = 0;
  let refits = 0;
  let bakes = 0;
  let lastError = null;
  let activeCamera = camera;

  sanitizeClearcoatMaterials(scene);

  try {
    instance = await Reflections.create(renderer, scene, {
      preset: cfg.preset,
      rayTracing: cfg.rayTracing,
      ...(opts.probes ? { probes: opts.probes } : {}),
      ...(opts.denoiser ? { denoiser: opts.denoiser } : {}),
      ...(opts.settings ? { settings: opts.settings } : {}),
    });
  } catch (err) {
    // Graceful downgrade: if ray-traced fallback fails on constrained adapter limits, retry SSR+probes only.
    if (cfg.rayTracing && opts.retryWithoutRayTracing !== false) {
      try {
        instance = await Reflections.create(renderer, scene, {
          preset: cfg.preset,
          rayTracing: false,
          ...(opts.probes ? { probes: opts.probes } : {}),
          ...(opts.denoiser ? { denoiser: opts.denoiser } : {}),
          ...(opts.settings ? { settings: opts.settings } : {}),
        });
      } catch (err2) {
        return makeUnavailable(`Reflections.create failed: ${err2?.message ?? err2}`, cfg.preset);
      }
    } else {
      return makeUnavailable(`Reflections.create failed: ${err?.message ?? err}`, cfg.preset);
    }
  }

  const hasRayTracing = Boolean(instance?.trace);

  return {
    available: true,
    mode: hasRayTracing ? 'hybrid-rt' : 'ssr-probes',
    hasRayTracing,
    preset: cfg.preset,
    instance,
    bake() {
      if (disposed || !instance) return;
      instance.bake?.();
      bakes += 1;
    },
    refit() {
      if (disposed || !instance?.trace?.refit) return;
      instance.trace.refit();
      refits += 1;
    },
    render(cam = activeCamera, renderOpts = undefined) {
      if (disposed || !instance || !cam) return false;
      activeCamera = cam;
      try {
        instance.render(cam, renderOpts);
        frames += 1;
        return true;
      } catch (err) {
        lastError = String(err?.message ?? err);
        return false;
      }
    },
    getState() {
      return {
        available: !disposed,
        mode: hasRayTracing ? 'hybrid-rt' : 'ssr-probes',
        hasRayTracing,
        preset: cfg.preset,
        frames,
        bakes,
        refits,
        lastError,
      };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      try {
        instance?.dispose?.();
      } catch {
        /* already freed */
      }
      instance = null;
    },
  };
}
