import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { PATH_TRACER_MODES, createLivePathTracer, readPathTracerMode } from './livePathTracer';
import { installDirectRenderPathTracer } from './directPathTracer';
import { buildPmndrsSceneInput, rgb3ToRgba4 } from './pmndrsSceneBridge';

function makeMockRenderer(isWebGPU = true) {
  return {
    backend: { isWebGPUBackend: isWebGPU, device: { id: 'mock-gpu' } },
    domElement: { width: 640, height: 360 },
    setRenderTarget: vi.fn(),
  };
}

function makeFakePt(opts = {}) {
  const listeners = new Map();
  let renderSamples = 0;
  let countResp = opts.counts ?? { min: 1, avg: 1, finished: 0, renderTime: 50 };
  const pt = {
    frameTime: opts.frameTime ?? 8,
    complete: false,
    maxSamples: 16,
    renderSample: vi.fn(() => {
      renderSamples += 1;
    }),
    renderTo: vi.fn(),
    updateCamera: vi.fn(),
    getSampleCountsAsync: vi.fn(async () => ({ ...countResp })),
    addEventListener: vi.fn((type, fn) => listeners.set(type, fn)),
    dispose: vi.fn(),
  };
  return {
    pt,
    setCounts(c) {
      countResp = c;
    },
    emitComplete() {
      pt.complete = true;
      listeners.get('complete')?.();
    },
    get renderSamples() {
      return renderSamples;
    },
  };
}

describe('readPathTracerMode', () => {
  it('supports off, settle, live, on, and numeric spp shorthands', () => {
    expect(PATH_TRACER_MODES).toEqual(['off', 'settle', 'live', 'on']);
    expect(readPathTracerMode({ search: '', hash: '', stored: '' })).toMatchObject({ enabled: false, mode: 'off' });
    expect(readPathTracerMode({ search: '?pt=1', hash: '', stored: '' })).toMatchObject({ enabled: true, mode: 'on', targetSamples: 32, restDelayMs: 1200 });
    expect(readPathTracerMode({ search: '', hash: '#/galaxy/naboo/surface?pt=64', stored: '' })).toMatchObject({ enabled: true, mode: 'on', targetSamples: 64 });
    expect(readPathTracerMode({ search: '?pt=settle', hash: '', stored: '' })).toMatchObject({ enabled: true, mode: 'settle', targetSamples: 16, restDelayMs: 650 });
    expect(readPathTracerMode({ search: '?pt=live', hash: '', stored: '' })).toMatchObject({ enabled: true, mode: 'live', backend: 'pmndrs', restir: true });
    expect(readPathTracerMode({ search: '?pt=0', hash: '', stored: '1' })).toMatchObject({ enabled: false, mode: 'off' });
  });
});

