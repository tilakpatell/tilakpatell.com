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

/** Apply a hero material parity preset (`'vader'`, `'nabooChrome'`, or custom object). */
export function applyHeroMaterialParity(root, preset) {
  const presetName = typeof preset === 'string' ? preset : preset?.name ?? 'custom';
  const cfg = typeof preset === 'string' ? HERO_MATERIAL_PARITY[preset] : preset;
  if (!root || typeof root.traverse !== 'function' || !cfg) return { preset: presetName, updated: 0, strippedTransmission: 0 };

  const seen = new Set();
  let updated = 0;
  let strippedTransmission = 0;

  root.traverse((obj) => {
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
  return { preset: presetName, updated, strippedTransmission };
}

// Work around three-gpu-pathtracer@0.0.31 repacking its atlas every frame when
// cloned node-graph textures bump Source.version: key entries by source uuid + colorSpace.
function patchAtlasChurn(pt) {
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
        if (denoiser && typeof pt.setDenoiser === 'function') pt.setDenoiser(denoiser);
      }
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
      await pt.setScene(scene, camera);
    },
    dispose: () => {
      pt.dispose?.();
      denoiser?.dispose?.();
    },
  };
}
