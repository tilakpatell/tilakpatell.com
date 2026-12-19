// Clean-room WebGPU-to-Blender-Cycles parity toolkit (+0 raw GLSL).
// Tier A (realtime WebGPU raster + TSL, zero new required deps):
//   AGX_LOG2, loadAgxLut, agxLutNode, smoothCreaseNormals, applyAnisotropy,
//   HERO_MATERIAL_PARITY, applyHeroMaterialParity.
// Tier B (lazy opt-in dynamic import, zero bundle bloat):
//   createOptionalPathTracer (three-gpu-pathtracer/webgpu + optional oidn-webgpu).

import * as THREE from 'three';

/** Blender 5.2 OCIO AgX log2 allocation bounds (`[minEV, maxEV]`). */
export const AGX_LOG2 = Object.freeze([-12.47393, 12.5260688117]);

/** Default public URL for the baked Blender 5.2 AgX - Punchy 33^3 LUT. */
export const DEFAULT_AGX_LUT_URL = '/luts/agx_punchy_33.cube';

/** Default public URL for the Intel OIDN WebGPU HDR albedo+normal small weights (641 KB, Apache-2.0). */
export const DEFAULT_OIDN_WEIGHTS_URL = '/oidn/rt_hdr_alb_nrm_small.tza';

const ANISO_TEXTURE_SLOTS = Object.freeze([
  'map', 'normalMap', 'roughnessMap', 'metalnessMap',
  'aoMap', 'emissiveMap', 'clearcoatNormalMap', 'sheenColorMap',
]);

/** Clean-room hero material parity presets matched to Blender Cycles references. */
export const HERO_MATERIAL_PARITY = Object.freeze({
  vader: Object.freeze({
    armor: Object.freeze({ clearcoat: 0.95, clearcoatRoughness: 0.06, transmission: 0 }),
    cape: Object.freeze({ color: 0x0b0b0e, roughness: 0.9, metalness: 0, clearcoat: 0, sheen: 0.45, sheenRoughness: 0.52, transmission: 0 }),
    plasmaAura: Object.freeze({ transmission: 0, thickness: 0 }),
  }),
  nabooChrome: Object.freeze({
    chrome: Object.freeze({ color: 0xebf0f5, metalness: 1.0, roughness: 0.035, iridescence: 0.18, iridescenceIOR: 1.45, transmission: 0 }),
  }),
});

/**
 * Load a `.cube` 3D LUT with real IEEE-754 half-float packing.
 * Works around `LUTCubeLoader`'s `HalfFloatType` bug (which labels a
 * `Float32Array` as half-float) by loading `FloatType` and repacking into `Uint16Array`.
 */
export async function loadAgxLut(url = DEFAULT_AGX_LUT_URL, { Loader = null } = {}) {
  const CubeLoader = Loader ?? (await import('three/addons/loaders/LUTCubeLoader.js')).LUTCubeLoader;
  const lut = await new CubeLoader().setType(THREE.FloatType).loadAsync(url);
  const tex = lut.texture3D;
  const src = tex.image?.data;
  if (!src || typeof src.length !== 'number') throw new Error(`Invalid LUT data loaded from ${url}`);
  const half = new Uint16Array(src.length);
  for (let i = 0; i < src.length; i++) half[i] = THREE.DataUtils.toHalfFloat(src[i]);
  tex.image.data = half;
  tex.type = THREE.HalfFloatType;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return { texture: tex, size: lut.size, url };
}

/**
 * Single-pass TSL AgX look-LUT node: linear Rec.709 HDR -> exposure (EV stops)
 * -> AgX log2 shaper -> 3D LUT -> display-encoded sRGB.
 * Pair with `RenderPipeline.outputColorTransform = false` (automatic for `kind: 'agxLut'`).
 */
