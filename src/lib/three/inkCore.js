// Shared shader-free ink-hull core for ./ink.js (classic GLSL) and
// ./inkNodes.js (node renderer). Holds no GLSL and no three/tsl.

import * as THREE from 'three';

export const INK = 0x1b1424;

export function smoothNormals(geometry) {
  if (geometry.attributes.inkNormal) return geometry;
  const pos = geometry.attributes.position;
  const n = pos.count;
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  const step = Math.max(1e-9, (geometry.boundingSphere?.radius || 1) * 1e-4);
  const keys = new Map();
  const weld = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos.getX(i) / step)},${Math.round(pos.getY(i) / step)},${Math.round(pos.getZ(i) / step)}`;
    let w = keys.get(k);
    if (w === undefined) keys.set(k, (w = keys.size));
    weld[i] = w;
  }
  const sum = new Float32Array(keys.size * 3);
  const index = geometry.index;
  const tris = index ? index.count / 3 : n / 3;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const face = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const corners = [a, b, c];
  for (let t = 0; t < tris; t++) {
    const ids = [0, 1, 2].map((j) => (index ? index.getX(t * 3 + j) : t * 3 + j));
    ids.forEach((id, j) => corners[j].fromBufferAttribute(pos, id));
    face.subVectors(c, b).cross(e1.subVectors(a, b));
    if (face.lengthSq() === 0) continue;
    face.normalize();
    for (let j = 0; j < 3; j++) {
      e1.subVectors(corners[(j + 1) % 3], corners[j]);
      e2.subVectors(corners[(j + 2) % 3], corners[j]);
      const angle = e1.angleTo(e2);
      if (!Number.isFinite(angle)) continue;
      const w = weld[ids[j]] * 3;
      sum[w] += face.x * angle;
      sum[w + 1] += face.y * angle;
      sum[w + 2] += face.z * angle;
    }
  }
  const out = new Float32Array(n * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const w = weld[i] * 3;
    v.set(sum[w], sum[w + 1], sum[w + 2]);
    if (v.lengthSq() === 0) v.set(0, 1, 0);
    v.normalize();
    out[i * 3] = v.x;
    out[i * 3 + 1] = v.y;
    out[i * 3 + 2] = v.z;
  }
  geometry.setAttribute('inkNormal', new THREE.BufferAttribute(out, 3));
  return geometry;
}

export function attachInkHull(root, mat, width = null) {
  const meshes = [];
  root.traverse((o) => {
    if (o.isMesh && !o.userData.ink) meshes.push(o);
  });
  for (const o of meshes) {
    smoothNormals(o.geometry);
    let h;
    if (o.isSkinnedMesh) {
      h = new THREE.SkinnedMesh(o.geometry, mat);
      h.bind(o.skeleton, o.bindMatrix);
      h.bindMode = o.bindMode;
    } else h = new THREE.Mesh(o.geometry, mat);
    h.userData.ink = true;
    if (width != null) h.userData.inkWidth = width;
    h.userData.noPaint = true;
    if (o.userData.shared) h.userData.shared = true;
    h.frustumCulled = false;
    h.castShadow = false;
    h.position.copy(o.position);
    h.quaternion.copy(o.quaternion);
    h.scale.copy(o.scale);
    o.parent.add(h);
  }
  return mat;
}
