// Shared shader-free floor-bake helpers for ./grounding-bake.js (classic GLSL)
// and ./groundingBakeNodes.js (node renderer). Holds no GLSL and no three/tsl.

import * as THREE from 'three';
import { nextFrame as gpuFrame } from './gpuWork';

export const DEG = Math.PI / 180;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

export const nextFrame = () => new Promise((r) => setTimeout(r, 0));
export const nextPaint = gpuFrame;

export const BAKE_LIFT = 20;

export const BAKE_TIERS = {
  high: { size: 1024, sun: 40, sky: 40, shadow: 2048 },
  mid: { size: 512, sun: 24, sky: 24, shadow: 2048 },
  low: { size: 512, sun: 12, sky: 16, shadow: 1024 },
};

export function coneDirections(axis, half, n, low = 2 * DEG) {
  const a = axis.clone().normalize();
  const t1 = new THREE.Vector3().crossVectors(a, Math.abs(a.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize();
  const t2 = new THREE.Vector3().crossVectors(a, t1);
  const out = [];
  const minY = Math.sin(low);
  for (let i = 0; i < n; i++) {
    const r = Math.sqrt((i + 0.5) / n) * Math.tan(half);
    const p = i * GOLDEN;
    const d = a.clone().addScaledVector(t1, r * Math.cos(p)).addScaledVector(t2, r * Math.sin(p)).normalize();
    if (d.y < minY) {
      const h = Math.hypot(d.x, d.z) || 1;
      const k = Math.sqrt(1 - minY * minY) / h;
      d.set(d.x * k, minY, d.z * k);
    }
    out.push(d);
  }
  return out;
}

export function liftSun(dir, deg = 0) {
  if (!(deg > 0)) return dir.clone();
  const out = dir.clone().normalize();
  const min = Math.sin(deg * DEG);
  if (out.y >= min) return out;
  const k = Math.sqrt(1 - min * min) / (Math.hypot(out.x, out.z) || 1);
  return out.set(out.x * k, min, out.z * k);
}

export function skyDirections(n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    let bits = i;
    let v = 0;
    let f = 0.5;
    while (bits) {
      if (bits & 1) v += f;
      bits >>= 1;
      f /= 2;
    }
    const u = (i + 0.5) / n;
    const r = Math.sqrt(u);
    const p = 2 * Math.PI * v;
    out.push(new THREE.Vector3(r * Math.cos(p), Math.sqrt(1 - u), r * Math.sin(p)));
  }
  return out;
}

export function packHeight(h, [lo, hi]) {
  const span = hi - lo || 1;
  const t = Math.min(1, Math.max(0, (h - lo) / span));
  const v = 1 + Math.round(t * 65534);
  return [v >> 8, v & 255];
}

export function unpackHeight(g, b, [lo, hi]) {
  const v = g * 256 + b;
  if (v < 0.5) return null;
  return lo + ((v - 1) / 65534) * (hi - lo);
}

export function heightFromPixels(px, size, area, range, x, z) {
  if (!px) return null;
  const u = (x - area.x0) / area.w;
  const v = (z - area.z0) / area.d;
  if (!(u >= 0 && u < 1 && v >= 0 && v < 1)) return null;
  const i = (Math.min(size - 1, Math.floor(v * size)) * size + Math.min(size - 1, Math.floor(u * size))) * 4;
  return unpackHeight(px[i + 1], px[i + 2], range);
}

const meshMaterials = (o) => (Array.isArray(o.material) ? o.material : o.material ? [o.material] : []);
const scaleOf = (o) => {
  const e = o.matrixWorld.elements;
  return Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10])) || 1;
};

export function bakeable(o, radius = Infinity) {
  if (!o?.isMesh || o.isSkinnedMesh || o.userData?.noBake) return false;
  const mats = meshMaterials(o);
  if (!mats.length || mats.some((m) => m.transparent || m.opacity < 1)) return false;
  const g = o.geometry;
  if (!g) return false;
  if (!g.boundingSphere) g.computeBoundingSphere?.();
  const r = (g.boundingSphere?.radius ?? 0) * scaleOf(o);
  if (r < 0.25) return false;
  if (!o.isInstancedMesh && r > radius) return false;
  return true;
}