export function agxLutNode(tsl, lut3D, hdrNode, look, exposure = 0) {
  const { clamp, exp, float, log2, max, texture3D, vec3, vec4 } = tsl;
  const [lo, hi] = AGX_LOG2;
  const lutTex = look?.texture ?? look;
  const size = look?.size ?? lutTex?.image?.width ?? 33;
  const lut = texture3D(lutTex);
  const expNode = exposure?.isNode ? exposure : float(exposure);
  const exposed = vec4(hdrNode).rgb.mul(exp(expNode.mul(Math.LN2)));
  const shaped = clamp(log2(max(exposed, vec3(2 ** lo))).sub(lo).div(hi - lo), 0, 1);
  const graded = lut3D(vec4(shaped, 1), lut, size, float(1));
  return Object.assign(vec4(graded.rgb, 1), { lutTexture: lut, exposureNode: expNode });
}

/**
 * Area + corner-angle weighted curvature normals welded across UV seams within
 * `creaseDeg` degrees. Recomputes vertex tangents when indexed UVs exist.
 */
export function smoothCreaseNormals(geometry, creaseDeg = 48) {
  const pos = geometry?.attributes?.position;
  if (!pos || pos.count === 0) return geometry;
  const idx = geometry.index;
  const n = pos.count;
  const tris = Math.floor((idx ? idx.count : n) / 3);
  if (tris === 0) return geometry;

  const vi = (i) => (idx ? idx.getX(i) : i);
  geometry.computeBoundingBox();
  const q = geometry.boundingBox.getSize(new THREE.Vector3()).length() * 2e-5 || 1e-6;
  const P = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    P[i * 3] = pos.getX(i);
    P[i * 3 + 1] = pos.getY(i);
    P[i * 3 + 2] = pos.getZ(i);
  }

  const fn = new Float32Array(tris * 3);
  const fu = new Float32Array(tris * 3);
  const ang = new Float32Array(tris * 3);
  const corners = Array.from({ length: n }, () => []);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const faceN = new THREE.Vector3();
  const d1 = new THREE.Vector3();
  const d2 = new THREE.Vector3();

  for (let f = 0; f < tris; f++) {
    const v0 = vi(f * 3);
    const v1 = vi(f * 3 + 1);
    const v2 = vi(f * 3 + 2);
    a.fromArray(P, v0 * 3);
    b.fromArray(P, v1 * 3);
    c.fromArray(P, v2 * 3);
    e1.subVectors(b, a);
    e2.subVectors(c, a);
    faceN.crossVectors(e1, e2); // |faceN| = 2 * area
    faceN.toArray(fn, f * 3);
    const len = faceN.length();
    if (len > 0) faceN.divideScalar(len);
    faceN.toArray(fu, f * 3);

    const pts = [a, b, c];
    const verts = [v0, v1, v2];
    for (let k = 0; k < 3; k++) {
      d1.subVectors(pts[(k + 1) % 3], pts[k]);
      d2.subVectors(pts[(k + 2) % 3], pts[k]);
      const denom = d1.length() * d2.length();
      if (denom > 0) ang[f * 3 + k] = Math.acos(THREE.MathUtils.clamp(d1.dot(d2) / denom, -1, 1));
      corners[verts[k]].push(f * 3 + k);
    }
  }

  const groups = new Map();
  for (let i = 0; i < n; i++) {
    const key = `${Math.round(P[i * 3] / q)},${Math.round(P[i * 3 + 1] / q)},${Math.round(P[i * 3 + 2] / q)}`;
    const bucket = groups.get(key);
    if (bucket) bucket.push(i);
    else groups.set(key, [i]);
  }

  const cosT = Math.cos(THREE.MathUtils.degToRad(creaseDeg));
  const out = new Float32Array(n * 3);
  const ref = new THREE.Vector3();
  const acc = new THREE.Vector3();

  for (const members of groups.values()) {
    const allCorners = members.flatMap((m) => corners[m]);
    for (const m of members) {
      ref.set(0, 0, 0);
      for (const cr of corners[m]) {
        const f3 = (cr / 3 | 0) * 3;
        ref.x += fu[f3];
        ref.y += fu[f3 + 1];
        ref.z += fu[f3 + 2];
      }
      if (ref.lengthSq() > 0) ref.normalize();

      acc.set(0, 0, 0);
      for (const cr of allCorners) {
        const f3 = (cr / 3 | 0) * 3;
        if (fu[f3] * ref.x + fu[f3 + 1] * ref.y + fu[f3 + 2] * ref.z < cosT) continue;
        const w = ang[cr];
        acc.x += fn[f3] * w;
        acc.y += fn[f3 + 1] * w;
        acc.z += fn[f3 + 2] * w;
      }
      (acc.lengthSq() > 0 ? acc.normalize() : ref).toArray(out, m * 3);
    }
  }

  geometry.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  geometry.deleteAttribute('tangent');
  if (idx && geometry.attributes.uv && typeof geometry.computeTangents === 'function') geometry.computeTangents();
  return geometry;
}

