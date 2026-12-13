// Each piece's surface in the bins (./binlooks.js, ./bins.js), painted into
// its vertices as a texture would be: a drumstick browned in patches, the
// mutton marbled with fat, the fish dark along its back and silver at its
// belly in rows of scales, a prawn banded, an onion ring purple outside and
// white within, a leaf's midrib and veins lighter than its blade, the
// jaggery crystalline. The pieces are smooth and detailed enough (./binlooks
// makes them so) for colour that changes across a piece to read as a
// surface, where one flat colour read as a toy. Some swell a little with
// noise too (bumps), and the glossy ones are drawn with a clearcoat.
//
// skin(geo, maker, slot, base) → geo with a `color` attribute (linear, from
//   base, a hex colour), its organic bumps pushed out first
// GLOSSY: the makers drawn wet or waxy

import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fbm } from './foodkit';

export const GLOSSY = new Set(['tomato', 'chilli', 'brinjal', 'ice', 'prawn', 'fish', 'spoon', 'okra']);

const c = (hex) => new THREE.Color(hex);
const sm = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const n = (p, f, seed = 3, oct = 3) => fbm(p.x * f, p.y * f, p.z * f, seed, oct);

// how far each organic piece swells, and how fine (metres, per metre)
const BUMPS = {
  drumstick: [0.0006, 260],
  slab: [0.0005, 300],
  block: [0.0008, 220],
  root: [0.0004, 300],
  tblock: [0.0012, 160],
  cube: [0.0004, 380],
  peanut: [0.0003, 500],
  tomato: [0.00015, 300],
  brinjal: [0.0002, 260],
  ice: [0.0007, 260],
};

