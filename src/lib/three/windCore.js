// Shared shader-free wind noise and CPU sampling core for ./wind.js (classic
// GLSL) and ./windNodes.js (node renderer). Holds no GLSL and no three/tsl.

import * as THREE from 'three';
import { fbm, makeNoise } from '../paint';

export const WIND_SCALE = { quick: 0.1, slow: 0.05, slowTime: 0.2 };

export function sampleNoise(image, u, v) {
  const { data, width: W, height: H } = image;
  const x = u * W - 0.5;
  const y = v * H - 0.5;
  const i0 = Math.floor(x);
  const j0 = Math.floor(y);
  const fx = x - i0;
  const fy = y - j0;
  const m = (a, n) => ((a % n) + n) % n;
  const at = (i, j) => data[m(j, H) * W + m(i, W)] / 255;
  const a = at(i0, j0) + (at(i0 + 1, j0) - at(i0, j0)) * fx;
  const b = at(i0, j0 + 1) + (at(i0 + 1, j0 + 1) - at(i0, j0 + 1)) * fx;
  return a + (b - a) * fy;
}

export function windOffsetAt(u, x, z, out = { x: 0, z: 0, k: 0 }) {
  const img = u.uWindNoise.value.image;
  const d = u.uWindDir.value;
  const t = u.uWindTime.value;
  const a = sampleNoise(img, x * WIND_SCALE.quick + d.x * t, z * WIND_SCALE.quick + d.y * t);
  const b = sampleNoise(img, x * WIND_SCALE.slow + d.x * t * WIND_SCALE.slowTime, z * WIND_SCALE.slow + d.y * t * WIND_SCALE.slowTime);
  out.k = (a + b - 1) * u.uWindStrength.value;
  out.x = d.x * out.k;
  out.z = d.y * out.k;
  return out;
}

export function windNoise(size = 128, seed = 11) {
  const n = makeNoise(seed);
  const raw = new Float32Array(size * size);
  let lo = Infinity;
  let hi = -Infinity;
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const v = fbm(n, (i / size) * 8, (j / size) * 8, { period: 8, octaves: 3 });
      raw[j * size + i] = v;
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
  const px = new Uint8Array(size * size);
  for (let k = 0; k < px.length; k++) px[k] = Math.round(((raw[k] - lo) / (hi - lo || 1)) * 255);
  const t = new THREE.DataTexture(px, size, size, THREE.RedFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export function createWindBase({ makeUniforms, extra = null, swayMaterial }, { strength = 0.45, angle = 0.6 * Math.PI } = {}) {
  const noise = windNoise();
  const uniforms = makeUniforms(noise, strength, new THREE.Vector2(Math.cos(angle), Math.sin(angle)));
  const extras = extra ? extra(uniforms) : null;
  const set = ({ strength: s = null, angle: a = null } = {}) => {
    if (s != null) uniforms.uWindStrength.value = s;
    if (a != null) uniforms.uWindDir.value.set(Math.cos(a), Math.sin(a));
  };
  return {
    uniforms,
    ...(extras ?? {}),
    set,
    update(dt) {
      uniforms.uWindTime.value += dt * 0.1 * Math.max(0.2, uniforms.uWindStrength.value);
    },
    sway: (material, opts) => swayMaterial(material, uniforms, extras, opts),
    dispose() {
      noise.dispose();
    },
  };
}
