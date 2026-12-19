import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  AGX_LOG2,
  DEFAULT_AGX_LUT_URL,
  DEFAULT_OIDN_WEIGHTS_URL,
  HERO_MATERIAL_PARITY,
  agxLutNode,
  applyAnisotropy,
  applyHeroMaterialParity,
  createOidn07Denoiser,
  createOptionalPathTracer,
  createSaberAreaLights,
  ensureRectAreaLightLTC,
  loadAgxLut,
  patchAtlasChurn,
  smoothCreaseNormals,
  withPathTracerSafeScene,
} from './webgpuParity';

const makeMockTsl = () => {
  const wrap = (val) => ({
    val,
    isNode: true,
    get rgb() {
      return wrap({ op: 'rgb', val });
    },
    mul: (x) => wrap({ op: 'mul', a: val, b: x }),
    sub: (x) => wrap({ op: 'sub', a: val, b: x }),
    div: (x) => wrap({ op: 'div', a: val, b: x }),
  });
  return {
    clamp: (v, lo, hi) => wrap({ op: 'clamp', v, lo, hi }),
    exp: (v) => wrap({ op: 'exp', v }),
    float: (v) => wrap({ op: 'float', v }),
    log2: (v) => wrap({ op: 'log2', v }),
    max: (a, b) => wrap({ op: 'max', a, b }),
    texture3D: vi.fn((tex) => ({ kind: 'texture3D', value: tex })),
    vec3: (...args) => wrap({ op: 'vec3', args }),
    vec4: (...args) => wrap({ op: 'vec4', args }),
  };
};

describe('AgX LUT helpers', () => {
  it('exports Blender 5.2 AgX log2 allocation bounds and default LUT URL', () => {
    expect(AGX_LOG2).toEqual([-12.47393, 12.5260688117]);
    expect(DEFAULT_AGX_LUT_URL).toBe('/luts/agx_punchy_33.cube');
  });

  it('ships a valid 33^3 Blender 5.2 AgX - Punchy LUT under 1 MB', () => {
    const file = new URL('../../../public/luts/agx_punchy_33.cube', import.meta.url);
    const raw = readFileSync(file, 'utf8');
    expect(raw.length).toBeLessThan(1_048_576);
    expect(raw).toContain('LUT_3D_SIZE 33');
    expect(raw).toContain('AgX - Punchy');
    const rows = raw.split(/\r?\n/).filter((line) => /^[\d.e+-]+\s+[\d.e+-]+\s+[\d.e+-]+\s*$/.test(line));
    expect(rows.length).toBe(33 * 33 * 33);
  });

  it('loadAgxLut packs Float32 LUT samples into real IEEE-754 HalfFloat Uint16Array', async () => {
    const srcFloats = new Float32Array([0, 0.25, 0.5, 1, 0.125, 0.75, 0.99, 1]);
    const tex = new THREE.Data3DTexture(srcFloats, 2, 1, 1);
    tex.colorSpace = THREE.SRGBColorSpace;
    const setType = vi.fn().mockReturnThis();
    const loadAsync = vi.fn(async () => ({ texture3D: tex, size: 2 }));
    class FakeLoader {
      constructor() {
        this.setType = setType;
        this.loadAsync = loadAsync;
      }
    }

    const loaded = await loadAgxLut('/luts/test.cube', { Loader: FakeLoader });
    expect(setType).toHaveBeenCalledWith(THREE.FloatType);
    expect(loadAsync).toHaveBeenCalledWith('/luts/test.cube');
    expect(loaded.size).toBe(2);
    expect(loaded.url).toBe('/luts/test.cube');
    expect(loaded.texture.type).toBe(THREE.HalfFloatType);
    expect(loaded.texture.colorSpace).toBe(THREE.NoColorSpace);
    expect(loaded.texture.image.data).toBeInstanceOf(Uint16Array);
    expect(loaded.texture.image.data.length).toBe(srcFloats.length);
    for (let i = 0; i < srcFloats.length; i++) {
      expect(THREE.DataUtils.fromHalfFloat(loaded.texture.image.data[i])).toBeCloseTo(srcFloats[i], 3);
    }
  });

  it('agxLutNode builds the AgX log2 shaper and exposes swappable lutTexture and exposureNode', () => {
    const tsl = makeMockTsl();
    const lut3D = vi.fn((node, lut, size, intensity) => ({ rgb: { node, lut, size, intensity } }));
    const lutTex = new THREE.Data3DTexture(new Uint16Array(2 * 2 * 2 * 4), 2, 2, 2);
    const out = agxLutNode(tsl, lut3D, { isNode: true }, { texture: lutTex, size: 2 }, 0.5);

    expect(tsl.texture3D).toHaveBeenCalledWith(lutTex);
    expect(lut3D).toHaveBeenCalledTimes(1);
    expect(lut3D.mock.calls[0][2]).toBe(2);
    expect(lut3D.mock.calls[0][3].val).toEqual({ op: 'float', v: 1 });
    expect(out.lutTexture.value).toBe(lutTex);
    expect(out.exposureNode.val).toEqual({ op: 'float', v: 0.5 });

    // Raw Data3DTexture + uniform exposure node
    const expU = { isNode: true, value: 1, mul: vi.fn((k) => ({ isNode: true, val: k })) };
    const out2 = agxLutNode(tsl, lut3D, { isNode: true }, lutTex, expU);
    expect(out2.exposureNode).toBe(expU);
    expect(expU.mul).toHaveBeenCalledWith(Math.LN2);
  });
});

