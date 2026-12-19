// Unified Live WebGPU Path Tracer (Tier 2 Interactive RT + Tier 3 Converged Cycles 1:1).
// Zero raw GLSL (+0 glsl-sites), zero internal rAF loop (+0 loops), zero extra renderer (+0 renderers).
//
// Built cleanly on top of `webgpuParity.js` (`createOptionalPathTracer`, `loadAgxLut`,
// `agxLutNode`, `createOidn07Denoiser`, `patchAtlasChurn`) with lazy dynamic imports so initial
// bundles and WebGL2 fallbacks stay untouched:
//   - Tier 2 (`?pt=live` / mode 'live'): `@pmndrs/pathtracer` + `@pmndrs/raytracer` + `@pmndrs/bvh`
//     (OpenPBR, ReSTIR DI, GPU-refit two-level TLAS/BLAS via SceneTreesObject3DSync, optional FSR).
//   - Tier 3 (`?pt=1` / `?pt=settle` / mode 'on' | 'settle'): progressive 16-64 spp WebGPU compute
//     path tracing + `oidn-webgpu@0.7.1` denoising + single-pass Blender 5.2 `AgX - Punchy` 33^3 LUT
//     (`RenderPipeline.outputColorTransform = false`), per-frame sample count readback, GPU-share
//     fallback guard, and instant zero-stutter yield to Tier-1 WebGPU raster on camera/input motion.

import * as THREE from 'three';
import {
  DEFAULT_AGX_LUT_URL,
  DEFAULT_OIDN_WEIGHTS_URL,
  agxLutNode,
  createOptionalPathTracer,
  loadAgxLut,
} from './webgpuParity';
import { buildPmndrsSceneInput, rgb3ToRgba4, threeCameraToLookAt } from './pmndrsSceneBridge';

export const PATH_TRACER_MODES = Object.freeze(['off', 'settle', 'live', 'on']);
export const PATH_TRACER_BACKENDS = Object.freeze(['auto', 'three', 'pmndrs']);
export const PT_STORAGE_KEY = 'tp-pt';

const DEFAULT_GUARD = Object.freeze({
  minSamplesPerSecond: 10,
  maxFrameMs: 120,
  afterMs: 450,
  maxSlowFrames: 10,
});

const DEFAULT_BLOOM = Object.freeze({
  strength: 0.1,
  radius: 0.25,
  threshold: 2.6,
});

const defaultImporter = (specifier) => {
  if (specifier === 'three-gpu-pathtracer/webgpu') return import('three-gpu-pathtracer/webgpu');
  if (specifier === 'oidn-webgpu') return import('oidn-webgpu');
  if (specifier === '@pmndrs/pathtracer') return import('@pmndrs/pathtracer');
  if (specifier === '@pmndrs/raytracer') return import('@pmndrs/raytracer');
  if (specifier === '@pmndrs/bvh') return import('@pmndrs/bvh');
  if (specifier === '@pmndrs/bvh/three') return import('@pmndrs/bvh/three');
  if (specifier === '@pmndrs/upscaler/three') return import('@pmndrs/upscaler/three');
  return import(/* @vite-ignore */ specifier);
};

function queryParam(search = '', hash = '', key = 'pt') {
  const fromSearch = new URLSearchParams(search).get(key);
  if (fromSearch !== null) return fromSearch;
  const hashQuery = hash.includes('?') ? hash.slice(hash.indexOf('?') + 1) : '';
  return new URLSearchParams(hashQuery).get(key);
}

/**
 * Parse live path-tracing mode from URL query (`?pt=1|on|settle|live|off|0|<spp>`),
 * optional `?pt_backend=auto|three|pmndrs`, localStorage `tp-pt`, and video setting `pathTracing`.
 */