export function holdForBake(scene, { floor = [], casters = [], skip = [], radius = Infinity, filter = null } = {}) {
  const undo = [];
  const set = (o, k, v) => {
    undo.push([o, k, o[k]]);
    o[k] = v;
  };
  const floorSet = new Set();
  for (const root of floor) root.traverse((o) => o.isMesh && floorSet.add(o));
  const skipSet = new Set(skip.filter(Boolean));
  const ok = filter ?? ((o) => bakeable(o, radius));
  scene.traverse((o) => {
    if (o.isLight && o.castShadow) set(o, 'castShadow', false);
    else if (o.isMesh && o.castShadow) set(o, 'castShadow', false);
  });
  const visit = (o) => {
    if (skipSet.has(o) || o.userData?.noBake) return;
    if (o.isMesh && !floorSet.has(o) && o.visible && ok(o)) set(o, 'castShadow', true);
    for (const c of o.children) visit(c);
  };
  for (const root of casters) visit(root);
  for (const o of skipSet) set(o, 'visible', false);
  return () => {
    for (let i = undo.length - 1; i >= 0; i--) undo[i][0][undo[i][1]] = undo[i][2];
    undo.length = 0;
  };
}

export function floorRange(floor) {
  const box = new THREE.Box3();
  for (const root of floor) box.expandByObject(root);
  if (box.isEmpty()) return [-1, 1];
  return [box.min.y - 0.5, box.max.y + 0.5];
}

export function castersTop(casters, radius, low) {
  const box = new THREE.Box3();
  const one = new THREE.Box3();
  for (const root of casters)
    root.traverse((o) => {
      if (!bakeable(o, radius)) return;
      if (o.isInstancedMesh) {
        o.computeBoundingBox();
        one.copy(o.boundingBox);
      } else {
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        one.copy(o.geometry.boundingBox);
      }
      box.union(one.applyMatrix4(o.matrixWorld));
    });
  if (box.isEmpty()) return 20;
  return Math.min(400, Math.max(5, box.max.y - low));
}

export function bakeJobs({ times, sunAt, sunSamples, skySamples, cone }) {
  const jobs = [];
  const named = times.filter((x) => x.channel >= 0 && x.channel <= 2);
  for (const tm of named) {
    const weight = new THREE.Vector4();
    weight.setComponent(tm.channel, 1 / sunSamples);
    for (const dir of coneDirections(liftSun(sunAt(tm.tod), tm.lift), cone, sunSamples)) jobs.push([dir, weight]);
  }
  const sky = new THREE.Vector4(0, 0, 0, 1 / skySamples);
  for (const dir of skyDirections(skySamples)) jobs.push([dir, sky]);
  return { jobs, named };
}

export function fitShadowCamera(cam, centre, dir, { x0, z0, w, d }, bottom, top, scratch = new THREE.Vector3()) {
  cam.position.copy(centre).addScaledVector(dir, 1500);
  cam.lookAt(centre);
  cam.updateMatrixWorld(true);
  const up = Math.max(0.05, dir.y);
  const reach = Math.min(400, top / up);
  const horiz = Math.hypot(dir.x, dir.z);
  const scale = reach * Math.sqrt(1 - up * up);
  const ex = (horiz ? dir.x / horiz : 0) * scale;
  const ez = (horiz ? dir.z / horiz : 0) * scale;
  let [l, r, b, t, n, f] = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
  const inv = cam.matrixWorldInverse;
  const expand = (x, y, z) => {
    scratch.set(x, y, z).applyMatrix4(inv);
    l = Math.min(l, scratch.x);
    r = Math.max(r, scratch.x);
    b = Math.min(b, scratch.y);
    t = Math.max(t, scratch.y);
    n = Math.min(n, -scratch.z);
    f = Math.max(f, -scratch.z);
  };
  for (const x of [x0, x0 + w])
    for (const z of [z0, z0 + d])
      for (const y of [bottom, top]) {
        expand(x, y, z);
        expand(x + ex, y, z + ez);
      }
  Object.assign(cam, { left: l - 1, right: r + 1, bottom: b - 1, top: t + 1, near: Math.max(0.5, n - 20), far: f + 20 });
}

export async function runChunkedBake(baker, jobs, chunk, signal) {
  baker.begin();
  try {
    baker.drawPositions();
    baker.clearAcc();
  } finally {
    baker.end();
  }
  for (let i = 0; i < jobs.length; i += chunk) {
    await nextPaint();
    if (signal?.aborted) return false;
    baker.begin();
    try {
      for (let k = i; k < Math.min(jobs.length, i + chunk); k++) baker.pass(jobs[k][0], jobs[k][1]);
    } finally {
      baker.end();
    }
  }
  return !signal?.aborted;
}

export function bytesToDataUrl(bytes) {
  let s = '';
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
  return `data:application/octet-stream;base64,${btoa(s)}`;
}
