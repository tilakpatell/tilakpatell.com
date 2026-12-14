// The hero rocks: measured asteroids baked ahead of time to a ladder of levels (scripts/asteroid-bake.mjs,
// public/models/universe/rocks/<id>.json), worn by a belt's nearest rocks in place of the pushed balls they were.
// One rock is the same rock on every level: a weaker chip takes a lower rung of the same ladder and its smaller maps.
//
// HERO_LEVEL: the rung a belt's close rocks wear, by the device's tier
// heroUrl(id, level) → the file
// heroFrom(gltf) → { geometry, normalMap, aoMap } | null: the level's mesh in floats, its node's transform baked in
//   (the file's positions are whole numbers scaled by their node), with its tangents; and its baked maps
// HERO_FAR: the rung every far rock wears, whatever the tier
// loadHero(id, { tier, loader }) → Promise of the same with `far`, the far rung's (or null), or null where the file did not come

import * as THREE from 'three';
import { loadGLTF } from '../../lib/three/gltfCache';

// (24 close rocks at most, belt.js: 720,000 triangles on High, 138,000 on Mid, 28,000 on Low)
export const HERO_LEVEL = Object.freeze({ high: 30000, mid: 6000, low: 1200 });

export const heroUrl = (id, level) => `/models/universe/rocks/${id}-${level}.glb`;

const floats = (attr) => {
  if (!attr || attr.array instanceof Float32Array) return attr;
  const out = new Float32Array(attr.count * attr.itemSize);
  for (let i = 0; i < attr.count; i++) for (let k = 0; k < attr.itemSize; k++) out[i * attr.itemSize + k] = attr.getComponent(i, k);
  return new THREE.BufferAttribute(out, attr.itemSize);
};

export function heroFrom(gltf) {
  const scene = gltf?.scene;
  if (!scene) return null;
  scene.updateMatrixWorld(true);
  let mesh = null;
  scene.traverse((o) => {
    if (o.isMesh && !mesh) mesh = o;
  });
  if (!mesh) return null;
  const geometry = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(mesh.geometry.attributes)) geometry.setAttribute(name, floats(attr));
  if (mesh.geometry.index) geometry.setIndex(mesh.geometry.index);
  // (applyMatrix4 turns the normals and the tangents with the positions: the bake's frame is kept)
  geometry.applyMatrix4(mesh.matrixWorld);
  geometry.computeBoundingSphere();
  const material = [mesh.material].flat()[0];
  return { geometry, normalMap: material?.normalMap ?? null, aoMap: material?.aoMap ?? null };
}

// (the far batches: every tier, the ladder's last rung, 246 triangles and its own 512-pixel maps)
export const HERO_FAR = 250;

export async function loadHero(id, { tier = 'high', loader } = {}) {
  const [close, far] = await Promise.all([loadGLTF(heroUrl(id, HERO_LEVEL[tier] ?? HERO_LEVEL.high), { loader }), loadGLTF(heroUrl(id, HERO_FAR), { loader })]);
  const near = heroFrom(close);
  return near ? { ...near, far: heroFrom(far) } : null;
}