export function readPathTracerMode({
  search = typeof window !== 'undefined' ? window.location.search : '',
  hash = typeof window !== 'undefined' ? window.location.hash : '',
  stored = null,
  video = null,
  tier = null,
} = {}) {
  let persisted = stored;
  if (persisted === null && typeof window !== 'undefined') {
    try {
      persisted = window.localStorage.getItem(PT_STORAGE_KEY);
    } catch {
      persisted = null;
    }
  }

  const rawQuery = queryParam(search, hash, 'pt');
  const rawBackend = queryParam(search, hash, 'pt_backend');
  const backend = PATH_TRACER_BACKENDS.includes(rawBackend) ? rawBackend : 'auto';
  const raw = rawQuery ?? persisted ?? video ?? (tier === 'ultra' ? 'off' : 'off');
  const norm = String(raw ?? 'off').trim().toLowerCase();

  if (norm === '0' || norm === 'off' || norm === 'false' || norm === '') {
    return { enabled: false, mode: 'off', targetSamples: 0, restDelayMs: 0, backend, restir: false };
  }
  if (norm === 'live' || norm === 'rt' || norm === 'realtime') {
    return { enabled: true, mode: 'live', targetSamples: 1, restDelayMs: 0, backend: backend === 'auto' ? 'pmndrs' : backend, restir: true };
  }
  if (norm === 'settle' || norm === 'rest' || norm === 'auto') {
    return { enabled: true, mode: 'settle', targetSamples: 16, restDelayMs: 650, backend, restir: false };
  }
  const numeric = Number(norm);
  if (Number.isInteger(numeric) && numeric >= 2 && numeric <= 256) {
    return { enabled: true, mode: 'on', targetSamples: numeric, restDelayMs: 1200, backend, restir: false };
  }
  if (norm === '1' || norm === 'on' || norm === 'true') {
    return { enabled: true, mode: 'on', targetSamples: 32, restDelayMs: 1200, backend, restir: false };
  }
  return { enabled: false, mode: 'off', targetSamples: 0, restDelayMs: 0, backend, restir: false };
}

function matricesDiffer(camera, prevWorld, prevProj, eps = 1e-4) {
  camera.updateMatrixWorld?.();
  const mw = camera.matrixWorld?.elements;
  const mp = camera.projectionMatrix?.elements;
  if (!mw || !mp) return false;
  let diff = false;
  for (let i = 0; i < 16; i++) {
    // Ignore sub-pixel TRAA/TAA Halton frustum jitter on projection shear entries (mp[8], mp[9])
    const projEps = (i === 8 || i === 9) ? 0.02 : eps;
    if (Math.abs(mw[i] - prevWorld[i]) > eps || Math.abs(mp[i] - prevProj[i]) > projEps) {
      diff = true;
      break;
    }
  }
  if (diff) {
    prevWorld.set(mw);
    prevProj.set(mp);
  }
  return diff;
}

function captureMatrices(camera, prevWorld, prevProj) {
  camera.updateMatrixWorld?.();
  if (camera.matrixWorld?.elements) prevWorld.set(camera.matrixWorld.elements);
  if (camera.projectionMatrix?.elements) prevProj.set(camera.projectionMatrix.elements);
}

