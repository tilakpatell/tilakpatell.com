// Shared lazy opt-in WebGPU path-tracing rest-refine controller (+0 raw GLSL, +0 RAF loops).
// Sits in src/lib/three/ so runtime/imperial/, components/cockpit/ and components/universe/
// share one controller with zero upward imports.
//
// Display transform: defaults to renderToCanvas = false so WebGPU callers present beauty output
// once through agxLutNode (public/luts/agx_punchy_33.cube) with RenderPipeline.outputColorTransform
// = false (no double tonemapping). Optional packages (three-gpu-pathtracer/webgpu, oidn-webgpu)
// are loaded only via createOptionalPathTracer's Vite-ignored dynamic imports.

import { applyAnisotropy, createOptionalPathTracer, smoothCreaseNormals } from './webgpuParity';

/** Default parameters for progressive rest-refine accumulation and GPU-share guarding. */
export const REST_REFINE_DEFAULTS = Object.freeze({
  restDelayMs: 180,
  minSamples: 1,
  maxSamples: 16,
  maxBounces: 8,
  clampIndirect: 12,
  maxFrameMs: 120,
  slowFrameLimit: 10,
  minSamplesPerSecond: 12,
  afterMs: 400,
  guardBackoffMs: 2500,
  anisotropy: 16,
  creaseDeg: 48,
  renderToCanvas: false,
});

const defaultNow = () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());

/**
 * Recommended WebGPURenderer options for path tracing + single-submission OIDN denoising:
 * enables timestamp queries (needed for three-gpu-pathtracer frameTime on r187) and lifts
 * storage/buffer limits from WebGPU's 128 MiB default to the adapter's advertised maxima.
 */
export function recommendedWebGPUOptions(adapter) {
  const limits = adapter?.limits;
  const requiredLimits = limits
    ? {
      ...(limits.maxStorageBufferBindingSize != null ? { maxStorageBufferBindingSize: limits.maxStorageBufferBindingSize } : {}),
      ...(limits.maxBufferSize != null ? { maxBufferSize: limits.maxBufferSize } : {}),
    }
    : undefined;
  return {
    trackTimestamp: true,
    powerPreference: 'high-performance',
    ...(requiredLimits && Object.keys(requiredLimits).length > 0 ? { requiredLimits } : {}),
  };
}

const hasTransparentMaterial = (obj) => {
  const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
  return mats.some((m) => Boolean(m?.transparent));
};

/**
 * Apply anisotropic filtering and selective curvature crease-normal smoothing to static
 * curved meshes beneath `root`, leaving skinned rigs, instanced pools, flat quads,
 * transparent panes, exterior/noLightmap markers and pre-baked tangents untouched.
 */
export function prepareSceneForParity(root, { anisotropy = REST_REFINE_DEFAULTS.anisotropy, creaseDeg = REST_REFINE_DEFAULTS.creaseDeg, smoothMeshes = true } = {}) {
  if (!root || typeof root.traverse !== 'function') {
    return { anisotropyUpdated: 0, smoothedGeometries: 0, skippedGeometries: 0 };
  }
  const anisotropyUpdated = applyAnisotropy(root, anisotropy);
  let smoothedGeometries = 0;
  let skippedGeometries = 0;
  if (!smoothMeshes) return { anisotropyUpdated, smoothedGeometries, skippedGeometries };

  const seen = new Set();
  root.traverse((obj) => {
    if (!obj?.isMesh || !obj.geometry) return;
    const geom = obj.geometry;
    if (seen.has(geom)) return;
    seen.add(geom);

    const pos = geom.attributes?.position;
    const skip = (
      Boolean(obj.isSkinnedMesh)
      || Boolean(obj.isInstancedMesh)
      || Boolean(obj.userData?.noCreaseSmooth)
      || Boolean(obj.userData?.preserveNormals)
      || Boolean(obj.userData?.outside)
      || Boolean(obj.userData?.noLightmap)
      || Boolean(geom.userData?.creaseSmoothed)
      || Boolean(geom.attributes?.tangent) // preserve pre-baked MikkTSpace tangents
      || hasTransparentMaterial(obj)
      || !pos
      || pos.count < 12 // skip tiny flat quads / screens / decals
    );
    if (skip) {
      skippedGeometries += 1;
      return;
    }
    smoothCreaseNormals(geom, creaseDeg);
    geom.userData = { ...geom.userData, creaseSmoothed: true };
    smoothedGeometries += 1;
  });

  return { anisotropyUpdated, smoothedGeometries, skippedGeometries };
}

