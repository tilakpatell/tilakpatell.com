// Shared shader-free ground-map core for ./groundmap.js (classic GLSL) and
// ./groundmapNodes.js (node renderer). Holds no GLSL and no three/tsl.

import * as THREE from 'three';
import { budget } from '../device';

const clamp01 = (v) => (v > 0 ? (v < 1 ? v : 1) : 0); // (NaN goes to 0)
const toSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
const LINEAR = Float32Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
});

export function paintGround({ area, size, paint }) {
  const px = new Uint8Array(size * size * 4);
  const out = [0, 0, 0];
  for (let j = 0; j < size; j++) {
    const z = area.z0 + ((j + 0.5) / size) * area.d;
    for (let i = 0; i < size; i++) {
      const x = area.x0 + ((i + 0.5) / size) * area.w;
      out[0] = out[1] = out[2] = 0;
      const grass = paint(x, z, out);
      const k = (j * size + i) * 4;
      px[k] = Math.round(toSrgb(clamp01(out[0])) * 255);
      px[k + 1] = Math.round(toSrgb(clamp01(out[1])) * 255);
      px[k + 2] = Math.round(toSrgb(clamp01(out[2])) * 255);
      px[k + 3] = Math.round(clamp01(grass) * 255);
    }
  }
  return px;
}

function heightPicture(values, size) {
  const half = new Uint16Array(values.length);
  for (let i = 0; i < values.length; i++) half[i] = THREE.DataUtils.toHalfFloat(values[i]);
  const t = new THREE.DataTexture(half, size, size, THREE.RedFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}

export function createGroundMapBase({ makeUniforms, paintMaterial, extra = null }, { area, size = 512, heightSize = size, paint, height = null }) {
  const px = paintGround({ area, size, paint });
  const texture = new THREE.DataTexture(px, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = budget().aniso ?? 1;
  texture.needsUpdate = true;

  let heights = null;
  let heightTexture;
  const hs = heightSize;
  if (height) {
    heights = new Float32Array(hs * hs);
    for (let j = 0; j < hs; j++)
      for (let i = 0; i < hs; i++) heights[j * hs + i] = height(area.x0 + ((i + 0.5) / hs) * area.w, area.z0 + ((j + 0.5) / hs) * area.d);
    heightTexture = heightPicture(heights, hs);
  } else heightTexture = heightPicture(new Float32Array(1), 1);

  const uniforms = makeUniforms(texture, heightTexture, new THREE.Vector4(area.x0, area.z0, 1 / area.w, 1 / area.d));
  const extras = extra ? extra(uniforms) : null;

  const bilerp = (read, x, z, n = size) => {
    const u = Math.min(n - 1, Math.max(0, ((x - area.x0) / area.w) * n - 0.5));
    const v = Math.min(n - 1, Math.max(0, ((z - area.z0) / area.d) * n - 0.5));
    const i = Math.floor(u);
    const j = Math.floor(v);
    const i1 = Math.min(n - 1, i + 1);
    const j1 = Math.min(n - 1, j + 1);
    const fu = u - i;
    const fv = v - j;
    const a = read(j * n + i) * (1 - fu) + read(j * n + i1) * fu;
    const b = read(j1 * n + i) * (1 - fu) + read(j1 * n + i1) * fu;
    return a * (1 - fv) + b * fv;
  };

  const place = (next, fresh, lifted = null) => {
    px.set(fresh);
    texture.needsUpdate = true;
    if (lifted && heights) {
      heights.set(lifted);
      const half = heightTexture.image.data;
      for (let i = 0; i < lifted.length; i++) half[i] = THREE.DataUtils.toHalfFloat(lifted[i]);
      heightTexture.needsUpdate = true;
    }
    Object.assign(area, next);
    uniforms.uGroundRect.value.set(area.x0, area.z0, 1 / area.w, 1 / area.d);
  };

  return {
    texture,
    heightTexture,
    uniforms,
    ...(extras ?? {}),
    area,
    size,
    colourAt(x, z, out = new THREE.Color()) {
      return out.setRGB(
        bilerp((k) => LINEAR[px[k * 4]], x, z),
        bilerp((k) => LINEAR[px[k * 4 + 1]], x, z),
        bilerp((k) => LINEAR[px[k * 4 + 2]], x, z),
      );
    },
    grassAt: (x, z) => bilerp((k) => px[k * 4 + 3] / 255, x, z),
    heightAt: (x, z) => (heights ? bilerp((k) => heights[k], x, z, hs) : 0),
    paint: (material) => paintMaterial(material, uniforms, extras),
    moveTo(next) {
      const fresh = new Uint8Array(px.length);
      const lifted = heights ? new Float32Array(heights.length) : null;
      const out = [0, 0, 0];
      let row = 0;
      let hrow = 0;
      let done = false;
      return {
        step(ms = Infinity) {
          if (done) return true;
          const t0 = performance.now();
          while (row < size) {
            const z = next.z0 + ((row + 0.5) / size) * next.d;
            for (let i = 0; i < size; i++) {
              const x = next.x0 + ((i + 0.5) / size) * next.w;
              const g = paint(x, z, out);
              const k = (row * size + i) * 4;
              fresh[k] = Math.round(toSrgb(clamp01(out[0])) * 255);
              fresh[k + 1] = Math.round(toSrgb(clamp01(out[1])) * 255);
              fresh[k + 2] = Math.round(toSrgb(clamp01(out[2])) * 255);
              fresh[k + 3] = Math.round(clamp01(g) * 255);
            }
            row++;
            if (performance.now() - t0 >= ms) return false;
          }
          while (lifted && hrow < hs) {
            for (let i = 0; i < hs; i++) lifted[hrow * hs + i] = height(next.x0 + ((i + 0.5) / hs) * next.w, next.z0 + ((hrow + 0.5) / hs) * next.d);
            hrow++;
            if (performance.now() - t0 >= ms) return false;
          }
          place(next, fresh, lifted);
          done = true;
          return true;
        },
      };
    },
    put: place,
    dispose() {
      texture.dispose();
      heightTexture.dispose();
    },
  };
}
