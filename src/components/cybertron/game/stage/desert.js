// What the desert outside Jasper is made of: a mesa as rings of rock from
// its foot to its cap, cut by gullies and stepping back in ledges; places
// for the small things that lie about (rocks at the mesas' feet, sagebrush
// across the flats), kept off the road and out of everything solid; the
// rock and the bush themselves, to be drawn many times in one draw each;
// and the poles that carry a line along the road.
//
//   mesa(s, seed, { segs }) → geometry (position, normal, uv in 46 m tiles, colour: the strata)
//   scatter(area, { rocks, bushes, seed }) → { rocks: [[x, z, size, turn]], bushes: […] }
//   rockGeometry(seed), bushGeometry(seed) → one of each, a metre across
//   wash(x, z) → 0…1, how pale the sand is there
//   poleLine({ z, x0, x1, step, wires }) → parts (seeded for the plated steel)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hash, slab, tube } from './common';
import { creased } from '../../../../lib/three/grain';

const TILE = 46; // metres of rock a repeat of the scan covers

// the cliff's profile: [how far up (0…1), radius (× the mesa's own)]. The
// foot is the circle the rules stop you at; a ledge is two rows close together
const PROFILE = [
  [0, 1.04],
  [0.05, 1.0],
  [0.24, 0.97],
  [0.26, 0.93],
  [0.5, 0.91],
  [0.52, 0.86],
  [0.76, 0.84],
  [0.78, 0.8],
  [0.94, 0.78],
  [0.96, 0.8],
  [1, 0.77],
];

// how far the wall stands in or out at angle a, h of the way up: slow
// swells, and a few gullies cut deeper the higher they are
function wall(a, h, seed) {
  const swell = 0.045 * Math.sin(a * 3 + seed * 11) + 0.03 * Math.sin(a * 7 + seed * 5) + 0.02 * Math.sin(a * 13 + seed * 3);
  const gully = Math.max(0, Math.sin(a * (4 + Math.floor(seed * 4)) + seed * 17)) ** 8;
  return { k: 1 + swell * (0.35 + 0.65 * h) - gully * (0.03 + 0.09 * h), gully };
}

export function mesa(s, seed = 0, { segs = 28 } = {}) {
  const H = s.top;
  // (a butte, taller than it is wide, narrows more toward its cap)
  const taper = Math.min(1, H / (s.r * 3.2)) * 0.28;
  const around = Math.max(1, Math.round((Math.PI * 2 * s.r) / TILE));
  const pos = [];
  const uv = [];
  const col = [];
  const idx = [];
  const rows = PROFILE.length;
  for (let j = 0; j < rows; j++) {
    const [h, pr] = PROFILE[j];
    // the strata: each band its own shade, the cap pale, the foot dusty
    const band = 0.8 + 0.2 * hash(seed * 31 + Math.floor(j / 2) * 3.7) + (j >= rows - 3 ? 0.06 : 0);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const w = wall(a % (Math.PI * 2), h, seed);
      const r = s.r * pr * (1 - taper * h) * w.k;
      pos.push(s.x + Math.cos(a) * r, h * H, s.z + Math.sin(a) * r);
      uv.push((i / segs) * around, (h * H) / TILE);
      const c = Math.min(1, band * (1 - 0.35 * w.gully * h));
      col.push(c, c * 0.97, c * 0.94);
    }
  }
  for (let j = 0; j < rows - 1; j++)
    for (let i = 0; i < segs; i++) {
      const a = j * (segs + 1) + i;
      const b = a + segs + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  // the cap: a fan from its middle, a little domed
  const top = (rows - 1) * (segs + 1);
  const mid = pos.length / 3;
  pos.push(s.x, H + Math.min(3, s.r * 0.04), s.z);
  uv.push(0, 0);
  col.push(1, 0.97, 0.94);
  const cap = pos.length / 3;
  for (let i = 0; i <= segs; i++) {
    pos.push(pos[(top + i) * 3], H, pos[(top + i) * 3 + 2]);
    uv.push((pos[(top + i) * 3] - s.x) / TILE, (pos[(top + i) * 3 + 2] - s.z) / TILE);
    col.push(0.98, 0.95, 0.92);
  }
  for (let i = 0; i < segs; i++) idx.push(mid, cap + i + 1, cap + i);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const rng = (seed) => {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9) >>> 0) / 4294967296);
};

// is (x, z) clear of the road, every solid (by `gap` metres) and each of
// `keep` ([x, z, r])?
export function clearOf(area, x, z, gap = 1, keep = []) {
  const road = area.stage?.road;
  if (road && Math.abs(z - road.z) < road.half + 2.5) return false;
  for (const s of area.solids ?? []) {
    if (s.kind === 'circle') {
      if (Math.hypot(x - s.x, z - s.z) < s.r * 1.06 + gap) return false;
    } else {
      const c = Math.cos(s.yaw ?? 0);
      const sn = Math.sin(s.yaw ?? 0);
      const lx = (x - s.x) * c - (z - s.z) * sn;
      const lz = (x - s.x) * sn + (z - s.z) * c;
      if (Math.abs(lx) < s.hw + gap && Math.abs(lz) < s.hd + gap) return false;
    }
  }
  return !keep.some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < kr);
}