describe('createLivePathTracer', () => {
  it('returns false without WebGPU and never throws', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const ctrl = createLivePathTracer(makeMockRenderer(false), scene, camera, { mode: '1' });
    expect(ctrl.renderFrame(640, 360, { now: 1000 })).toBe(false);
    expect(ctrl.getState()).toMatchObject({ state: 'unavailable', enabled: true });
  });

  it('waits restDelayMs, initializes lazily without blocking raster, accumulates, denoises, and yields instantly on camera move', async () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 100);
    camera.position.set(0, 1, 5);
    camera.updateMatrixWorld(true);

    const fake = makeFakePt();
    const setScene = vi.fn(async () => {});
    const presentRender = vi.fn();
    const presentDispose = vi.fn();
    const abort = vi.fn();
    let clock = 0;

    const ctrl = createLivePathTracer(makeMockRenderer(true), scene, camera, {
      mode: 'on',
      backend: 'three',
      maxSamples: 16,
      restDelayMs: 200,
      now: () => clock,
      loadLut: vi.fn(async () => ({ texture: new THREE.Data3DTexture(new Uint16Array(32), 2, 2, 2), size: 2 })),
      makePresentPipeline: vi.fn(async () => ({ pipeline: { render: presentRender, dispose: presentDispose }, exposureUniform: { value: 0 } })),
      createOptionalPathTracer: vi.fn(async () => ({
        available: true,
        pathTracer: fake.pt,
        denoiser: { _abort: abort, lastRun: { wallMs: 55 } },
        setScene,
        dispose: vi.fn(),
      })),
    });

    // t = 0: starts rest timer, yields to raster
    expect(ctrl.renderFrame(640, 360, { now: 0 })).toBe(false);
    expect(ctrl.state).toBe('raster');

    // t = 100: still inside restDelayMs
    expect(ctrl.renderFrame(640, 360, { now: 100 })).toBe(false);
    expect(setScene).not.toHaveBeenCalled();

    // t = 250: triggers lazy async init while returning false so raster never stalls
    expect(ctrl.renderFrame(640, 360, { now: 250 })).toBe(false);
    expect(ctrl.state).toBe('initializing');
    await vi.waitFor(() => expect(setScene).toHaveBeenCalledTimes(1));
    await Promise.resolve();
    await Promise.resolve();

    // t = 270: path tracer is ready -> renders & presents through single-pass AgX LUT!
    expect(ctrl.renderFrame(640, 360, { now: 270 })).toBe(true);
    expect(fake.renderSamples).toBe(1);
    expect(presentRender).toHaveBeenCalledTimes(1);
    expect(ctrl.state).toBe('accumulating');

    // Complete + OIDN finishes -> enters settled state
    fake.emitComplete();
    expect(ctrl.getState()).toMatchObject({ state: 'settled', denoised: true, oidnMs: 55 });

    // Camera moves -> instant zero-stutter yield back to raster on frame 0!
    camera.position.x += 0.25;
    camera.updateMatrixWorld(true);
    expect(ctrl.renderFrame(640, 360, { now: 300 })).toBe(false);
    expect(abort).toHaveBeenCalledTimes(1);
    expect(ctrl.state).toBe('raster');
    expect(fake.pt.updateCamera).toHaveBeenCalled();

    // Exposure update and disposal
    ctrl.setExposure(-0.32);
    ctrl.dispose();
    expect(presentDispose).toHaveBeenCalledTimes(1);
    expect(ctrl.renderFrame(640, 360, { now: 900 })).toBe(false);
  });

  it('trips GPU-share fallback guard when sample rate collapses and returns screen to raster', async () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    camera.updateMatrixWorld(true);
    const fake = makeFakePt({ frameTime: 180, counts: { min: 1, avg: 1, finished: 0, renderTime: 100 } });
    const onFallback = vi.fn();

    const ctrl = createLivePathTracer(makeMockRenderer(true), scene, camera, {
      mode: 'on',
      backend: 'three',
      restDelayMs: 0,
      guard: { minSamplesPerSecond: 10, maxFrameMs: 120, afterMs: 300, maxSlowFrames: 2 },
      onFallback,
      loadLut: vi.fn(async () => ({ texture: new THREE.Data3DTexture(new Uint16Array(32), 2, 2, 2), size: 2 })),
      makePresentPipeline: vi.fn(async () => ({ pipeline: { render: vi.fn(), dispose: vi.fn() } })),
      createOptionalPathTracer: vi.fn(async () => ({
        available: true,
        pathTracer: fake.pt,
        denoiser: null,
        setScene: vi.fn(async () => {}),
        dispose: vi.fn(),
      })),
    });

    ctrl.renderFrame(640, 360, { now: 0 });
    await vi.waitFor(() => expect(ctrl.state).toBe('accumulating'));

    expect(ctrl.renderFrame(640, 360, { now: 16 })).toBe(true);
    await Promise.resolve();
    fake.setCounts({ min: 1, avg: 1.5, finished: 0, renderTime: 600 });
    expect(ctrl.renderFrame(640, 360, { now: 32 })).toBe(true);
    await Promise.resolve();
    await Promise.resolve();

    expect(ctrl.getState().fellBack).toBe(true);
    expect(ctrl.state).toBe('fallback');
    expect(onFallback).toHaveBeenCalledTimes(1);
    expect(ctrl.renderFrame(640, 360, { now: 48 })).toBe(false);
    ctrl.dispose();
  });

  it('builds @pmndrs/raytracer scene input with colorSpace-tagged textures, travel-direction sun, and ReSTIR lobe guards', () => {
    const scene = new THREE.Scene();
    const mapTex = new THREE.DataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1, THREE.RGBAFormat);
    mapTex.flipY = false;
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: mapTex,
      roughness: 0.2,
      clearcoat: 1.0,
      sheen: 0.8,
      iridescence: 0.6,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
    scene.add(mesh);

    const sun = new THREE.DirectionalLight(0xffffff, 3);
    sun.position.set(10, 0, 0);
    sun.target.position.set(0, 0, 0);
    scene.add(sun, sun.target);

    const ptLight = new THREE.PointLight(0xff0000, 5);
    ptLight.position.set(1, 2, 3);
    scene.add(ptLight);

    const fakeBvh = {
      bvhSceneFromObject3D: (_s, opts) => {
        const matId = opts.material(mesh, { threeMaterial: mat });
        return {
          meshes: [{ positions: new Float32Array(9), indices: new Uint32Array([0, 1, 2]) }],
          meshSources: [{ geometry: mesh.geometry }],
          instances: [{ meshIndex: 0, instanceIndex: 0, objectToWorld: new Float32Array(16), material: matId }],
        };
      },
    };

    const preview = buildPmndrsSceneInput(scene, fakeBvh, { restir: false });
    expect(preview.textures).toHaveLength(1);
    expect(preview.textures[0]).toMatchObject({ width: 1, height: 1, colorSpace: 'srgb' });
    expect(preview.materials[0]).toMatchObject({ baseColorTexture: 0, coatWeight: 1, sheenWeight: 0.8, thinFilmWeight: 0.6, alphaMode: 0 });
    expect(preview.sun.direction[0]).toBeCloseTo(-1, 5); // light travel vector: target - pos
    expect(preview.punctualLights).toEqual([{ type: 'point', position: [1, 2, 3], intensity: [5, 0, 0] }]);

    const live = buildPmndrsSceneInput(scene, fakeBvh, { restir: true });
    expect(live.materials[0].sheenWeight).toBe(0);
    expect(live.materials[0].thinFilmWeight).toBe(0);

    // Alpha-cutout fur/foliage (e.g. BF2017 Banthas, wind-cloth), emissiveMap, and SpotLight (cantina interior)
    const furScene = new THREE.Scene();
    const furMap = new THREE.DataTexture(new Uint8Array([200, 150, 100, 255]), 1, 1, THREE.RGBAFormat);
    furMap.flipY = false;
    const furAlpha = new THREE.DataTexture(new Uint8Array([64, 64, 64, 255]), 1, 1, THREE.RGBAFormat);
    furAlpha.flipY = false;
    const lanternEm = new THREE.DataTexture(new Uint8Array([255, 180, 80, 255]), 1, 1, THREE.RGBAFormat);
    lanternEm.flipY = false;
    const furMat = new THREE.MeshStandardMaterial({
      map: furMap,
      alphaMap: furAlpha,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      roughness: 0.85,
      emissive: 0xffaa44,
      emissiveMap: lanternEm,
      emissiveIntensity: 3,
    });
    const furMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), furMat);
    furScene.add(furMesh);
    const spot = new THREE.SpotLight(0xffbb66, 12, 30, Math.PI / 5, 0.4);
    spot.position.set(0, 4, 0);
    spot.target.position.set(0, 0, 0);
    furScene.add(spot, spot.target);
    const furBvh = {
      bvhSceneFromObject3D: (_s, opts) => {
        const matId = opts.material(furMesh, { threeMaterial: furMat });
        return {
          meshes: [{ positions: new Float32Array(9), indices: new Uint32Array([0, 1, 2]) }],
          meshSources: [{ geometry: furMesh.geometry }],
          instances: [{ meshIndex: 0, instanceIndex: 0, objectToWorld: new Float32Array(16), material: matId }],
        };
      },
    };
    const furOut = buildPmndrsSceneInput(furScene, furBvh, { restir: true });
    expect(furOut.materials[0]).toMatchObject({
      alphaMode: 1,
      alphaCutoff: 0.35,
      doubleSided: true,
      thinWalled: true,
      emissionTwoSided: true,
      baseDiffuseRoughness: 0.85,
      baseColorTexture: 0,
      emissionTexture: 1,
    });
    expect(furOut.textures[0].data[3]).toBe(64); // alphaMap packed into baseColor alpha channel!
    expect(furOut.options).toEqual({ texturedEmitters: 'uniform' });
    expect(furOut.punctualLights).toHaveLength(1);
    expect(furOut.punctualLights[0]).toMatchObject({ type: 'spot', position: [0, 4, 0] });

    const rgba = rgb3ToRgba4(new Float32Array([0.1, 0.2, 0.3, 0.4, 0.5, 0.6]), 2);
    expect(Array.from(rgba)).toEqual([
      expect.closeTo(0.1), expect.closeTo(0.2), expect.closeTo(0.3), 1,
      expect.closeTo(0.4), expect.closeTo(0.5), expect.closeTo(0.6), 1,
    ]);
  });

  it('drives Tier-2 ?pt=live with @pmndrs/pathtracer ReSTIR DI, GPU-refit SceneTrees.create, and 1-pass frames', async () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 100);
    camera.position.set(0, 1, 5);
    camera.updateMatrixWorld(true);

    const encode = vi.fn();
    const nextFrame = vi.fn();
    const setCamera = vi.fn();
    const reset = vi.fn();
    const treesUpdate = vi.fn();
    const syncUpdate = vi.fn();
    const submit = vi.fn();
    const fakeEnc = { finish: vi.fn(() => 'cmd') };

    const renderer = {
      backend: {
        isWebGPUBackend: true,
        device: {
          createCommandEncoder: vi.fn(() => fakeEnc),
          queue: { submit },
        },
      },
      domElement: { width: 4, height: 2 },
      setRenderTarget: vi.fn(),
    };

    const presentRender = vi.fn();
    const importer = vi.fn(async (spec) => {
      if (spec === '@pmndrs/pathtracer') {
        return {
          ptSceneOptions: (_gs, o) => o,
          PtMegakernel: {
            create: vi.fn(async () => ({
              setScene: vi.fn(),
              setFilm: vi.fn(),
              setCamera,
              nextFrame,
              setLimits: vi.fn(),
              encode,
              reset,
              readImage: vi.fn(async () => ({ width: 4, height: 2, data: new Float32Array(4 * 2 * 4).fill(0.5), samples: 1 })),
              destroy: vi.fn(),
            })),
          },
        };
      }
      if (spec === '@pmndrs/raytracer') {
        return {
          detectCaps: vi.fn(async () => ({})),
          buildGpuScene: vi.fn(async () => ({ trace: {}, buffers: {}, destroy: vi.fn() })),
        };
      }
      if (spec === '@pmndrs/bvh') {
        return {
          SceneTrees: {
            create: vi.fn(async () => ({ update: treesUpdate, destroy: vi.fn() })),
          },
        };
      }
      if (spec === '@pmndrs/bvh/three') {
        return {
          bvhSceneFromObject3D: vi.fn(() => ({ meshes: [], meshSources: [], instances: [] })),
          SceneTreesObject3DSync: vi.fn(function Sync() {
            this.sync = vi.fn();
            this.update = syncUpdate;
            this.dispose = vi.fn();
          }),
        };
      }
      throw new Error(`unexpected import ${spec}`);
    });

    const ctrl = createLivePathTracer(renderer, scene, camera, {
      mode: 'live',
      importer,
      loadLut: vi.fn(async () => ({ texture: new THREE.Data3DTexture(new Uint16Array(32), 2, 2, 2), size: 2 })),
      makePresentPipeline: vi.fn(async () => ({ pipeline: { render: presentRender, dispose: vi.fn() } })),
    });

    expect(ctrl.renderFrame(4, 2, { now: 0 })).toBe(false);
    await vi.waitFor(() => expect(ctrl.state).toBe('accumulating'));

    expect(ctrl.renderFrame(4, 2, { now: 16 })).toBe(true);
    expect(encode).toHaveBeenCalledWith(fakeEnc, 1);
    expect(syncUpdate).toHaveBeenCalledTimes(1);
    expect(treesUpdate).toHaveBeenCalledWith(fakeEnc);
    expect(presentRender).toHaveBeenCalledTimes(1);
    expect(ctrl.getState()).toMatchObject({ mode: 'live', backend: 'pmndrs', restir: true, samples: 1 });

    // Second live frame uses nextFrame() for motion reprojection
    expect(ctrl.renderFrame(4, 2, { now: 32 })).toBe(true);
    expect(nextFrame).toHaveBeenCalledTimes(1);
    ctrl.dispose();
  });

  it('keeps OrthographicCamera on Tier-1 raster and safely wraps PerspectiveCamera direct render calls', () => {
    const scene = new THREE.Scene();
    const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
    const ctrl = createLivePathTracer(makeMockRenderer(true), scene, ortho, { mode: 'on' });
    expect(ctrl.renderFrame(640, 360, { now: 0 })).toBe(false);
    expect(ctrl.state).toBe('unavailable');

    const origRender = vi.fn();
    const r = { backend: { isWebGPUBackend: true }, domElement: { width: 320, height: 180 }, getRenderTarget: () => null, render: origRender };
    const unhook = installDirectRenderPathTracer(r, { mode: 'on', restDelayMs: 5000 });
    r.render(scene, ortho);
    expect(origRender).toHaveBeenCalledTimes(1);
    const persp = new THREE.PerspectiveCamera();
    r.render(scene, persp);
    expect(origRender).toHaveBeenCalledTimes(2); // still within restDelayMs -> raster passes through
    unhook();
    expect(r.render).toBe(origRender);
  });
});
