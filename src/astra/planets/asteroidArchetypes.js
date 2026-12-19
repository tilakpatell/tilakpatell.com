// Lazy loader & unit-normalized geometry extractor for the 6 baked AAA
// fractured chondrite/metallic/silicate/icy asteroid archetypes merged in
// PR #3494 (`public/models/universe/props/asteroid-archetypes-aaa.glb`,
// LOD0 + LOD1, 5,196 tris total, WebP + Meshopt + KHR_mesh_quantization).
//
// Unpacks quantized/interleaved attributes into plain Float32Array buffers,
// bakes each node's matrixWorld transform, normalizes mean vertex radius to
// 1.0 centered at the origin, and preserves per-instance attributes when
// progressively swapping into live InstancedMesh asteroid belts.

import * as THREE from 'three';
import { loadGLTF } from '../../lib/three/gltfCache.js';
import { createAsteroidField } from '../space/asteroidField.js';

export const ASTEROID_ARCHETYPES_URL = '/models/universe/props/asteroid-archetypes-aaa.glb';

export const ASTEROID_ARCHETYPE_NAMES = Object.freeze([
  'chondrite_monolith_01',
  'chondrite_shattered_02',
  'chondrite_cratered_03',
  'metallic_iron_04',
  'silicate_shard_05',
  'ice_chondrite_06',
]);

let cachedPromise = null;

function unpackFloatAttr(attr, itemSize) {
  const out = new Float32Array(attr.count * itemSize);
  for (let i = 0; i < attr.count; i++) {
    out[i * itemSize] = attr.getX(i);
    if (itemSize > 1) out[i * itemSize + 1] = attr.getY(i);
    if (itemSize > 2) out[i * itemSize + 2] = attr.getZ(i);
    if (itemSize > 3) out[i * itemSize + 3] = attr.getW(i);
  }
  return new THREE.BufferAttribute(out, itemSize);
}

/** Bake optional matrix, unpack quantized attributes to Float32, center & normalize mean radius to 1. */
export function normalizeUnitGeometry(source, matrixWorld = null, { vertexColors = false } = {}) {
  const posAttr = source.getAttribute('position');
  if (!posAttr || posAttr.count === 0) return null;
  const geo = new THREE.BufferGeometry();
  const pos = unpackFloatAttr(posAttr, 3);
  geo.setAttribute('position', pos);
  if (source.index) geo.setIndex(source.index.clone());
  const uvAttr = source.getAttribute('uv');
  if (uvAttr) geo.setAttribute('uv', unpackFloatAttr(uvAttr, 2));
  const normAttr = source.getAttribute('normal');
  if (normAttr) geo.setAttribute('normal', unpackFloatAttr(normAttr, 3));
  if (matrixWorld) geo.applyMatrix4(matrixWorld);

  geo.computeBoundingBox();
  const center = geo.boundingBox ? geo.boundingBox.getCenter(new THREE.Vector3()) : new THREE.Vector3();
  geo.translate(-center.x, -center.y, -center.z);

  const v = new THREE.Vector3();
  let sum = 0;
  for (let i = 0; i < pos.count; i++) sum += v.fromBufferAttribute(pos, i).length();
  const mean = sum / pos.count;
  if (mean > 1e-6) geo.scale(1 / mean, 1 / mean, 1 / mean);

  if (!geo.getAttribute('normal')) geo.computeVertexNormals();
  if (vertexColors && !geo.getAttribute('color')) {
    const colors = new Float32Array(pos.count * 3).fill(1);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return geo;
}

/** Extract LOD0/LOD1 unit-normalized geometries & shared atlas material from a loaded GLTF. */
export function extractArchetypeGeometries(gltf) {
  const root = gltf?.scene ?? gltf;
  if (!root || typeof root.traverse !== 'function') return null;
  root.updateMatrixWorld?.(true);
  const lod0 = [];
  const lod1 = [];
  const byName = new Map();
  let material = null;
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    if (!material && obj.material) material = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    const label = String(obj.name || obj.parent?.name || '');
    const isLod1 = /lod1/i.test(label);
    const geo = normalizeUnitGeometry(obj.geometry, obj.matrixWorld);
    if (!geo) return;
    geo.name = label || `asteroid_${lod0.length + lod1.length}`;
    byName.set(geo.name, geo);
    if (isLod1) lod1.push(geo);
    else lod0.push(geo);
  });
  if (!lod0.length && !lod1.length) return null;
  return { lod0: lod0.length ? lod0 : lod1, lod1: lod1.length ? lod1 : lod0, byName, material };
}

