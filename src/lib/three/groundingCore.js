// Shared shader-free grounding core for ./grounding.js (classic GLSL) and
// ./groundingNodes.js (node renderer). Holds no GLSL and no three/tsl.

import * as THREE from 'three';
import { forgetTexture, loadTexture } from './textures';

export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function maskWeights(tod, times) {
  if (!times?.length) return [3, 3, 0];
  const t = (((tod % 1) + 1) % 1) || 0;
  const list = [...times].sort((a, b) => a.tod - b.tod);
  let i = list.length - 1;
  for (let k = 0; k < list.length; k++) if (list[k].tod <= t) i = k;
  const a = list[i];
  const b = list[(i + 1) % list.length];
  if (list.length === 1) return [a.channel, a.channel, 0];
  let span = b.tod - a.tod;
  if (span <= 0) span += 1;
  let into = t - a.tod;
  if (into < 0) into += 1;
  return [a.channel, b.channel, clamp01(into / span)];
}

export const SHADE_TINT = { luminance: 0.45, saturation: 0.6, mix: 0.65 };

export function shadeTint(color, luminance = SHADE_TINT.luminance, saturation = 1) {
  const c = new THREE.Color(color);
  const l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  if (l <= 0) return c.setRGB(luminance, luminance, luminance);
  c.multiplyScalar(luminance / l);
  return c.setRGB(luminance + (c.r - luminance) * saturation, luminance + (c.g - luminance) * saturation, luminance + (c.b - luminance) * saturation);
}

export async function loadFloorShadow(dir, { renderer = null, shade = 0x5a3420, fetcher = globalThis.fetch } = {}) {
  try {
    const res = await fetcher(`${dir}/index.json`);
    if (!res.ok) return null;
    const index = await res.json();
    const urls = index.areas.map((a) => `${dir}/${a.file}`);
    const textures = await Promise.all(urls.map((u) => loadTexture(u, { renderer, color: false, mipmaps: false, wrap: false })));
    return {
      areas: index.areas.map((a, i) => ({ texture: textures[i], x0: a.x0, z0: a.z0, w: a.w, d: a.d })),
      times: index.times,
      shade: new THREE.Color(shade),
      dispose() {
        textures.forEach((t, i) => {
          t.dispose();
          forgetTexture(urls[i]);
        });
      },
    };
  } catch {
    return null;
  }
}

export const BOUNCE = { height: 1.75, strength: 0.5, angleOffset: 0.6 };

const MIN_UP = 0.08;

export function blobPlacement(sun, pos, height = 0, tilt = 0, out = {}) {
  const up = Math.max(MIN_UP, sun?.y ?? 1);
  const h = Math.max(0, Number.isFinite(height) ? height : 0);
  out.x = pos.x - ((sun?.x ?? 0) / up) * h;
  out.z = pos.z - ((sun?.z ?? 0) / up) * h;
  out.alpha = clamp01((3 - h) / 3) ** 2 * clamp01(1 - (Number.isFinite(tilt) ? tilt : 0)) ** 2;
  out.scale = 1 + 0.15 * h;
  return out;
}

export function createBlobShadowsBase(makeMaterial, { color = 0x5a3420, max = 64, ground = () => 0, opacity = 0.75, fade = 0.35 } = {}) {
  const geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const alpha = new Float32Array(max);
  const attr = new THREE.InstancedBufferAttribute(alpha, 1);
  attr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aBlob', attr);
  const material = makeMaterial({ color, opacity, fade });
  const mesh = new THREE.InstancedMesh(geometry, material, max);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  const sun = new THREE.Vector3(0, 1, 0);
  let strength = 1;
  let used = 0;
  const place = {};
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  return {
    mesh,
    setSun(dir, k = 1) {
      if (dir) sun.copy(dir).normalize();
      strength = k;
    },
    set(i, pos, height = 0, tilt = 0, size = [2, 2], yaw = 0) {
      if (i < 0 || i >= max) return;
      blobPlacement(sun, pos, height, tilt, place);
      p.set(place.x, ground(place.x, place.z) + 0.012, place.z);
      q.setFromAxisAngle(UP, yaw);
      s.set(size[0] * place.scale, 1, size[1] * place.scale);
      mesh.setMatrixAt(i, m4.compose(p, q, s));
      alpha[i] = place.alpha * strength;
      if (i + 1 > used) used = i + 1;
      mesh.count = used;
      mesh.instanceMatrix.needsUpdate = true;
      attr.needsUpdate = true;
    },
    clear() {
      used = 0;
      mesh.count = 0;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      mesh.dispose();
    },
  };
}
