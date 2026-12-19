// A mesa of the high desert round the RV’s road, shared by ./rv.js and its
// node twin (./rvNodesLand.js): a flat cap of pale sandstone over a cliff
// that steps down in ledges (each hard bed a cliff, each soft one a ledge,
// as the rock weathers back), then a long slope of soft shale and fallen
// rock to the plain, on a ragged, lobed footprint. Its colour is the beds’,
// laid level across it: pale caprock, terracotta, ochre and buff, a band of
// maroon shale, the talus paler again. (The colour multiplies the rock’s
// own scanned colour, so it is a tint, not a paint.)
//
//   mesaGeometry(r, { radius, height }) → BufferGeometry with position,
//     colour and uv; `r` a seeded random (kit.js’s rng), so a mesa is the
//     same every time

import * as THREE from 'three';

const TAU = Math.PI * 2;

// the profile from the cap’s middle out to the plain: [out, as a share of
// the radius; up, as a share of the height]; `cliff` marks a ring of a
// cliff’s face, which the weather notches
const PROFILE = [
  { at: [0, 1] },
  { at: [0.88, 1] },
  { at: [0.95, 0.99] },
  { at: [0.985, 0.95], cliff: true },
  { at: [1.0, 0.82], cliff: true },
  { at: [1.06, 0.795] },
  { at: [1.08, 0.67], cliff: true },
  { at: [1.15, 0.64] },
  { at: [1.18, 0.52], cliff: true },
  { at: [1.32, 0.43] },
  { at: [1.55, 0.25], talus: true },
  { at: [1.8, 0.1], talus: true },
  { at: [2.0, 0] },
];

// the beds, from the top down: where each begins (a share of the height)
// and its tint
const BEDS = [
  [0.97, [0.98, 0.9, 0.8]],
  [0.81, [1.04, 0.92, 0.76]],
  [0.66, [1.0, 0.68, 0.5]],
  [0.58, [1.02, 0.84, 0.6]],
  [0.5, [0.98, 0.76, 0.56]],
  [0.4, [0.84, 0.58, 0.48]],
  [0.12, [0.9, 0.74, 0.6]],
  [-1, [0.92, 0.8, 0.66]],
];
export const bedAt = (hf) => BEDS.find(([top]) => hf >= top)[1];

export function mesaGeometry(r, { radius, height }) {
  const seg = 64;
  const ph = Array.from({ length: 6 }, () => r() * TAU);
  const foot = (a) => 1 + 0.16 * Math.sin(2 * a + ph[0]) + 0.09 * Math.sin(3 * a + ph[1]) + 0.05 * Math.sin(7 * a + ph[2]);
  const rings = PROFILE.map(({ at: [f, hf], cliff, talus }) =>
    Array.from({ length: seg }, (_, i) => {
      const a = (i / seg) * TAU;
      const notch = cliff ? 0.05 * Math.sin(a * 17 + ph[3]) + 0.03 * Math.sin(a * 31 + ph[4]) + 0.015 * Math.sin(a * 53 + ph[5]) : 0;
      const rr = radius * f * foot(a) * (1 + notch + (talus ? (r() - 0.5) * 0.06 : 0));
      const y = height * hf + (talus ? (r() - 0.5) * height * 0.05 : 0);
      return [Math.cos(a) * rr, y, Math.sin(a) * rr];
    }),
  );
  const tones = PROFILE.map(({ at: [, hf] }) => bedAt(hf));
  const pos = [];
  const col = [];
  const uv = [];
  const put = (p, j, a) => {
    pos.push(...p);
    col.push(...tones[j]);
    uv.push(j <= 1 ? p[0] / 40 : (a * radius) / 40, j <= 1 ? p[2] / 40 : p[1] / 40);
  };
  for (let j = 0; j < rings.length - 1; j++)
    for (let i = 0; i < seg; i++) {
      const i2 = (i + 1) % seg;
      const a0 = (i / seg) * TAU;
      const a1 = ((i + 1) / seg) * TAU;
      if (j === 0) {
        put([0, height, 0], 0, a0);
        put(rings[1][i2], 1, a1);
        put(rings[1][i], 1, a0);
        continue;
      }
      const A = rings[j][i];
      const B = rings[j][i2];
      const C = rings[j + 1][i2];
      const D = rings[j + 1][i];
      put(A, j, a0);
      put(B, j, a1);
      put(C, j + 1, a1);
      put(A, j, a0);
      put(C, j + 1, a1);
      put(D, j + 1, a0);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
