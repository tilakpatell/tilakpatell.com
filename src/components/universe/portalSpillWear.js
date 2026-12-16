// The wear on the things the Curve Rift throws out (portalSpillProps.js):
// they are somebody's, used, never clean. Two maps made here in code, the
// same every visit from one seed, shared by every thing: `grime`, a
// grey the colour is multiplied by (blotches of dirt, darker into the
// corners of a face, lighter scuffs where it was rubbed), and `rough`, its
// roughness in green (three's roughnessMap reads G) and the same scuffs in
// red for the relief (bumpMap reads R): dirt is duller than paint, a scuff
// is duller and a little proud.
//
// wearField(size, seed) → { grime: Float32Array, rough: Float32Array, scuff: Float32Array }, each size² in 0…1
// wearMaps(size) → { grime, rough } (THREE.DataTexture, repeating, mipmapped)

import * as THREE from 'three';

export const WEAR = Object.freeze({
  size: 256, // texels a side: a thing is a metre or two, seen from a few metres at most
  seed: 7,
  grime: Object.freeze([0.72, 1]), // the colour kept, under the most dirt and none
  rough: Object.freeze([0.78, 1]), // the roughness kept, on clean paint and under dirt or a scuff
  scuffs: 46, // scratches on a face
});

// a hash of two integers and the seed, 0…1
const hash = (x, y, s) => {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
const smooth = (t) => t * t * (3 - 2 * t);
// value noise that repeats every `period` cells, so the map tiles without a seam
function noise(x, y, period, s) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = smooth(x - x0);
  const fy = smooth(y - y0);
  const at = (i, j) => hash(((i % period) + period) % period, ((j % period) + period) % period, s);
  const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * fx;
  const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * fx;
  return a + (b - a) * fy;
}

export function wearField(size = WEAR.size, seed = WEAR.seed) {
  const n = size * size;
  const grime = new Float32Array(n);
  const rough = new Float32Array(n);
  const scuff = new Float32Array(n);
  // scratches: short straight strokes, wrapped round the edges
  for (let k = 0; k < WEAR.scuffs; k++) {
    const x0 = hash(k, 1, seed) * size;
    const y0 = hash(k, 2, seed) * size;
    const a = hash(k, 3, seed) * Math.PI * 2;
    const len = (0.04 + hash(k, 4, seed) * 0.16) * size;
    const depth = 0.4 + hash(k, 5, seed) * 0.6;
    for (let t = 0; t < len; t += 0.5) {
      const x = Math.round(x0 + Math.cos(a) * t);
      const y = Math.round(y0 + Math.sin(a) * t);
      const i = (((y % size) + size) % size) * size + (((x % size) + size) % size);
      scuff[i] = Math.max(scuff[i], depth);
    }
  }
  const [gLeast, gMost] = WEAR.grime;
  const [rLeast, rMost] = WEAR.rough;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const u = x / size;
      const v = y / size;
      // dirt: three octaves of blotches, gathered toward a face's edges and corners
      const blot = 0.55 * noise(u * 4, v * 4, 4, seed) + 0.3 * noise(u * 11, v * 11, 11, seed + 1) + 0.15 * noise(u * 37, v * 37, 37, seed + 2);
      const edge = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2; // 0 in the middle of a face, 1 at its edge
      const dirt = Math.min(1, Math.max(0, (blot - 0.45) * 2.4 + Math.max(0, edge - 0.7) * 1.6));
      const s = scuff[i];
      grime[i] = Math.min(1, gMost - (gMost - gLeast) * dirt + s * 0.12);
      rough[i] = Math.min(1, rLeast + (rMost - rLeast) * Math.max(dirt, s));
    }
  }
  return { grime, rough, scuff };
}

export function wearMaps(size = WEAR.size) {
  const { grime, rough, scuff } = wearField(size);
  const n = size * size;
  const g = new Uint8Array(n * 4);
  const r = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const k = Math.round(grime[i] * 255);
    g.set([k, k, k, 255], i * 4);
    r.set([Math.round(scuff[i] * 255), Math.round(rough[i] * 255), 0, 255], i * 4);
  }
  const tex = (data) => {
    const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  };
  return { grime: tex(g), rough: tex(r) };
}