/** Load and cache the 6 baked AAA asteroid archetypes (returns null cleanly in headless Node or offline). */
export function loadAsteroidArchetypes({ url = ASTEROID_ARCHETYPES_URL, loader = undefined } = {}) {
  if (!loader && typeof window === 'undefined') return Promise.resolve(null);
  if (!loader && url === ASTEROID_ARCHETYPES_URL && cachedPromise) return cachedPromise;
  const task = Promise.resolve(loadGLTF(url, loader ? { loader } : undefined))
    .then((gltf) => (gltf ? extractArchetypeGeometries(gltf) : null))
    .catch(() => null)
    .then((pack) => {
      if (!pack && !loader && url === ASTEROID_ARCHETYPES_URL) cachedPromise = null;
      return pack;
    });
  if (!loader && url === ASTEROID_ARCHETYPES_URL) cachedPromise = task;
  return task;
}

export function clearAsteroidArchetypesCache() {
  cachedPromise = null;
}

/** Clone a normalized archetype geometry and copy all existing InstancedBufferAttributes over. */
export function cloneWithInstancedAttributes(archetypeGeo, previousGeo, { vertexColors = false } = {}) {
  const next = archetypeGeo.clone();
  if (vertexColors && !next.getAttribute('color')) {
    const count = next.getAttribute('position').count;
    next.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3).fill(1), 3));
  }
  if (previousGeo?.attributes) {
    for (const [name, attr] of Object.entries(previousGeo.attributes)) {
      if (attr?.isInstancedBufferAttribute || attr?.data?.isInstancedInterleavedBuffer) {
        next.setAttribute(name, attr);
      }
    }
  }
  // Spherical rotation-safe bounding sphere for GPU-tumbling instances
  const pos = next.getAttribute('position');
  let maxR2 = 0;
  for (let i = 0; i < pos.count; i++) {
    const r2 = pos.getX(i) ** 2 + pos.getY(i) ** 2 + pos.getZ(i) ** 2;
    if (r2 > maxR2) maxR2 = r2;
  }
  next.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.sqrt(maxR2));
  return next;
}

/**
 * Progressively swap baked AAA archetype geometries into live InstancedMesh entries
 * while keeping sync first-frame geometry intact and guarding against disposal.
 * entries: [{ mesh, variant = 0, coarse = false, vertexColors = false }]
 */
export function upgradeInstancedRocks(entries, { isDisposed = () => false, loader = undefined, url = ASTEROID_ARCHETYPES_URL, track = null, onApplied = null } = {}) {
  if (!entries?.length) return Promise.resolve(false);
  return loadAsteroidArchetypes({ url, loader }).then((pack) => {
    if (!pack || isDisposed()) return false;
    for (const entry of entries) {
      const { mesh, variant = 0, coarse = false, vertexColors = false } = entry;
      if (!mesh?.isInstancedMesh || !mesh.geometry) continue;
      const pool = coarse ? pack.lod1 : pack.lod0;
      const picked = pool[Math.abs(variant) % pool.length];
      if (!picked) continue;
      const prev = mesh.geometry;
      const next = cloneWithInstancedAttributes(picked, prev, { vertexColors });
      mesh.geometry = next;
      mesh.computeBoundingSphere();
      if (Array.isArray(track)) {
        const idx = track.indexOf(prev);
        if (idx >= 0) track[idx] = next;
        else track.push(next);
      }
      if (!prev.userData?.shared) prev.dispose();
    }
    onApplied?.(pack);
    return true;
  });
}

/** Single-draw-call #3492 GPU-tumbled asteroid belt backed by asteroid-archetypes-aaa.glb once loaded. */
export function createBakedAsteroidBelt({ variant = 0, coarse = false, loader = undefined, url = ASTEROID_ARCHETYPES_URL, ...opts } = {}) {
  const field = createAsteroidField(opts);
  let gone = false;
  upgradeInstancedRocks([{ mesh: field.mesh, variant, coarse }], {
    isDisposed: () => gone,
    loader,
    url,
    onApplied: () => { field.geometry = field.mesh.geometry; },
  });
  const baseDispose = field.dispose;
  field.dispose = () => {
    gone = true;
    baseDispose();
  };
  return field;
}