describe('smoothCreaseNormals', () => {
  it('welds normals across split UV seams within creaseDeg and preserves sharp 90-degree edges', () => {
    // Two triangles sharing an edge along X=0 at a gentle 30-degree bend (split vertices)
    const gentle = new THREE.BufferGeometry();
    const z1 = Math.sin(THREE.MathUtils.degToRad(30));
    const y1 = 1 - Math.cos(THREE.MathUtils.degToRad(30));
    gentle.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [
          0, 0, 0, 1, 0, 0, 0, 0, 1, // tri 0: flat in XZ, normal +Y
          0, 0, 0, 0, y1, -z1, 1, 0, 0, // tri 1: tilted 30 deg, shares seam at (0,0,0) and (1,0,0)
        ],
        3,
      ),
    );
    smoothCreaseNormals(gentle, 48);
    const gn = gentle.attributes.normal;
    // Duplicate seam vertices (0 and 3) should share the same smoothed normal
    expect(gn.getX(0)).toBeCloseTo(gn.getX(3), 4);
    expect(gn.getY(0)).toBeCloseTo(gn.getY(3), 4);
    expect(gn.getZ(0)).toBeCloseTo(gn.getZ(3), 4);

    // Sharp 90-degree corner (box) stays faceted under creaseDeg = 48
    const box = new THREE.BoxGeometry(1, 1, 1);
    smoothCreaseNormals(box, 48);
    const bn = box.attributes.normal;
    for (let i = 0; i < bn.count; i++) {
      const components = [Math.abs(bn.getX(i)), Math.abs(bn.getY(i)), Math.abs(bn.getZ(i))].sort((a, b) => b - a);
      expect(components[0]).toBeCloseTo(1, 4);
      expect(components[1]).toBeCloseTo(0, 4);
    }
  });

  it('returns empty geometry safely', () => {
    const empty = new THREE.BufferGeometry();
    expect(smoothCreaseNormals(empty)).toBe(empty);
  });
});

describe('applyAnisotropy', () => {
  it('raises anisotropy on unique mipmapped PBR textures up to 16 and skips non-mipmapped ones', () => {
    const sharedMap = new THREE.Texture();
    const normalMap = new THREE.Texture();
    const noMip = new THREE.Texture();
    noMip.generateMipmaps = false;
    const matA = new THREE.MeshStandardMaterial({ map: sharedMap, normalMap });
    const matB = new THREE.MeshStandardMaterial({ map: sharedMap, roughnessMap: noMip });
    const group = new THREE.Group();
    group.add(new THREE.Mesh(new THREE.BoxGeometry(), matA));
    group.add(new THREE.Mesh(new THREE.BoxGeometry(), matB));

    const updated = applyAnisotropy(group, 32);
    expect(updated).toBe(2);
    expect(sharedMap.anisotropy).toBe(16);
    expect(normalMap.anisotropy).toBe(16);
    expect(noMip.anisotropy).toBe(1);
    // Re-running is a no-op
    expect(applyAnisotropy(group, 16)).toBe(0);
  });
});