// Where the small things lie: rocks mostly fallen at the mesas' feet, a
// few out on the flats; sagebrush across the flats in drifts. Each
// [x, z, size, turn], the same for the same seed.
export function scatter(area, { rocks = 240, bushes = 320, seed = 5, keep = [], reach = 640 } = {}) {
  const rand = rng(seed);
  const out = { rocks: [], bushes: [] };
  const feet = (area.solids ?? []).filter((s) => s.kind === 'circle');
  for (let tries = 0; out.rocks.length < rocks && tries < rocks * 20; tries++) {
    let x;
    let z;
    if (feet.length && rand() < 0.7) {
      const m = feet[Math.floor(rand() * feet.length)];
      const a = rand() * Math.PI * 2;
      const d = m.r * 1.06 + 1.5 + rand() ** 2 * 16;
      x = m.x + Math.cos(a) * d;
      z = m.z + Math.sin(a) * d;
    } else {
      x = (rand() - 0.5) * 2 * reach;
      z = (rand() - 0.5) * 2 * reach;
    }
    if (clearOf(area, x, z, 1.2, keep)) out.rocks.push([x, z, 0.6 + rand() ** 2 * 1.6, rand() * Math.PI * 2]);
  }
  for (let tries = 0; out.bushes.length < bushes && tries < bushes * 20; tries++) {
    const x = (rand() - 0.5) * 2 * reach;
    const z = (rand() - 0.5) * 2 * reach;
    // (in drifts: thick where two slow waves agree, bare where they don't)
    const drift = 0.5 + 0.5 * Math.sin(x * 0.011 + 1.3) * Math.cos(z * 0.013 - 0.4);
    if (rand() > 0.25 + 0.75 * drift) continue;
    if (clearOf(area, x, z, 1, keep)) out.bushes.push([x, z, 0.6 + rand() * 0.9, rand() * Math.PI * 2]);
  }
  return out;
}

// One rock, a metre across: an icosahedron knocked about, shaded round (a
// stone the wind has worn, not one cut)
export function rockGeometry(seed = 1) {
  // faceted: twenty faces, for the hundreds strewn (the test holds a rock to 60 triangles); its normals smoothed below
  const g = new THREE.IcosahedronGeometry(0.5, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    // (the same corner moves the same way whichever face it's on)
    const key = Math.round(p.getX(i) * 91) + Math.round(p.getY(i) * 57) * 13 + Math.round(p.getZ(i) * 37) * 29;
    const k = 0.72 + 0.56 * hash(key * 0.37 + seed);
    p.setXYZ(i, p.getX(i) * k, Math.max(-0.18, p.getY(i) * k * 0.8), p.getZ(i) * k);
  }
  g.translate(0, 0.18, 0);
  // (every corner's faces share one normal, the UVs the scan needs kept)
  return creased(g, Math.PI);
}

// One sagebrush, a metre across: three low clumps grown together, dark at
// the root and pale at the tips (its colour, for a material that reads it)
export function bushGeometry(seed = 2) {
  const lobes = [0, 1, 2].map((j) => {
    const g = rockGeometry(seed + j * 3.1);
    const s = 0.55 + 0.25 * hash(seed + j);
    g.scale(s, s * 1.15, s);
    g.translate((hash(seed * 3 + j) - 0.5) * 0.5, 0, (hash(seed * 5 + j) - 0.5) * 0.5);
    return g;
  });
  const g = mergeGeometries(lobes);
  lobes.forEach((l) => l.dispose());
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const k = 0.45 + 0.75 * Math.min(1, Math.max(0, p.getY(i) / 0.5));
    col.set([k, k, k], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// How washed the sand is at (x, z), 0…1: slow patches half a kilometre
// across and more, none of them in rows (the scan's tiles would march to
// the horizon); slow enough that a ground cut every 80 m carries them
// without creasing
export function wash(x, z) {
  const at = (px, pz, size, seed) => {
    const gx = px / size;
    const gz = pz / size;
    const ix = Math.floor(gx);
    const iz = Math.floor(gz);
    const fx = gx - ix;
    const fz = gz - iz;
    const sx = fx * fx * (3 - 2 * fx);
    const sz = fz * fz * (3 - 2 * fz);
    const h = (a, b) => hash(a * 12.9898 + b * 78.233 + seed);
    return (h(ix, iz) * (1 - sx) + h(ix + 1, iz) * sx) * (1 - sz) + (h(ix, iz + 1) * (1 - sx) + h(ix + 1, iz + 1) * sx) * sz;
  };
  return 0.6 * at(x, z, 460, 1.7) + 0.4 * at(x + 90, z - 40, 900, 4.3);
}

// Poles along the road at z, every `step` metres from x0 to x1: a pole, a
// crossarm, and (with `wires`) three lines from each to the next, sagging
export function poleLine({ z, x0, x1, step = 60, wires = true, height = 9.6 } = {}) {
  const parts = [];
  let last = null;
  for (let x = x0; x <= x1; x += step) {
    parts.push(tube([x, 0, z], [x, height, z], 0.22, 6, 0.12));
    parts.push(slab(x, z, 0.12, 1.3, height - 1.1, height - 0.85, 0, 0.14));
    if (wires && last != null)
      for (const dz of [-1.1, 0, 1.1]) {
        const y = height - 0.8;
        const mid = [(last + x) / 2, y - 0.9, z + dz];
        parts.push(tube([last, y, z + dz], mid, 0.05, 3, 0.02), tube(mid, [x, y, z + dz], 0.05, 3, 0.02));
      }
    last = x;
  }
  return parts;
}