/** Raise anisotropic filtering on unique mipmapped PBR textures beneath `root`. */
export function applyAnisotropy(root, maxAnisotropy = 16) {
  if (!root || typeof root.traverse !== 'function') return 0;
  const target = Math.min(16, Math.max(1, Number(maxAnisotropy) || 1));
  const seen = new Set();
  let updated = 0;

  root.traverse((obj) => {
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const mat of mats) {
      if (!mat) continue;
      for (const slot of ANISO_TEXTURE_SLOTS) {
        const tex = mat[slot];
        if (!tex?.isTexture || seen.has(tex)) continue;
        seen.add(tex);
        const hasMips = tex.generateMipmaps !== false || (Array.isArray(tex.mipmaps) && tex.mipmaps.length > 0);
        if (!hasMips || tex.anisotropy === target) continue;
        tex.anisotropy = target;
        tex.needsUpdate = true;
        updated += 1;
      }
    }
  });
  return updated;
}

const isPlasmaAuraName = (s) => /plasma\s*aura/i.test(s);
const isCapeClothName = (s) => /cape|cloak|cloth|robe|fabric|wool/i.test(s);
const isNonChromeName = (s) => /glass|canopy|cockpit|tire|rubber|leather|pilot|engine.*glow|yellow|paint|plasma/i.test(s);
const isSkippedVaderArmorName = (s) => /blade|core|emit|skin|eye/i.test(s);

function applyProps(mat, props) {
  const physical = Boolean(mat.isMeshPhysicalMaterial || 'clearcoat' in mat || 'iridescence' in mat || 'sheen' in mat);
  if (props.color !== undefined && mat.color?.setHex) mat.color.setHex(props.color);
  for (const k of ['roughness', 'metalness', 'transmission', 'thickness']) {
    if (props[k] !== undefined && k in mat) mat[k] = props[k];
  }
  if (!physical) return;
  for (const k of ['clearcoat', 'clearcoatRoughness', 'sheen', 'sheenRoughness', 'iridescence', 'iridescenceIOR']) {
    if (props[k] !== undefined) mat[k] = props[k];
  }
}

/**
 * Apply a hero material parity preset (`'vader'`, `'nabooChrome'`, or custom object).
 * Optional `options`: `{ smoothNormals?: boolean, creaseDeg?: number, anisotropy?: number }`.
 */