// what each maker's surface is at p, its slot's colour b (both linear)
const PAINT = {
  drumstick: (p, s, b) =>
    s === 1
      ? c(0xfaf1dc).multiplyScalar(0.9 + 0.1 * n(p, 900))
      : // (browned in patches, crisp edges catching the light)
        b.clone().lerp(b.clone().multiplyScalar(0.42), sm(0.05, 0.4, n(p, 220))).multiplyScalar(0.92 + 0.16 * n(p, 900, 7)),
  slab: (p, s, b) => {
    if (s === 1) return c(0xf6e6d8).multiplyScalar(0.92 + 0.1 * n(p, 700));
    const vein = Math.abs(Math.sin((p.x + p.z) * 700 + n(p, 260) * 6));
    return b.clone().lerp(c(0xf2d2c8), sm(0.16, 0.05, vein) * 0.85).multiplyScalar(0.9 + 0.14 * n(p, 800, 5));
  },
  fish: (p, s, b) => {
    if (s === 1) return c(0x111111);
    // (on its side: its back along −z dark, its belly silver, scales in rows)
    const belly = sm(-0.003, 0.009, p.z);
    const scale = 0.9 + 0.1 * Math.sin(p.x * 1400 + Math.sin(p.z * 1400) * 1.5);
    const tail = sm(0.028, 0.034, p.x);
    return b.clone().lerp(c(0xdfe8ee), belly).multiplyScalar(scale).lerp(b.clone().multiplyScalar(0.7), tail * 0.6);
  },
  prawn: (p, s, b) => {
    if (s === 1) return b.clone().multiplyScalar(0.8);
    const band = 0.78 + 0.22 * sm(0.2, 0.7, Math.abs(Math.sin(Math.atan2(p.z, p.x) * 6)));
    return b.clone().lerp(c(0xffd2b8), sm(0.004, 0.0, p.y - 0.002) * 0.5).multiplyScalar(band);
  },
  // (a layer of onion: its purple skin side up, white below, the colour bleeding in at its edges)
  petal: (p, s, b) => {
    // (its outside edge the purple skin, a thin line; within, white flushed pink, in rings)
    const rr = Math.hypot(p.x, p.z - 0.011);
    const skinSide = sm(0.0148, 0.0158, rr);
    const ring = 0.94 + 0.06 * Math.sin(rr * 6000);
    return c(0xfbeef4).lerp(b.clone().lerp(c(0xffffff), 0.45), sm(0.0138, 0.0152, rr) * 0.6).multiplyScalar(ring).lerp(b, skinSide);
  },
  ring: (p, s, b) => b.clone().lerp(c(0xfbf4f8), sm(0.0128, 0.0118, Math.hypot(p.x, p.z))),
  leaf: (p, s, b) => {
    // (its midrib along x, veins off it toward the tip, its edge darker)
    const mid = sm(0.0012, 0.0002, Math.abs(p.z));
    const vein = sm(0.18, 0.04, Math.abs(Math.sin((p.x - Math.abs(p.z) * 1.4) * 520)));
    return b
      .clone()
      .multiplyScalar(0.86 + 0.18 * n(p, 600))
      .lerp(b.clone().lerp(c(0xd8f0a8), 0.5), Math.max(mid, vein * 0.45));
  },
  sprig: (p, s, b) => b.clone().multiplyScalar(0.85 + 0.2 * n(p, 700)).lerp(c(0xc8e898), sm(0.0015, 0.0003, Math.abs(Math.hypot(p.x, p.z) % 0.006 - 0.003)) * 0.25),
  chilli: (p, s, b) => (s === 1 ? b.clone().multiplyScalar(0.85 + 0.15 * n(p, 900)) : b.clone().multiplyScalar(0.84 + 0.2 * n({ x: p.x * 0.3, y: p.y, z: p.z }, 900))),
  okra: (p, s, b) => (s === 1 ? b.clone().multiplyScalar(0.72) : b.clone().multiplyScalar(0.86 + 0.14 * n(p, 1200) + 0.08 * Math.cos(5 * Math.atan2(p.z, p.y - 0.0066)))),
  tomato: (p, s, b) => (s === 1 ? b.clone().multiplyScalar(0.8) : b.clone().lerp(c(0xf0a020), sm(0.006, 0.0, Math.hypot(p.x, p.z)) * sm(0.02, 0.027, p.y) * 0.4).multiplyScalar(0.94 + 0.08 * n(p, 500))),
  brinjal: (p, s, b) => (s === 1 ? b.clone().multiplyScalar(0.85 + 0.15 * n(p, 900)) : b.clone().multiplyScalar(0.9 + 0.12 * n(p, 400)).lerp(c(0xe8e0f0), sm(-0.016, -0.021, p.x) * 0.35)),
  block: (p, s, b) => b.clone().multiplyScalar(0.78 + 0.34 * Math.abs(n(p, 700, 9, 4))),
  // (rings round it where its skin creases, the cut end paler at its rim)
  root: (p, s, b) => (s === 1 ? b.clone().lerp(c(0xfff4c0), sm(0.003, 0.0, Math.hypot(p.y - 0.0046, p.z)) * 0.3) : b.clone().multiplyScalar(0.8 + 0.22 * sm(0.15, 0.6, Math.abs(Math.sin(Math.hypot(p.x, p.z) * 1100 + n(p, 400) * 2))))),
  tblock: (p, s, b) => b.clone().multiplyScalar(0.7 + 0.4 * Math.abs(Math.sin(p.z * 2600 + n(p, 300) * 4)) * (0.8 + 0.2 * n(p, 900))),
  crisp: (p, s, b) => b.clone().multiplyScalar(0.72 + 0.4 * sm(-0.3, 0.6, n(p, 700))),
  clove: (p, s, b) => b.clone().multiplyScalar(0.9 + 0.1 * Math.sin(Math.atan2(p.z, p.y) * 9)).lerp(c(0xe8c890), sm(0.006, 0.01, -p.x) * 0.5),
  peanut: (p, s, b) => b.clone().multiplyScalar(0.86 + 0.2 * n(p, 900)),
  cashew: (p, s, b) => b.clone().multiplyScalar(0.92 + 0.12 * n(p, 900)),
  cube: (p, s, b) => b.clone().multiplyScalar(0.88 + 0.16 * n(p, 700)).lerp(c(0xd89a2a), sm(0.0105, 0.012, p.y) * 0.4),
  ice: (p, s, b) => b.clone().lerp(c(0xbfe2f4), sm(0.003, 0.0, Math.abs(p.y - 0.004)) * 0.5),
  shell: (p, s, b) => (s === 1 ? c(0xfffdf6) : b.clone().multiplyScalar(0.7 + 0.35 * Math.abs(Math.sin(Math.atan2(p.z, p.x) * 40 + n(p, 300) * 3)))),
  sugarcube: (p, s, b) => b.clone().multiplyScalar(0.92 + 0.08 * n(p, 1600)),
  spoon: (p, s, b) => b.clone(),
};
const plainPaint = (p, s, b) => b.clone().multiplyScalar(0.9 + 0.14 * n(p, 900));

export function skin(geo, maker, slot, base) {
  const pos = geo.attributes.position;
  const bump = BUMPS[maker];
  if (bump && slot === 0 && geo.attributes.normal) {
    const nor = geo.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
      const d = fbm(x * bump[1], y * bump[1], z * bump[1], 11, 3) * bump[0];
      pos.setXYZ(i, x + nor.getX(i) * d, y + nor.getY(i) * d, z + nor.getZ(i) * d);
    }
    // (smooth over the bumps, but ice keeps its facets)
    if (maker === 'ice') geo.computeVertexNormals();
    else {
      geo.deleteAttribute('normal');
      geo = mergeVertices(geo, 1e-6);
      geo.computeVertexNormals();
    }
  }
  const paint = PAINT[maker] ?? plainPaint;
  const b = new THREE.Color(base);
  const out = new Float32Array(pos.count * 3);
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const k = paint(p, slot, b);
    out[i * 3] = Math.max(0, k.r);
    out[i * 3 + 1] = Math.max(0, k.g);
    out[i * 3 + 2] = Math.max(0, k.b);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(out, 3));
  return geo;
}