describe('applyHeroMaterialParity', () => {
  it('applies Vader lacquered obsidian armor, matte #0b0b0e cape, and strips PlasmaAura transmission', () => {
    const armor = new THREE.MeshPhysicalMaterial({ name: 'HelmetArmor', transmission: 0.2 });
    const cape = new THREE.MeshPhysicalMaterial({ name: 'CapeFabric', clearcoat: 0.8, roughness: 0.3 });
    const aura = new THREE.MeshPhysicalMaterial({ name: 'PlasmaAura', transmission: 0.9, thickness: 0.5 });
    const core = new THREE.MeshStandardMaterial({ name: 'SaberBladeCore', emissive: new THREE.Color(1, 0, 0) });

    const root = new THREE.Group();
    root.add(new THREE.Mesh(new THREE.BoxGeometry(), armor));
    root.add(new THREE.Mesh(new THREE.BoxGeometry(), cape));
    root.add(new THREE.Mesh(new THREE.BoxGeometry(), aura));
    root.add(new THREE.Mesh(new THREE.BoxGeometry(), core));

    const res = applyHeroMaterialParity(root, 'vader');
    expect(res.preset).toBe('vader');
    expect(res.strippedTransmission).toBe(2);
    expect(armor.clearcoat).toBe(HERO_MATERIAL_PARITY.vader.armor.clearcoat);
    expect(armor.clearcoatRoughness).toBe(0.06);
    expect(armor.transmission).toBe(0);
    expect(cape.color.getHex()).toBe(0x0b0b0e);
    expect(cape.roughness).toBe(0.9);
    expect(cape.clearcoat).toBe(0);
    expect(aura.transmission).toBe(0);
    expect(aura.thickness).toBe(0);
    expect(core.roughness).toBe(1);
  });

  it('applies Naboo N-1 chrome parity preset and skips canopy/yellow paint', () => {
    const hull = new THREE.MeshPhysicalMaterial({ name: 'FuselageMetal' });
    const canopy = new THREE.MeshPhysicalMaterial({ name: 'CockpitGlass', roughness: 0.08, transmission: 0.9 });
    const root = new THREE.Group();
    root.add(new THREE.Mesh(new THREE.BoxGeometry(), hull));
    root.add(new THREE.Mesh(new THREE.BoxGeometry(), canopy));

    const res = applyHeroMaterialParity(root, 'nabooChrome');
    expect(res.updated).toBe(1);
    expect(hull.color.getHex()).toBe(0xebf0f5);
    expect(hull.metalness).toBe(1.0);
    expect(hull.roughness).toBe(0.035);
    expect(hull.iridescence).toBe(0.18);
    expect(hull.iridescenceIOR).toBe(1.45);
    expect(canopy.transmission).toBe(0.9);
  });
});