export function applyHeroMaterialParity(root, preset, options = {}) {
  const presetName = typeof preset === 'string' ? preset : preset?.name ?? 'custom';
  const cfg = typeof preset === 'string' ? HERO_MATERIAL_PARITY[preset] : preset;
  if (!root || typeof root.traverse !== 'function' || !cfg) return { preset: presetName, updated: 0, strippedTransmission: 0 };

  const seen = new Set();
  const seenGeo = new Set();
  const smoothNormals = Boolean(options?.smoothNormals);
  const creaseDeg = Number.isFinite(options?.creaseDeg) ? options.creaseDeg : 48;
  let updated = 0;
  let strippedTransmission = 0;

  root.traverse((obj) => {
    if (smoothNormals && obj.isMesh && obj.geometry && !seenGeo.has(obj.geometry)) {
      seenGeo.add(obj.geometry);
      smoothCreaseNormals(obj.geometry, creaseDeg);
    }
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const mat of mats) {
      if (!mat || seen.has(mat)) continue;
      seen.add(mat);
      const label = `${mat.name ?? ''} ${obj.name ?? ''}`;
      const hadTransmission = Number(mat.transmission) > 0;

      if (isPlasmaAuraName(label)) {
        if ('transmission' in mat) mat.transmission = 0;
        if ('thickness' in mat) mat.thickness = 0;
        if (hadTransmission) strippedTransmission += 1;
        mat.needsUpdate = true;
        updated += 1;
        continue;
      }

      if (presetName === 'vader' || (cfg.armor && cfg.cape)) {
        if (isCapeClothName(label)) applyProps(mat, cfg.cape);
        else if (!isSkippedVaderArmorName(label)) applyProps(mat, cfg.armor);
        else continue;
      } else if (presetName === 'nabooChrome' || cfg.chrome) {
        if (isNonChromeName(label)) continue;
        applyProps(mat, cfg.chrome);
      } else continue;

      if (hadTransmission && Number(mat.transmission) === 0) strippedTransmission += 1;
      mat.needsUpdate = true;
      updated += 1;
    }
  });
  if (options?.anisotropy) applyAnisotropy(root, options.anisotropy);
  return { preset: presetName, updated, strippedTransmission };
}

/**
 * Lazily initialize Three.js WebGPU RectAreaLight LTC lookup textures once.
 * Clean-room Heitz et al. 2016 LTC area-light integration.
 */
let ltcInitialized = false;
export async function ensureRectAreaLightLTC(webgpuMod = null, libMod = null) {
  if (ltcInitialized) return true;
  try {
    const [wg, lib] = await Promise.all([
      webgpuMod ? Promise.resolve(webgpuMod) : import('three/webgpu'),
      libMod ? Promise.resolve(libMod) : import('three/addons/lights/RectAreaLightTexturesLib.js'),
    ]);
    if (typeof wg?.RectAreaLightNode?.setLTC === 'function' && typeof lib?.RectAreaLightTexturesLib?.init === 'function') {
      wg.RectAreaLightNode.setLTC(lib.RectAreaLightTexturesLib.init());
      ltcInitialized = true;
      return true;
    }
  } catch {
    /* non-WebGPU or test environment without LTC tables */
  }
  return false;
}

/**
 * Create four thin radial `RectAreaLight` strips surrounding an ignited lightsaber blade.
 * Evaluates via LTC in Tier-1 WebGPU raster and MIS area-light sampling in Tier-2/3 path tracing.
 * Blender power `P` (W) over a `w x h` emitter maps to linear radiance `P / (pi * w * h)`.
 */
export function createSaberAreaLights(parent, { mid, axis, length = 0.92, color = [1, 0.04, 0.025], power = 14, offset = 0.032, width = 0.035 } = {}) {
  const ax = (axis?.isVector3 ? axis.clone() : new THREE.Vector3(...(axis ?? [0, 1, 0]))).normalize();
  const center = mid?.isVector3 ? mid.clone() : new THREE.Vector3(...(mid ?? [0, 1, 0]));
  const ref = Math.abs(ax.x) < 0.85 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const u = ax.clone().cross(ref).normalize();
  const v = ax.clone().cross(u).normalize();
  const h = Math.max(0.05, length * 0.92);
  const radiance = power / (Math.PI * width * h);
  const col = color?.isColor ? color : Array.isArray(color) ? new THREE.Color(...color) : new THREE.Color(color);
  const lights = [];

  for (const dir of [u, u.clone().negate(), v, v.clone().negate()]) {
    const light = new THREE.RectAreaLight(col, radiance, width, h);
    const z = dir.clone().negate();
    const x = ax.clone().cross(z).normalize();
    light.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, ax, z));
    light.position.copy(center).addScaledVector(dir, offset);
    light.visibleToCameraRays = false;
    parent?.add?.(light);
    lights.push(light);
  }
  return lights;
}

