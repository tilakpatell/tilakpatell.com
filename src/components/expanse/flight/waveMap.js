// The sea's waves: one small tiling texture every generated sea shares (./water.js),
// made once a page in code, no file. RGB a normal map of a swell and a chop laid
// over it, alpha its crests (where a choppy sea breaks white). Each wave is a
// sine whose frequency is a whole number of cycles across the tile, so the tile
// wraps exactly and the 1 km sheet repeats it with no seam. Seeded, so it's the
// same on every visit.
//
//   waveField(size?) → { size, data: Uint8Array (RGBA) }: the texels (pure)
//   waveMap() → THREE.DataTexture: the shared texture, made on first use; never
//     disposed (it lives for the page; a sea's dispose leaves it be)

import * as THREE from 'three';
import { seeded } from '../../../lib/seeded.js';

export const WAVE_SIZE = 256;
// (cycles across the tile and each one's height: a long swell, then shorter chop)
const BANDS = [
  [2, 1, 6],
  [3, 0.55, 5],
  [7, 0.28, 6],
  [13, 0.14, 7],
];

export function waveField(size = WAVE_SIZE) {
  const rnd = seeded(0x5eaf0a11);
  const waves = [];
  for (const [freq, amp, n] of BANDS)
    for (let i = 0; i < n; i++) {
      // (a direction of whole cycles in x and y, never both zero)
      const a = rnd() * Math.PI * 2;
      let kx = Math.round(Math.cos(a) * freq);
      let ky = Math.round(Math.sin(a) * freq);
      if (kx === 0 && ky === 0) kx = freq;
      waves.push({ kx, ky, amp: amp * (0.6 + 0.8 * rnd()), phase: rnd() * Math.PI * 2 });
    }
  const total = waves.reduce((s, w) => s + w.amp, 0);
  const data = new Uint8Array(size * size * 4);
  const step = (Math.PI * 2) / size;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let h = 0;
      let dx = 0;
      let dy = 0;
      for (const w of waves) {
        const t = (w.kx * x + w.ky * y) * step + w.phase;
        h += w.amp * Math.sin(t);
        const c = w.amp * Math.cos(t);
        dx += c * w.kx;
        dy += c * w.ky;
      }
      // (the slope in texels: a gentle normal, the material's normalScale its strength)
      const nx = (-dx * step) / (total * step * 4);
      const ny = (-dy * step) / (total * step * 4);
      const len = Math.hypot(nx, ny, 1);
      const crest = Math.min(1, Math.max(0, (h / total) * 1.6 + 0.2));
      const i = (y * size + x) * 4;
      data[i] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      data[i + 3] = Math.round(crest * 255);
    }
  return { size, data };
}

let shared = null;
export function waveMap() {
  if (shared) return shared;
  const { size, data } = waveField();
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  // (at a grazing angle a tile repeated for kilometres shimmers without it; the renderer's own cap
  // applies, and four is plenty)
  tex.anisotropy = 4;
  tex.colorSpace = THREE.NoColorSpace;
  tex.name = 'flight-waves';
  tex.needsUpdate = true;
  shared = tex;
  return tex;
}