/**
 * Pure progressive rest-refine state machine with instantaneous input drop-back and
 * GPU-share contention backoff (no DOM, no WebGPU, no timers).
 */
export function createRestRefineState(opts = {}) {
  const cfg = { ...REST_REFINE_DEFAULTS, ...opts };
  let state = 'disabled';
  let enabled = false;
  let lastInputMs = 0;
  let samples = 0;
  let firstSample = null;
  let slowFrames = 0;
  let backoffUntilMs = 0;
  let lastFallback = null;
  const events = [];

  const pushEvent = (evt) => {
    events.push(evt);
    if (events.length > 16) events.shift();
  };

  return {
    config: Object.freeze({ ...cfg }),
    enable(nowMs = 0) {
      enabled = true;
      lastInputMs = nowMs;
      samples = 0;
      firstSample = null;
      slowFrames = 0;
      backoffUntilMs = 0;
      state = 'waiting';
      return state;
    },
    disable() {
      enabled = false;
      samples = 0;
      firstSample = null;
      slowFrames = 0;
      backoffUntilMs = 0;
      state = 'disabled';
      return state;
    },
    notifyInput(nowMs = 0, reason = 'input') {
      if (!enabled) return false;
      const interrupted = state === 'accumulating' || state === 'complete';
      lastInputMs = nowMs;
      samples = 0;
      firstSample = null;
      slowFrames = 0;
      if (state !== 'backoff') state = 'waiting';
      if (interrupted) pushEvent({ type: 'interrupt', reason, atMs: nowMs });
      return interrupted;
    },
    recordFrame(frameMs = 0, counts = null, nowMs = 0) {
      if (!enabled || state === 'disabled') return state;
      const dur = Number(frameMs) || 0;
      slowFrames = dur > cfg.maxFrameMs ? slowFrames + 1 : 0;

      if (counts) {
        if (typeof counts.avg === 'number') samples = counts.avg;
        if (counts.finished >= 1 || (counts.min ?? 0) >= cfg.maxSamples) {
          state = 'complete';
          slowFrames = 0;
          return state;
        }
        if ((counts.min ?? 0) >= 1 && !firstSample) {
          firstSample = { t: Number(counts.renderTime) || 0, n: Number(counts.avg) || 0 };
        }
      }

      if (state === 'backoff') return state;

      const renderTime = Number(counts?.renderTime) || 0;
      const since = firstSample ? Math.max(0, renderTime - firstSample.t) : 0;
      const rate = firstSample && since > 0 ? (1000 * ((Number(counts?.avg) || 0) - firstSample.n)) / since : Infinity;
      const slowRate = firstSample && since >= cfg.afterMs && rate < cfg.minSamplesPerSecond;
      const stalledFirst = Boolean(counts) && !firstSample && renderTime > 10 * cfg.afterMs;
      const slowStreak = slowFrames >= cfg.slowFrameLimit;

      if (slowRate || stalledFirst || slowStreak) {
        state = 'backoff';
        backoffUntilMs = nowMs + cfg.guardBackoffMs;
        lastFallback = {
          reason: slowStreak ? 'slow-frames' : stalledFirst ? 'first-sample-stall' : 'low-sample-rate',
          frameMs: dur,
          renderMs: renderTime,
          samplesPerSecond: Number.isFinite(rate) ? Number(rate.toFixed(2)) : null,
          atMs: nowMs,
        };
        pushEvent({ type: 'fallback', ...lastFallback });
      }
      return state;
    },
    step(nowMs = 0) {
      if (!enabled) {
        state = 'disabled';
        return { state, shouldTrace: false, shouldPresent: false, samples: 0 };
      }
      if (state === 'backoff') {
        if (nowMs >= backoffUntilMs) {
          state = 'waiting';
          lastInputMs = nowMs;
          slowFrames = 0;
          firstSample = null;
          samples = 0;
        }
      } else if ((state === 'waiting' || state === 'idle') && nowMs - lastInputMs >= cfg.restDelayMs) {
        state = 'accumulating';
      }
      return {
        state,
        shouldTrace: state === 'accumulating',
        shouldPresent: state === 'accumulating' || state === 'complete',
        samples,
      };
    },
    reset(nowMs = 0) {
      if (!enabled) {
        state = 'disabled';
        return state;
      }
      samples = 0;
      firstSample = null;
      slowFrames = 0;
      backoffUntilMs = 0;
      lastInputMs = nowMs;
      state = 'waiting';
      return state;
    },
    snapshot() {
      return {
        state,
        enabled,
        samples,
        slowFrames,
        backoffUntilMs,
        lastInputMs,
        lastFallback,
        events: events.slice(),
      };
    },
  };
}