const STANDARD_PT_ATTRIBUTES = new Set(['position', 'normal', 'uv', 'uv1', 'uv2', 'uv3', 'color', 'tangent']);

function nodeUsesVertexStage(root) {
  if (!root || typeof root !== 'object') return false;
  const seen = new WeakSet();
  const stack = [{ node: root, depth: 0 }];
  while (stack.length) {
    const { node, depth } = stack.pop();
    if (!node || typeof node !== 'object' || depth > 24 || seen.has(node)) continue;
    seen.add(node);
    if (node.isVaryingNode || node.isBufferAttributeNode) return true;
    const t = node.type ?? node.constructor?.name ?? '';
    if (t === 'VaryingNode' || t === 'BufferAttributeNode' || t === 'InstancedBufferAttribute') return true;
    if (node.isAttributeNode && typeof node._attributeName === 'string' && !STANDARD_PT_ATTRIBUTES.has(node._attributeName)) {
      return true;
    }
    for (const val of Object.values(node)) {
      if (!val || typeof val !== 'object') continue;
      if (Array.isArray(val)) {
        for (const item of val) if (item && typeof item === 'object') stack.push({ node: item, depth: depth + 1 });
      } else if (val.isNode || val.type) {
        stack.push({ node: val, depth: depth + 1 });
      }
    }
  }
  return false;
}

function isMaterialIncompatibleWithComputePT(mat) {
  if (!mat || typeof mat !== 'object') return false;
  if (mat.isPointsNodeMaterial || mat.isSpriteNodeMaterial || mat.isPointsMaterial || mat.isSpriteMaterial) return true;
  // Raster-only additive-blending unlit cards (nebulae, lens flares, glow sprites) become opaque black ray blockers in path tracing
  if (mat.blending === THREE.AdditiveBlending && (mat.isMeshBasicMaterial || mat.isMeshBasicNodeMaterial)) return true;
  for (const key of ['colorNode', 'emissiveNode', 'opacityNode', 'positionNode', 'sizeNode', 'roughnessNode', 'metalnessNode']) {
    if (mat[key] && nodeUsesVertexStage(mat[key])) return true;
  }
  return false;
}

/**
 * Temporarily detaches Points/Line/Sprite objects and materials whose TSL graphs depend on
 * vertex-stage nodes (`varying`, `instancedBufferAttribute`, custom vertex `attribute`) while
 * building a WebGPU compute path-tracing BVH/shader (`WebGPUPathTracer.setScene` traverses
 * invisible objects too), restoring exact parent & child order in `finally` so Tier-1
 * real-time WebGPU raster remains completely untouched.
 */
export async function withPathTracerSafeScene(scene, fn) {
  const detached = [];
  const toDetach = [];
  scene?.traverse?.((obj) => {
    if (!obj || obj === scene || !obj.parent) return;
    const mats = obj.material ? (Array.isArray(obj.material) ? obj.material : [obj.material]) : [];
    const nonMesh = Boolean(obj.isPoints || obj.isLine || obj.isSprite);
    const badMat = mats.some(isMaterialIncompatibleWithComputePT);
    if (nonMesh || badMat) toDetach.push(obj);
  });
  for (const obj of toDetach) {
    const parent = obj.parent;
    if (!parent) continue;
    const index = parent.children.indexOf(obj);
    if (index < 0) continue;
    parent.children.splice(index, 1);
    obj.parent = null;
    detached.push({ obj, parent, index });
  }
  let remainingMeshes = 0;
  let hasLighting = Boolean(scene?.environment);
  scene?.traverse?.((obj) => {
    if (obj?.isLight && (obj.intensity ?? 1) > 0) hasLighting = true;
    if (obj?.isMesh) {
      remainingMeshes += 1;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m?.emissive && (m.emissive.r > 0 || m.emissive.g > 0 || m.emissive.b > 0) && (m.emissiveIntensity ?? 1) > 0) {
          hasLighting = true;
        }
      }
    }
  });
  try {
    return await fn({ detachedCount: detached.length, remainingMeshes, hasLighting });
  } finally {
    for (let i = detached.length - 1; i >= 0; i--) {
      const { obj, parent, index } = detached[i];
      obj.parent = parent;
      parent.children.splice(Math.min(index, parent.children.length), 0, obj);
    }
  }
}