describe('createOptionalPathTracer', () => {
  it('returns unavailable cleanly without WebGPU backend', async () => {
    const res = await createOptionalPathTracer({ backend: { isWebGPUBackend: false } }, {}, {});
    expect(res.available).toBe(false);
    expect(res.reason).toMatch(/WebGPU/i);
  });

  it('returns unavailable cleanly when optional package cannot be imported', async () => {
    const res = await createOptionalPathTracer(
      { backend: { isWebGPUBackend: true } },
      {},
      {},
      { importer: async () => { throw new Error('module not found'); } },
    );
    expect(res.available).toBe(false);
    expect(res.reason).toMatch(/unavailable/i);
  });

  it('instantiates mocked WebGPUPathTracer with atlasFix and optional denoiser fallback', async () => {
    const setScene = vi.fn(async () => {});
    const dispose = vi.fn();
    const sm = { textures: [], texturesMap: new Map(), addTexture() {} };
    class FakePT {
      constructor() {
        this._shadingModel = sm;
        this.setScene = setScene;
        this.dispose = dispose;
      }
    }
    const importer = vi.fn(async (spec) => {
      if (spec === 'three-gpu-pathtracer/webgpu') return { WebGPUPathTracer: FakePT };
      throw new Error('oidn missing');
    });

    const res = await createOptionalPathTracer(
      { backend: { isWebGPUBackend: true } },
      { id: 'scene' },
      { id: 'cam' },
      { importer, enableOidn: true, maxSamples: 32 },
    );

    expect(res.available).toBe(true);
    expect(res.denoiser).toBeNull();
    expect(res.pathTracer.maxSamples).toBe(32);
    await res.setScene();
    expect(setScene).toHaveBeenCalledTimes(1);

    // Verify atlasFix deduplicates version-bumped clones sharing the same source uuid
    sm.addTexture({ source: { uuid: 'u1', version: 1 }, colorSpace: 'srgb' });
    sm.addTexture({ source: { uuid: 'u1', version: 2 }, colorSpace: 'srgb' });
    expect(sm.textures.length).toBe(1);
    expect(sm.texturesMap.get('u1:2:srgb')).toBe(0);

    res.dispose();
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('uses OIDN 0.7 denoiser automatically when OIDNDenoiser and loadDenoiser are available', async () => {
    const setDenoiser = vi.fn();
    class FakeBaseDenoiser {
      constructor(opts) {
        this.opts = opts;
        this._unets = {};
        this._requestId = 0;
        this._complete = false;
        this._running = false;
        this.renderer = { backend: { device: { id: 'gpu' }, get: (t) => ({ texture: t }) }, initTexture: vi.fn() };
        this._copyOutputToTexture = vi.fn();
        this._disposeAuxImages = vi.fn();
        this.dispatchEvent = vi.fn();
      }
    }
    class FakePT {
      constructor() {
        this.setScene = vi.fn(async () => {});
        this.setDenoiser = setDenoiser;
        this.dispose = vi.fn();
      }
    }
    const denoiseFn = vi.fn(async (_in, opts) => {
      opts.progress?.({ output: 'out0', index: 0, count: 1 });
      return { output: 'final', stats: { route: 'single', parts: 1, durationMs: 42 } };
    });
    const loadDenoiser = vi.fn(async () => ({ denoise: denoiseFn, getRuntimeInfo: () => ({ precision: 'fp16', gpuEngine: 'wgsl' }) }));
    const importer = vi.fn(async (spec) => {
      if (spec === 'three-gpu-pathtracer/webgpu') return { WebGPUPathTracer: FakePT, OIDNDenoiser: FakeBaseDenoiser };
      if (spec === 'oidn-webgpu') return { loadDenoiser };
      throw new Error(`unexpected ${spec}`);
    });

    const res = await createOptionalPathTracer({ backend: { isWebGPUBackend: true } }, {}, {}, { importer, enableOidn: true });
    expect(res.available).toBe(true);
    expect(res.denoiser).not.toBeNull();
    expect(setDenoiser).toHaveBeenCalledWith(res.denoiser);
    await res.denoiser.denoise({ width: 4, height: 4 }, { width: 4, height: 4 }, { width: 4, height: 4 });
    expect(loadDenoiser).toHaveBeenCalledWith(DEFAULT_OIDN_WEIGHTS_URL, { device: { id: 'gpu' }, hdr: true });
    expect(res.denoiser.lastRun).toMatchObject({ route: 'single', parts: 1, precision: 'fp16', engine: 'wgsl' });
  });
});

describe('createSaberAreaLights, LTC init, and exported patchAtlasChurn', () => {
  it('builds four radial RectAreaLight strips with Blender radiance P/(pi*w*h) invisible to camera rays', () => {
    const parent = new THREE.Group();
    const lights = createSaberAreaLights(parent, { mid: [0, 1.2, 0], axis: [0, 1, 0], length: 1.0, color: [1, 0.04, 0.025], power: 14 });
    expect(lights).toHaveLength(4);
    expect(parent.children).toHaveLength(4);
    const expectedRadiance = 14 / (Math.PI * 0.035 * 0.92);
    for (const l of lights) {
      expect(l.isRectAreaLight).toBe(true);
      expect(l.visibleToCameraRays).toBe(false);
      expect(l.intensity).toBeCloseTo(expectedRadiance, 4);
      expect(l.position.y).toBeCloseTo(1.2, 5);
    }
  });

  it('initializes RectAreaLightNode LTC textures once via ensureRectAreaLightLTC', async () => {
    const setLTC = vi.fn();
    const init = vi.fn(() => 'ltc-data');
    expect(await ensureRectAreaLightLTC({ RectAreaLightNode: { setLTC } }, { RectAreaLightTexturesLib: { init } })).toBe(true);
    expect(setLTC).toHaveBeenCalledWith('ltc-data');
  });

  it('exports createOidn07Denoiser and patchAtlasChurn cleanly', () => {
    expect(typeof createOidn07Denoiser).toBe('function');
    expect(typeof patchAtlasChurn).toBe('function');
  });

  it('detaches Points/Sprites and vertex-stage varying/instancedBufferAttribute materials during setScene and restores exact order', async () => {
    const scene = new THREE.Scene();
    const normalMesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    const stars = new THREE.Sprite(new THREE.SpriteMaterial());
    const varyingMat = new THREE.MeshBasicMaterial();
    varyingMat.colorNode = { isNode: true, isVaryingNode: true };
    const atmoMesh = new THREE.Mesh(new THREE.SphereGeometry(), varyingMat);
    const hiddenSprite = new THREE.Sprite(new THREE.SpriteMaterial());
    hiddenSprite.visible = false;
    scene.add(normalMesh, stars, atmoMesh, hiddenSprite);

    let seen = null;
    await withPathTracerSafeScene(scene, ({ detachedCount, remainingMeshes, hasLighting }) => {
      seen = {
        detachedCount,
        remainingMeshes,
        hasLighting,
        children: scene.children.slice(),
      };
    });

    expect(seen).toEqual({ detachedCount: 3, remainingMeshes: 1, hasLighting: false, children: [normalMesh] });
    expect(scene.children).toEqual([normalMesh, stars, atmoMesh, hiddenSprite]);
    expect(stars.parent).toBe(scene);
    expect(atmoMesh.parent).toBe(scene);
    expect(hiddenSprite.visible).toBe(false);
  });
});
