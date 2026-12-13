// The sky's fine noise: the octaves of the band's noise its cubes are too
// coarse to hold, read at the screen's own pixels by ./shaders.js's look.
// Under the map's narrow lens (34° tall) a 1080-pixel screen wants a face of
// about 3,500 texels to meet one texel a pixel; the faces are 304 to 1,216,
// so the finest octaves baked into them came out as soft blotches four to
// six pixels wide. Now a cube holds only the octaves it can (each cell
// CELL texels or more), the rest stand in at their mean, and the look adds
// them back here, from a tiling 3D value noise, a read an octave.
//
// The noise is the bake's kind (random values on a lattice, eased between
// with smoothstep), four channels of it from four seeds, so one read is a
// value for four fields; it tiles every PERIOD cells, PER voxels a cell, so
// the GPU's linear read between voxels is close to the ease. Each channel
// is centred on 0.5 exactly, so an octave faded to nothing leaves its mean.
//
// CELL → the fewest texels a cell of a baked octave takes
// FINE = { period, per, size } → the noise's lattice and its texture's side
// fineCut(size, base, total) → the octaves a cube of `size` holds of an fbm
//   whose first lattice is `base` cells a unit across its finest axis (its
//   `total` octaves at 2.03 times each); the rest are the look's
// fineCuts(size) → { a, b }: those for the band's two cubes (./shaders.js's
//   fieldsFrag: A's fbm7 at up to 14 a unit, B's fbm4 at up to 29)
// fineVoxels() → Uint8Array(size³ · 4), the same each time
// skyFine() → a THREE.Data3DTexture of it, the same one each time

import * as THREE from 'three';

export const CELL = 2.5;
export const FINE = Object.freeze({ period: 16, per: 4, size: 64 });
// (the band's two cubes: their finest lattices a unit and their octaves, ./shaders.js's fieldsFrag)
const BAND = Object.freeze({ a: Object.freeze([14, 7]), b: Object.freeze([29, 4]) });
const LACUNARITY = 2.03;

export function fineCut(size, base, total) {
  if (!(size > 0) || !(base > 0)) return total;
  // (a face is two units across, so size / 2 texels a unit at its middle, its coarsest)
  const most = size / 2 / CELL;
  let held = 0;
  while (held < total && base * LACUNARITY ** held <= most) held += 1;
  return Math.max(1, held);
}

export const fineCuts = (size) => ({ a: fineCut(size, ...BAND.a), b: fineCut(size, ...BAND.b) });

// one lattice of random values a channel (mulberry32, as nebula/volume.js's)
function lattice(n, seed) {
  const l = new Float32Array(n * n * n);
  let a = (seed * 0x9e3779b1 + n * 0x85ebca6b) >>> 0;
  for (let i = 0; i < l.length; i++) {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    l[i] = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return l;
}

let voxels = null;

export function fineVoxels() {
  if (voxels) return voxels;
  const { period: P, per: V, size: S } = FINE;
  // (each axis's lattice cells and ease, worked out once)
  const i0 = new Int32Array(S);
  const i1 = new Int32Array(S);
  const w = new Float32Array(S);
  for (let h = 0; h < S; h++) {
    const x = h / V;
    const f = x - Math.floor(x);
    i0[h] = Math.floor(x) % P;
    i1[h] = (i0[h] + 1) % P;
    w[h] = f * f * (3 - 2 * f);
  }
  const n = S * S * S;
  // (clamped and rounded as it is written)
  const out = new Uint8ClampedArray(n * 4);
  // (eased one axis at a time: the lattice along x, those rows along y, those
  // sheets along z, a lerp each; the eight-corner blend a voxel was 66 ms)
  const rows = new Float32Array(P * P * S);
  const sheets = new Float32Array(P * S * S);
  const vals = new Float32Array(n);
  for (let c = 0; c < 4; c++) {
    const l = lattice(P, 41 + c * 7);
    for (let zy = 0; zy < P * P; zy++)
      for (let h = 0; h < S; h++) {
        const a = l[zy * P + i0[h]];
        rows[zy * S + h] = a + (l[zy * P + i1[h]] - a) * w[h];
      }
    for (let z = 0; z < P; z++)
      for (let j = 0; j < S; j++) {
        const r0 = (z * P + i0[j]) * S;
        const r1 = (z * P + i1[j]) * S;
        const o = (z * S + j) * S;
        for (let h = 0; h < S; h++) sheets[o + h] = rows[r0 + h] + (rows[r1 + h] - rows[r0 + h]) * w[j];
      }
    let sum = 0;
    for (let k = 0; k < S; k++) {
      const s0 = i0[k] * S * S;
      const s1 = i1[k] * S * S;
      const o = k * S * S;
      for (let jh = 0; jh < S * S; jh++) {
        const v = sheets[s0 + jh] + (sheets[s1 + jh] - sheets[s0 + jh]) * w[k];
        vals[o + jh] = v;
        sum += v;
      }
    }
    // (its mean moved to 0.5, so a faded octave leaves the field where the bake's mean put it)
    const shift = (0.5 - sum / n) * 255;
    for (let i = 0, o = c; i < n; i++, o += 4) out[o] = vals[i] * 255 + shift;
  }
  voxels = new Uint8Array(out.buffer);
  return voxels;
}

let made = null;

export function skyFine() {
  if (made) return made;
  const { size } = FINE;
  const t = new THREE.Data3DTexture(fineVoxels(), size, size, size);
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  // (no mips: an octave finer than the pixels is faded out in the look before it is read)
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  made = t;
  return t;
}