/**
 * Create an `oidn-webgpu@0.7.1` denoiser compatible with `three-gpu-pathtracer@0.0.31`'s
 * `OIDNDenoiser` base class, using the modern `loadDenoiser(url, { device, hdr: true })` and
 * promise-based `denoise({ color, albedo, normal }, { signal, priority, scheduling, progress })`
 * API (zero 0.6 deprecation warnings).
 */
export function createOidn07Denoiser({ OIDNDenoiser, loadDenoiser, weightsUrl = DEFAULT_OIDN_WEIGHTS_URL, priority = 'responsive', scheduling = 'animation-frame' }) {
  if (typeof OIDNDenoiser !== 'function' || typeof loadDenoiser !== 'function') {
    throw new Error('createOidn07Denoiser requires OIDNDenoiser and loadDenoiser functions');
  }
  class OIDN07Denoiser extends OIDNDenoiser {
    constructor() {
      super({
        initUNetFromURL: () => {
          throw new Error('oidn-webgpu 0.6 API disabled in OIDN07Denoiser');
        },
        auxWeightsUrl: weightsUrl,
      });
      this.lastRun = null;
    }

    _initUNet() {
      return (this._unets.aux ??= loadDenoiser(weightsUrl, { device: this.renderer.backend.device, hdr: true }));
    }

    async denoise(color, albedo = null, normal = null) {
      if (this._complete || this._running) return;
      this._running = true;
      const id = ++this._requestId;
      const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const unet = await this._initUNet();
      if (id !== this._requestId || !this._running) return;
      const { renderer } = this;
      const be = renderer.backend;
      const { width, height } = color;
      for (const tex of [color, albedo, normal]) if (tex) renderer.initTexture(tex);
      const wrap = (tex) => ({ data: be.get(tex).texture, width, height });
      const ctl = new AbortController();
      this._abort = () => ctl.abort();
      try {
        const res = await unet.denoise(
          { color: wrap(color), ...(albedo && normal ? { albedo: wrap(albedo), normal: wrap(normal) } : {}) },
          {
            signal: ctl.signal,
            priority,
            scheduling,
            progress: ({ output, index, count }) => {
              this._copyOutputToTexture?.(output, width, height);
              this.dispatchEvent?.({ type: 'progress', progress: (index + 1) / Math.max(1, count) });
            },
          },
        );
        this._copyOutputToTexture?.(res.output, width, height);
        const info = unet.getRuntimeInfo?.() ?? {};
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        this.lastRun = {
          wallMs: +(now - t0).toFixed(1),
          route: res.stats?.route ?? null,
          parts: res.stats?.parts ?? null,
          durationMs: res.stats?.durationMs != null ? +res.stats.durationMs.toFixed(1) : null,
          precision: info.precision ?? null,
          engine: info.gpuEngine ?? null,
        };
        this._running = false;
        this._complete = true;
        this._abort = null;
        this._disposeAuxImages?.();
      } catch (err) {
        this._running = false;
        if (err?.name !== 'AbortError') throw err;
      }
    }
  }
  return new OIDN07Denoiser();
}