async function readOidnOutput(device, res, w, h) {
  if (res?.output instanceof Float32Array) return res.output;
  if (res?.output?.data instanceof Float32Array) return res.output.data;
  if (res?.output && typeof res.output.getMappedRange === 'function') {
    return new Float32Array(res.output.getMappedRange().slice(0));
  }
  if (typeof GPUTexture !== 'undefined' && res?.output instanceof GPUTexture) {
    const bytesPerRow = Math.ceil((w * 16) / 256) * 256;
    const rb = device.createBuffer({ size: bytesPerRow * h, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const enc = device.createCommandEncoder();
    enc.copyTextureToBuffer({ texture: res.output }, { buffer: rb, bytesPerRow }, { width: w, height: h });
    device.queue.submit([enc.finish()]);
    await rb.mapAsync(GPUMapMode.READ);
    const mapped = new Float32Array(rb.getMappedRange());
    const out = new Float32Array(w * h * 4);
    const stride = bytesPerRow / 4;
    for (let y = 0; y < h; y++) out.set(mapped.subarray(y * stride, y * stride + w * 4), y * w * 4);
    rb.unmap();
    rb.destroy();
    return out;
  }
  return null;
}

/**
 * Create a live frame-driven WebGPU Path Tracer controller (Tier 2 interactive + Tier 3 converged).
 * Call `renderFrame(width, height)` inside the world's existing draw callback:
 * - Returns `true` when the path tracer rendered and presented the frame through single-pass AgX.
 * - Returns `false` when the caller should render its real-time Tier-1 WebGPU raster chain.
 */
export function createLivePathTracer(renderer, scene, camera, opts = {}) {
  const initial = opts.mode
    ? readPathTracerMode({ search: `?pt=${encodeURIComponent(opts.mode)}${opts.backend ? `&pt_backend=${encodeURIComponent(opts.backend)}` : ''}`, hash: '', stored: '' })
    : readPathTracerMode({ video: opts.video, tier: opts.tier });

  let mode = initial.mode;
  let enabled = initial.enabled;
  let targetSamples = opts.maxSamples ?? (initial.targetSamples || 16);
  let restDelayMs = opts.restDelayMs ?? initial.restDelayMs;
  const preferredBackend = opts.backend ?? initial.backend ?? 'auto';
  const maxBounces = opts.maxBounces ?? 8;
  const clampIndirect = opts.clampIndirect ?? 12;
  const batch = Math.max(1, opts.batch ?? 1);
  const lutUrl = opts.lutUrl ?? DEFAULT_AGX_LUT_URL;
  const oidnWeightsUrl = opts.oidnWeightsUrl ?? DEFAULT_OIDN_WEIGHTS_URL;
  const enableOidn = opts.denoise !== false;
  const guardOpts = { ...DEFAULT_GUARD, ...(opts.guard ?? {}) };
  const bloomOpts = opts.bloom === false ? null : { ...DEFAULT_BLOOM, ...(opts.bloom ?? {}) };
  const importer = opts.importer ?? defaultImporter;
  const loadLut = opts.loadLut ?? loadAgxLut;
  const createPt = opts.createOptionalPathTracer ?? createOptionalPathTracer;
  const nowFn = opts.now ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));

  let exposure = opts.exposure ?? 0;
  let activeBackend = preferredBackend === 'pmndrs' || mode === 'live' ? 'pmndrs' : 'three';
  let state = enabled ? 'raster' : 'disabled';
  let reason = null;
  let disposed = false;
  let initPromise = null;
  let ready = false;
  let fellBack = false;
  let denoised = false;
  let samples = 0;
  let oidnMs = null;
  let frameTimeMs = null;
  let repacks = 0;

  let restSince = null;
  let lastInputAt = -Infinity;
  let inFlightCount = false;
  let firstSample = null;
  let slowFrames = 0;
  let filmW = 0;
  let filmH = 0;

  // Backend handles (allocated lazily on first settled frame)
  let threePt = null; // { pathTracer, denoiser, setScene, dispose }
  let pmndrsPt = null; // { kernel, gpuScene, sync, trees, hdrTex, hdrBuf, reading, dispose }
  let beautyRT = null;
  let presentPipeline = null;
  let exposureUniform = null;
  let agxLook = null;

  const prevWorld = new Float32Array(16);
  const prevProj = new Float32Array(16);
  let hasCameraSnapshot = false;

  const isWebGPU = () => Boolean(renderer?.backend?.isWebGPUBackend);

  function resetGuard() {
    fellBack = false;
    firstSample = null;
    slowFrames = 0;
  }

  function checkGuard(counts) {
    if (fellBack || !counts || counts.finished >= 1) return;
    if (counts.min >= 1 && !firstSample) firstSample = { t: counts.renderTime, n: counts.avg };
    const since = firstSample ? counts.renderTime - firstSample.t : 0;
    const rate = since > 0 ? (1000 * (counts.avg - firstSample.n)) / since : Infinity;
    const ft = threePt?.pathTracer?.frameTime ?? frameTimeMs ?? 0;
    slowFrames = ft > guardOpts.maxFrameMs ? slowFrames + 1 : 0;
    if (
      (since >= guardOpts.afterMs && rate < guardOpts.minSamplesPerSecond)
      || (!firstSample && counts.renderTime > 10 * guardOpts.afterMs)
      || slowFrames >= guardOpts.maxSlowFrames
    ) {
      fellBack = true;
      state = 'fallback';
      reason = `GPU contention fallback (${Number.isFinite(rate) ? rate.toFixed(1) : '0'} spp/s, ${ft.toFixed(1)} ms/frame)`;
      opts.onFallback?.({ reason, counts, frameTimeMs: ft });
    }
  }

  async function buildPresentPipeline(w, h, sourceTex) {
    presentPipeline?.dispose?.();
    presentPipeline = null;
    if (opts.makePresentPipeline) {
      const custom = await opts.makePresentPipeline(renderer, sourceTex, agxLook, exposure);
      presentPipeline = custom.pipeline ?? custom;
      exposureUniform = custom.exposureUniform ?? null;
      return;
    }
    const [webgpu, tsl, lutMod, bloomMod] = await Promise.all([
      import('three/webgpu'),
      import('three/tsl'),
      import('three/addons/tsl/display/Lut3DNode.js'),
      bloomOpts ? import('three/addons/tsl/display/BloomNode.js') : Promise.resolve(null),
    ]);
    exposureUniform = tsl.uniform(exposure);
    let hdr = tsl.texture(sourceTex).rgb;
    if (bloomOpts && bloomMod?.bloom) {
      const b = bloomMod.bloom(tsl.vec4(hdr, 1), bloomOpts.strength, bloomOpts.radius, bloomOpts.threshold);
      hdr = hdr.add(b.rgb);
    }
    const out = agxLutNode(tsl, lutMod.lut3D, tsl.vec4(hdr, 1), agxLook, exposureUniform);
    const Pipeline = webgpu.RenderPipeline ?? webgpu.PostProcessing;
    const pipe = new Pipeline(renderer);
    pipe.outputNode = out;
    pipe.outputColorTransform = false;
    pipe.needsUpdate = true;
    presentPipeline = pipe;
  }

  async function initThreeBackend(w, h) {
    const res = await createPt(renderer, scene, camera, {
      importer,
      enableOidn,
      oidnWeightsUrl,
      maxSamples: targetSamples,
      maxBounces,
      clampIndirect,
      renderToCanvas: false,
      renderDelay: 0,
      fadeDuration: 0,
      atlasFix: true,
    });
    if (!res?.available) throw new Error(res?.reason ?? 'three-gpu-pathtracer unavailable');
    threePt = res;
    threePt.pathTracer.addEventListener?.('complete', () => {
      if (disposed) return;
      denoised = Boolean(threePt?.denoiser?.lastRun || enableOidn);
      oidnMs = threePt?.denoiser?.lastRun?.wallMs ?? oidnMs;
      state = 'settled';
      opts.onComplete?.(getState());
    });
    await threePt.setScene();
    const atlas = threePt.pathTracer?._shadingModel?.textureAtlas;
    if (atlas && typeof atlas._renderTextures === 'function' && !atlas.__ptCounted) {
      const orig = atlas._renderTextures.bind(atlas);
      atlas._renderTextures = (...args) => {
        repacks += 1;
        return orig(...args);
      };
      atlas.__ptCounted = true;
    }
    beautyRT = new THREE.RenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });
    await buildPresentPipeline(w, h, beautyRT.texture);
  }

  async function initPmndrsBackend(w, h) {
    const device = renderer?.backend?.device;
    if (!device) throw new Error('WebGPU device unavailable for @pmndrs/pathtracer');
    const [ptMod, rtMod, bvhCore, bvhThree] = await Promise.all([
      importer('@pmndrs/pathtracer'),
      importer('@pmndrs/raytracer'),
      importer('@pmndrs/bvh'),
      importer('@pmndrs/bvh/three'),
    ]);
    const useRestir = mode === 'live' && opts.restir !== false;
    const caps = await rtMod.detectCaps(device);
    const input = buildPmndrsSceneInput(scene, bvhThree, { restir: useRestir, camera });
    if (useRestir && input.options?.texturedEmitters) {
      delete input.options.texturedEmitters;
    }
    const gpuScene = await rtMod.buildGpuScene(device, input, { nodeFormat: 'quantized', chunkData: true });
    const hasTexturedEmitters = Boolean(
      !useRestir && (gpuScene.copy?.texturedEmitters || gpuScene.trace?.texturedEmitters || input.options?.texturedEmitters),
    );
    const wantAovs = Boolean(enableOidn && mode !== 'live');
    const integratorOpts = {
      ...(useRestir ? { restir: { di: true } } : {}),
      ...(hasTexturedEmitters ? { texturedEmitters: true } : {}),
      ...(wantAovs ? { aovs: true } : {}),
    };
    const ptOpts = ptMod.ptSceneOptions(gpuScene, {
      mode: mode === 'live' ? 'realtime' : 'preview',
      ...(Object.keys(integratorOpts).length ? { integrator: integratorOpts } : {}),
    });
    const kernel = await ptMod.PtMegakernel.create(device, caps, ptOpts);
    kernel.setScene(gpuScene.trace, gpuScene.buffers);
    kernel.setFilm(w, h);
    kernel.setCamera(threeCameraToLookAt(camera));
    kernel.setLimits({ maxDepth: mode === 'live' ? 3 : maxBounces, rrStartDepth: 3 });

    let trees = null;
    let sync = null;
    if (mode === 'live') {
      try {
        trees = typeof bvhCore.SceneTrees?.create === 'function'
          ? await bvhCore.SceneTrees.create(device, { nodeFormat: 'quantized' })
          : new bvhCore.SceneTrees(device, { nodeFormat: 'quantized' });
        // Pass renderer + deforming: true so SkinnedMesh rigs (Banthas, Vader, characters)
        // and morphed wind-cloth capes run BvhPosePass GPU refits automatically alongside TLAS updates.
        sync = new bvhThree.SceneTreesObject3DSync(trees, scene, {
          renderer,
          deforming: opts.deforming !== false,
          static: opts.isStatic ?? (() => false),
        });
        sync.sync();
        if (sync.ready) await sync.ready;
        const initEnc = device.createCommandEncoder();
        trees.update(initEnc);
        device.queue.submit([initEnc.finish()]);
      } catch {
        sync?.dispose?.();
        trees?.destroy?.();
        trees = null;
        sync = null;
      }
    }

    let upscaler = null;
    if (opts.upscaler) {
      try {
        const upMod = await importer('@pmndrs/upscaler/three');
        if (upMod?.createUpscaler) {
          upscaler = await upMod.createUpscaler(renderer, opts.upscaler === true ? {} : opts.upscaler);
          await upscaler?.prepare?.();
        }
      } catch {
        upscaler = null;
      }
    }

    const hdrData = new Float32Array(w * h * 4);
    const hdrTex = new THREE.DataTexture(hdrData, w, h, THREE.RGBAFormat, THREE.FloatType);
    hdrTex.flipY = false;
    hdrTex.colorSpace = THREE.LinearSRGBColorSpace;
    hdrTex.needsUpdate = true;
    await buildPresentPipeline(w, h, hdrTex);
    pmndrsPt = {
      device,
      kernel,
      gpuScene,
      trees,
      sync,
      upscaler,
      hdrTex,
      reading: false,
      denoising: false,
      firstLiveFrame: true,
      resetGpu() {
        const enc = device.createCommandEncoder();
        kernel.reset?.(enc);
        device.queue.submit([enc.finish()]);
      },
      dispose() {
        upscaler?.dispose?.();
        kernel.destroy?.();
        gpuScene.destroy?.();
        sync?.dispose?.();
        trees?.destroy?.();
        hdrTex.dispose();
      },
    };
  }

  function ensureInitialized(w, h) {
    if (ready || initPromise || disposed) return;
    if (!isWebGPU()) {
      state = 'unavailable';
      reason = 'WebGPU backend is not available';
      return;
    }
    state = 'initializing';
    filmW = Math.max(1, Math.round(w));
    filmH = Math.max(1, Math.round(h));
    initPromise = (async () => {
      agxLook ??= await loadLut(lutUrl);
      if (activeBackend === 'pmndrs') {
        try {
          await initPmndrsBackend(filmW, filmH);
        } catch (pmErr) {
          if (preferredBackend === 'pmndrs') throw pmErr;
          activeBackend = 'three';
          await initThreeBackend(filmW, filmH);
        }
      } else {
        await initThreeBackend(filmW, filmH);
      }
      if (disposed) {
        disposeResources();
        return;
      }
      ready = true;
      resetGuard();
      state = 'accumulating';
      samples = 0;
      denoised = false;
    })().catch((err) => {
      if (disposed) return;
      console.warn('[livePathTracer] init failed:', err?.message ?? err);
      state = 'unavailable';
      reason = String(err?.message ?? err);
      initPromise = null;
    });
  }

  function abortInFlight() {
    threePt?.denoiser?._abort?.();
  }

  function yieldToRaster() {
    abortInFlight();
    restSince = null;
    samples = 0;
    denoised = false;
    resetGuard();
    if (ready) {
      threePt?.pathTracer?.updateCamera?.();
      pmndrsPt?.resetGpu?.();
    }
    if (enabled && state !== 'unavailable' && state !== 'initializing') state = 'raster';
  }

  function resizeFilm(w, h) {
    const rw = Math.max(1, Math.round(w));
    const rh = Math.max(1, Math.round(h));
    if (rw === filmW && rh === filmH) return;
    filmW = rw;
    filmH = rh;
    if (!ready) return;
    if (beautyRT) {
      beautyRT.setSize(rw, rh);
      threePt?.pathTracer?.updateCamera?.();
    }
    if (pmndrsPt) {
      pmndrsPt.kernel.setFilm(rw, rh);
      const next = new THREE.DataTexture(new Float32Array(rw * rh * 4), rw, rh, THREE.RGBAFormat, THREE.FloatType);
      next.flipY = false;
      next.colorSpace = THREE.LinearSRGBColorSpace;
      next.needsUpdate = true;
      pmndrsPt.hdrTex.dispose();
      pmndrsPt.hdrTex = next;
      buildPresentPipeline(rw, rh, next).catch(() => {});
    }
    samples = 0;
    denoised = false;
  }

  function stepThreeBackend() {
    const pt = threePt?.pathTracer;
    if (!pt || !beautyRT || !presentPipeline) return false;
    if (state !== 'settled') {
      for (let i = 0; i < batch; i++) pt.renderSample();
      frameTimeMs = pt.frameTime ?? frameTimeMs;
      if (!inFlightCount && !pt.complete && typeof pt.getSampleCountsAsync === 'function') {
        inFlightCount = true;
        pt.getSampleCountsAsync().then(
          (counts) => {
            inFlightCount = false;
            if (disposed) return;
            samples = Math.floor(counts?.min ?? counts?.avg ?? samples);
            checkGuard(counts);
            if (counts?.finished >= 1 && !enableOidn) state = 'settled';
          },
          () => {
            inFlightCount = false;
          },
        );
      } else {
        samples = Math.min(targetSamples, samples + batch);
        if (samples >= targetSamples && !enableOidn) state = 'settled';
      }
    }
    if (fellBack) return false;
    pt.renderTo(beautyRT, { output: 'beauty', resize: false });
    renderer.setRenderTarget?.(null);
    presentPipeline.render();
    return true;
  }

  function stepPmndrsBackend() {
    const pm = pmndrsPt;
    if (!pm || !presentPipeline) return false;
    const camDesc = threeCameraToLookAt(camera);
    if (mode === 'live' && !pm.firstLiveFrame && typeof pm.kernel.nextFrame === 'function') {
      pm.kernel.nextFrame(camDesc);
    } else {
      pm.kernel.setCamera(camDesc);
      pm.firstLiveFrame = false;
    }
    const t0 = nowFn();
    const enc = pm.device.createCommandEncoder();
    if (pm.sync && pm.trees) {
      try {
        pm.sync.update();
        pm.trees.update(enc);
      } catch {
        pm.sync.dispose?.();
        pm.trees.destroy?.();
        pm.sync = null;
        pm.trees = null;
      }
    }
    const shouldTrace = mode === 'live' || state !== 'settled';
    if (shouldTrace) {
      pm.kernel.encode(enc, mode === 'live' ? 1 : batch);
    }
    pm.device.queue.submit([enc.finish()]);
    frameTimeMs = nowFn() - t0;
    if (shouldTrace) {
      samples = mode === 'live' ? 1 : Math.min(targetSamples, samples + batch);
    }

    const reachedTarget = mode !== 'live' && samples >= targetSamples;
    if (!pm.reading && !pm.denoising && typeof pm.kernel.readImage === 'function' && (shouldTrace || !denoised)) {
      pm.reading = true;
      pm.kernel.readImage().then(
        async (res) => {
          pm.reading = false;
          const pixels = res?.data ?? res;
          if (disposed || !pixels || pixels.length !== pm.hdrTex.image.data.length) return;
          if (reachedTarget && enableOidn && !denoised) {
            pm.denoising = true;
            try {
              const oidnMod = await importer('oidn-webgpu');
              const d0 = nowFn();
              const unet = await oidnMod.loadDenoiser(oidnWeightsUrl, { device: pm.device, hdr: true });
              const nPx = filmW * filmH;
              const inputs = { color: { data: pixels, width: filmW, height: filmH } };
              try {
                const aovs = await pm.kernel.readAovs?.();
                const alb = rgb3ToRgba4(aovs?.albedo, nPx);
                const nrm = rgb3ToRgba4(aovs?.normal, nPx);
                if (alb && nrm) {
                  inputs.albedo = { data: alb, width: filmW, height: filmH };
                  inputs.normal = { data: nrm, width: filmW, height: filmH };
                }
              } catch { /* fallback to color-only if weights permit */ }
              const out = await unet.denoise(inputs, { priority: 'throughput' });
              const clean = await readOidnOutput(pm.device, out, filmW, filmH);
              if (!disposed && clean && clean.length === pm.hdrTex.image.data.length) {
                pm.hdrTex.image.data.set(clean);
                pm.hdrTex.needsUpdate = true;
                oidnMs = nowFn() - d0;
                denoised = true;
                state = 'settled';
                opts.onComplete?.(getState());
                return;
              }
            } catch {
              /* fall through to raw converged pixels */
            } finally {
              pm.denoising = false;
            }
          }
          if (!disposed) {
            pm.hdrTex.image.data.set(pixels);
            pm.hdrTex.needsUpdate = true;
            if (reachedTarget) {
              state = 'settled';
              opts.onComplete?.(getState());
            }
          }
        },
        () => {
          pm.reading = false;
        },
      );
    }
    presentPipeline.render();
    return true;
  }

  function disposeResources() {
    abortInFlight();
    threePt?.dispose?.();
    threePt = null;
    pmndrsPt?.dispose?.();
    pmndrsPt = null;
    beautyRT?.dispose?.();
    beautyRT = null;
    presentPipeline?.dispose?.();
    presentPipeline = null;
    exposureUniform = null;
    ready = false;
    initPromise = null;
  }

  function getState() {
    return {
      enabled,
      mode,
      backend: activeBackend,
      state,
      samples,
      targetSamples,
      denoised,
      oidnMs,
      frameTimeMs: frameTimeMs != null ? +frameTimeMs.toFixed(2) : null,
      fellBack,
      reason,
      repacks,
      restir: mode === 'live' && activeBackend === 'pmndrs',
    };
  }

  return {
    get enabled() {
      return enabled;
    },
    get mode() {
      return mode;
    },
    get state() {
      return state;
    },
    get backend() {
      return activeBackend;
    },
    notifyInput(t = nowFn()) {
      lastInputAt = t;
      if (mode !== 'live') yieldToRaster();
    },
    updateCamera() {
      hasCameraSnapshot = false;
      if (mode !== 'live') yieldToRaster();
    },
    refitDynamic() {
      if (!ready || disposed) return false;
      if (pmndrsPt?.sync && pmndrsPt?.trees) {
        pmndrsPt.sync.update();
        const enc = pmndrsPt.device.createCommandEncoder();
        pmndrsPt.trees.update(enc);
        pmndrsPt.device.queue.submit([enc.finish()]);
        return true;
      }
      if (threePt?.pathTracer) {
        threePt.pathTracer.updateLights?.();
        threePt.pathTracer.updateMaterials?.();
        return true;
      }
      return false;
    },
    async refreshScene() {
      if (!ready || disposed) return;
      samples = 0;
      denoised = false;
      resetGuard();
      if (threePt) await threePt.setScene();
      if (pmndrsPt) {
        if (pmndrsPt.sync && pmndrsPt.trees) {
          pmndrsPt.sync.sync();
          const enc = pmndrsPt.device.createCommandEncoder();
          pmndrsPt.trees.update(enc);
          pmndrsPt.kernel.reset?.(enc);
          pmndrsPt.device.queue.submit([enc.finish()]);
        } else {
          pmndrsPt.resetGpu?.();
        }
      }
      state = 'accumulating';
    },
    setMode(nextMode, nextOpts = {}) {
      const parsed = readPathTracerMode({ search: `?pt=${encodeURIComponent(nextMode)}`, hash: '', stored: '' });
      mode = parsed.mode;
      enabled = parsed.enabled;
      targetSamples = nextOpts.maxSamples ?? (parsed.targetSamples || targetSamples || 16);
      restDelayMs = nextOpts.restDelayMs ?? parsed.restDelayMs;
      if (threePt?.pathTracer) threePt.pathTracer.maxSamples = targetSamples;
      if (!enabled) {
        yieldToRaster();
        state = 'disabled';
      } else {
        resetGuard();
        state = 'raster';
      }
    },
    setExposure(ev) {
      exposure = Number(ev) || 0;
      if (exposureUniform) exposureUniform.value = exposure;
    },
    renderFrame(width, height, { now = nowFn(), moving = false } = {}) {
      if (disposed || !enabled || state === 'unavailable' || fellBack) return false;
      if (camera?.isOrthographicCamera) {
        state = 'unavailable';
        reason = 'Orthographic camera uses Tier-1 raster';
        return false;
      }
      if (!isWebGPU()) {
        state = 'unavailable';
        reason = 'WebGPU backend is not available';
        return false;
      }

      if (!hasCameraSnapshot) {
        captureMatrices(camera, prevWorld, prevProj);
        hasCameraSnapshot = true;
      }
      const camMoved = matricesDiffer(camera, prevWorld, prevProj);
      const inputActive = moving || now - lastInputAt < restDelayMs;

      if (mode !== 'live' && (camMoved || inputActive)) {
        yieldToRaster();
        return false;
      }

      if (restSince === null) restSince = now;
      if (mode !== 'live' && now - restSince < restDelayMs) {
        state = 'raster';
        return false;
      }

      const w = width || renderer.domElement?.width || 1280;
      const h = height || renderer.domElement?.height || 720;
      if (!ready) {
        ensureInitialized(w, h);
        return false; // keep drawing smooth Tier-1 raster while lazy chunks + BVH warm up
      }

      resizeFilm(w, h);
      if (state === 'raster') {
        state = 'accumulating';
        samples = 0;
        denoised = false;
        threePt?.pathTracer?.updateCamera?.();
        pmndrsPt?.resetGpu?.();
      }
      return activeBackend === 'pmndrs' ? stepPmndrsBackend() : stepThreeBackend();
    },
    getState,
    dispose() {
      if (disposed) return;
      disposed = true;
      disposeResources();
      state = 'disabled';
    },
  };
}