/**
 * Shared lazy opt-in interior/station path-tracer wrapper over createOptionalPathTracer.
 * Never throws or logs errors when WebGPU, three-gpu-pathtracer, or oidn-webgpu are absent.
 */
export function createInteriorPathTracer(renderer, scene, camera, opts = {}) {
  const now = opts.now ?? defaultNow;
  const machine = createRestRefineState(opts);
  const createPT = opts.createPathTracer ?? createOptionalPathTracer;
  const defaultPresent = opts.present ?? null;

  let currentScene = scene;
  let currentCamera = camera;
  let handle = null;
  let active = false;
  let disposed = false;
  let generation = 0;
  let inFlight = false;
  let cameraDirty = false;
  let lastReason = null;

  const dropHandle = () => {
    const prev = handle;
    handle = null;
    inFlight = false;
    cameraDirty = false;
    prev?.dispose?.();
  };

  return {
    get active() {
      return active && Boolean(handle);
    },
    get available() {
      return Boolean(renderer?.backend?.isWebGPUBackend);
    },
    get needsFrame() {
      if (!active || !handle) return false;
      const st = machine.snapshot().state;
      return st === 'waiting' || st === 'accumulating';
    },
    async enable(overrides = {}) {
      if (disposed) return { available: false, reason: 'Path tracer has been disposed' };
      if (!renderer?.backend?.isWebGPUBackend) {
        lastReason = 'WebGPU backend is not available';
        return { available: false, reason: lastReason };
      }

      const targetScene = overrides.scene ?? currentScene;
      const targetCamera = overrides.camera ?? currentCamera;
      currentScene = targetScene;
      currentCamera = targetCamera;

      const gen = ++generation;
      if (overrides.prepareParity !== false && targetScene) {
        prepareSceneForParity(targetScene, {
          anisotropy: overrides.anisotropy ?? opts.anisotropy ?? REST_REFINE_DEFAULTS.anisotropy,
          creaseDeg: overrides.creaseDeg ?? opts.creaseDeg ?? REST_REFINE_DEFAULTS.creaseDeg,
          smoothMeshes: overrides.smoothMeshes ?? opts.smoothMeshes ?? true,
        });
      }

      const ptOpts = {
        renderToCanvas: overrides.renderToCanvas ?? opts.renderToCanvas ?? REST_REFINE_DEFAULTS.renderToCanvas,
        renderDelay: overrides.renderDelay ?? 0,
        fadeDuration: overrides.fadeDuration ?? 0,
        minSamples: overrides.minSamples ?? opts.minSamples ?? REST_REFINE_DEFAULTS.minSamples,
        maxSamples: overrides.maxSamples ?? opts.maxSamples ?? REST_REFINE_DEFAULTS.maxSamples,
        maxBounces: overrides.maxBounces ?? opts.maxBounces ?? REST_REFINE_DEFAULTS.maxBounces,
        clampIndirect: overrides.clampIndirect ?? opts.clampIndirect ?? REST_REFINE_DEFAULTS.clampIndirect,
        denoise: overrides.denoise ?? opts.denoise ?? true,
        enableOidn: overrides.enableOidn ?? opts.enableOidn ?? Boolean(overrides.oidnWeightsUrl ?? opts.oidnWeightsUrl),
        oidnWeightsUrl: overrides.oidnWeightsUrl ?? opts.oidnWeightsUrl,
        makeDenoiser: overrides.makeDenoiser ?? opts.makeDenoiser,
        importer: overrides.importer ?? opts.importer,
        pathtracerModule: overrides.pathtracerModule ?? opts.pathtracerModule,
        oidnModule: overrides.oidnModule ?? opts.oidnModule,
        atlasFix: overrides.atlasFix ?? opts.atlasFix ?? true,
      };

      let res;
      try {
        res = await createPT(renderer, targetScene, targetCamera, ptOpts);
      } catch (err) {
        lastReason = `Path tracer unavailable: ${err?.message ?? err}`;
        return { available: false, reason: lastReason };
      }

      if (disposed || gen !== generation) {
        res?.dispose?.();
        return { available: false, reason: disposed ? 'Path tracer has been disposed' : 'Superseded by newer enable()' };
      }
      if (!res?.available) {
        lastReason = res?.reason ?? 'Optional path tracer unavailable';
        return { available: false, reason: lastReason };
      }

      dropHandle();
      handle = res;
      try {
        await res.setScene?.();
      } catch (err) {
        if (handle === res) dropHandle();
        lastReason = `Failed to upload scene to path tracer: ${err?.message ?? err}`;
        return { available: false, reason: lastReason };
      }

      if (disposed || gen !== generation) {
        if (handle === res) dropHandle();
        return { available: false, reason: disposed ? 'Path tracer has been disposed' : 'Superseded by newer enable()' };
      }

      active = true;
      lastReason = null;
      machine.enable(now());
      return {
        available: true,
        hasDenoiser: Boolean(res.denoiser),
        pathTracer: res.pathTracer,
        state: machine.snapshot(),
      };
    },
    notifyInput(reason = 'input') {
      if (!active || !handle) return false;
      cameraDirty = true;
      return machine.notifyInput(now(), reason);
    },
    setCamera(nextCamera) {
      if (!nextCamera || nextCamera === currentCamera) return false;
      currentCamera = nextCamera;
      cameraDirty = true;
      if (active && handle) machine.notifyInput(now(), 'camera');
      return true;
    },
    async setScene(nextScene, nextCamera = currentCamera) {
      currentScene = nextScene;
      currentCamera = nextCamera;
      if (!active || !handle) return false;
      machine.notifyInput(now(), 'scene');
      if (typeof handle.pathTracer?.setScene === 'function') {
        await handle.pathTracer.setScene(nextScene, nextCamera);
      } else {
        await handle.setScene?.();
      }
      cameraDirty = false;
      machine.reset(now());
      return true;
    },
    tick({ nowMs = now(), batch = 1, present = defaultPresent } = {}) {
      if (!active || !handle) return false;
      const step = machine.step(nowMs);
      const pt = handle.pathTracer;

      if (step.state === 'complete') {
        if (typeof present === 'function') present(pt);
        return typeof present === 'function' || Boolean(pt?.renderToCanvas);
      }
      if (!step.shouldTrace) return false;

      if (cameraDirty) {
        pt?.updateCamera?.();
        cameraDirty = false;
      }

      const t0 = now();
      const count = Math.max(1, batch | 0);
      for (let i = 0; i < count; i++) pt?.renderSample?.();
      const cpuMs = Math.max(0, now() - t0);
      const gpuMs = Number(pt?.frameTime) || 0;
      const measuredMs = Math.max(cpuMs, gpuMs);

      if (typeof pt?.getSampleCountsAsync === 'function') {
        if (!inFlight && !pt.complete) {
          inFlight = true;
          const gen = generation;
          Promise.resolve(pt.getSampleCountsAsync()).then(
            (counts) => {
              inFlight = false;
              if (disposed || gen !== generation || !active) return;
              const nextState = machine.recordFrame(measuredMs, counts, now());
              if (nextState === 'backoff') opts.onFallback?.(machine.snapshot());
            },
            () => {
              inFlight = false;
            },
          );
        }
      } else {
        const nextState = machine.recordFrame(measuredMs, null, nowMs);
        if (nextState === 'backoff') {
          opts.onFallback?.(machine.snapshot());
          return false;
        }
      }

      if (typeof present === 'function') present(pt);
      return typeof present === 'function' || Boolean(pt?.renderToCanvas);
    },
    disable() {
      generation += 1;
      active = false;
      machine.disable();
      dropHandle();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      generation += 1;
      active = false;
      machine.disable();
      dropHandle();
    },
    status() {
      return {
        available: Boolean(renderer?.backend?.isWebGPUBackend),
        active: active && Boolean(handle),
        hasDenoiser: Boolean(handle?.denoiser),
        reason: lastReason,
        state: machine.snapshot(),
      };
    },
  };
}