// Work around three-gpu-pathtracer@0.0.31 repacking its atlas every frame when
// cloned node-graph textures bump Source.version: key entries by source uuid + colorSpace.
export function patchAtlasChurn(pt) {
  const sm = pt?._shadingModel;
  if (!sm || sm.bySource) return;
  const hash = (t) => `${t.source.uuid}:${t.source.version}:${t.colorSpace}`;
  const srcKey = (t) => `${t.source.uuid}:${t.colorSpace}`;
  sm.bySource = new Map();
  sm.addTexture = function addTextureBySource(t) {
    if (this.textures.length === 0) this.bySource.clear();
    const h = hash(t);
    const existing = this.bySource.get(srcKey(t));
    if (this.texturesMap.has(h)) return;
    if (existing !== undefined) {
      this.texturesMap.set(h, existing);
      return;
    }
    this.bySource.set(srcKey(t), this.textures.length);
    this.texturesMap.set(h, this.textures.length);
    this.textures.push(t);
  };
}

/**
 * Lazy opt-in Tier-B GPU path tracer hook using Vite-ignored dynamic imports.
 * Returns `{ available: false, reason }` cleanly if WebGPU or optional packages are absent.
 */
export async function createOptionalPathTracer(renderer, scene, camera, opts = {}) {
  if (!renderer?.backend?.isWebGPUBackend) return { available: false, reason: 'WebGPU backend is not available' };

  const loadModule = opts.importer ?? ((specifier) => import(/* @vite-ignore */ specifier));
  const ptSpecifier = opts.pathtracerModule ?? 'three-gpu-pathtracer/webgpu';
  let ptMod;
  try {
    ptMod = await loadModule(ptSpecifier);
  } catch (err) {
    return { available: false, reason: `Optional package ${ptSpecifier} unavailable: ${err?.message ?? err}` };
  }

  const WebGPUPathTracer = ptMod?.WebGPUPathTracer;
  if (typeof WebGPUPathTracer !== 'function') return { available: false, reason: `${ptSpecifier} did not export WebGPUPathTracer` };

  const pt = new WebGPUPathTracer(renderer);
  Object.assign(pt, {
    renderToCanvas: opts.renderToCanvas ?? false,
    renderDelay: opts.renderDelay ?? 0,
    fadeDuration: opts.fadeDuration ?? 0,
    minSamples: opts.minSamples ?? 1,
    maxSamples: opts.maxSamples ?? 16,
    maxBounces: opts.maxBounces ?? 8,
    clampIndirect: opts.clampIndirect ?? 12,
  });

  let denoiser = null;
  if (opts.denoise !== false && (opts.oidnWeightsUrl || opts.enableOidn)) {
    try {
      const oidnMod = await loadModule(opts.oidnModule ?? 'oidn-webgpu');
      if (typeof opts.makeDenoiser === 'function') {
        denoiser = await opts.makeDenoiser(oidnMod, renderer);
      } else if (typeof ptMod?.OIDNDenoiser === 'function' && typeof oidnMod?.loadDenoiser === 'function') {
        denoiser = createOidn07Denoiser({
          OIDNDenoiser: ptMod.OIDNDenoiser,
          loadDenoiser: oidnMod.loadDenoiser,
          weightsUrl: opts.oidnWeightsUrl ?? DEFAULT_OIDN_WEIGHTS_URL,
          priority: opts.oidnPriority ?? 'responsive',
          scheduling: opts.oidnScheduling ?? 'animation-frame',
        });
      }
      if (denoiser && typeof pt.setDenoiser === 'function') pt.setDenoiser(denoiser);
    } catch {
      denoiser = null;
    }
  }

  return {
    available: true,
    pathTracer: pt,
    denoiser,
    setScene: async () => {
      if (opts.atlasFix !== false) patchAtlasChurn(pt);
      await withPathTracerSafeScene(scene, async ({ remainingMeshes, hasLighting }) => {
        if (opts.allowEmptyScene !== true && scene?.traverse && (remainingMeshes === 0 || !hasLighting)) {
          throw new Error('Scene has no path-traceable lit meshes (staying on Tier-1 raster)');
        }
        await pt.setScene(scene, camera);
      });
    },
    dispose: () => {
      pt.dispose?.();
      denoiser?.dispose?.();
    },
  };
}
