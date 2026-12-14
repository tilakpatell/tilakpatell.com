// The house finish for what the site builds in code (the house style:
// docs/decisions/2026-12-06-the-house-style.md). A shape made of a few
// flat faces in one flat colour reads as a stand-in, not a thing; the same
// shape with a soft edge where it turns, a round silhouette where it’s
// round, and a grain in its surface (stone’s pits, bark’s furrows, a
// leaf’s cells, a metal’s scratches) that catches the light and breaks up
// its shine reads as the thing. These are the pieces that do it, for any
// material on either renderer: they set three’s own maps and attributes,
// no shader of their own, so a node material takes them as a classic one
// does.
//
//   GRAINS                         the kinds of surface, by name
//   grainMaps(kind) → { normal, rough }   a tiling normal map and a roughness
//     map (green, a multiplier about 1) for the kind, made once a page
//   grain(material, kind, { repeat, strength }) → material: the kind’s
//     maps on it, where it has none of its own (on every tier)
//   creased(geometry, angle) → the geometry shaded smooth where its faces meet
//     at less than `angle` and sharp where they turn harder (a box keeps its
//     edges, a cylinder rounds); flat shading’s replacement
//   rounded(geometry) → a polyhedron’s faces sharing their corners, shaded round
//   lumpy(radius, { detail, seed, amount, squash }) → a soft, uneven lump (a
//     bush’s crown, a pebble, a cloud of leaves) where an icosahedron of
//     twenty faces stood, with UVs for a grain
//
// The maps are small (128 square, mipmapped, about 0.1 MB of texture memory
// for both) and made on the first ask for their kind.

import * as THREE from 'three';
import { mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { heightToNormal, rng, tileCells, tileFbm } from '../texture';

// where a face turns harder than this from its neighbour, the edge stays sharp
export const CREASE = Math.PI / 5;

const SIZE = 128;
const TAU = Math.PI * 2;

// Each kind: its height (0…1, tiling over 0…1 in u and v), how hard its
// relief is, and its roughness as a multiplier of the material’s own.
export const GRAINS = {
  // pits and a few cracks between them
  stone: () => {
    const f = tileFbm(11, { base: 4, octaves: 5, gain: 0.52 });
    const c = tileCells(12, 7);
    return { strength: 2.4, at: (u, v) => { const h = f(u, v) * 0.8 - (1 - Math.min(1, c(u, v).edge * 9)) * 0.25; return { h, rough: 0.86 + h * 0.18 }; } };
  },
  // furrows that run up the trunk, wavering
  bark: () => {
    const f = tileFbm(21, { base: 4, octaves: 4 });
    const r = tileFbm(22, { base: 8, octaves: 3, ridged: true });
    return { strength: 3, at: (u, v) => { const s = 0.5 + 0.5 * Math.sin(TAU * (9 * u + 1.6 * f(u, v))); const h = s * 0.6 + r(u, v) * 0.4; return { h, rough: 0.9 + (1 - h) * 0.12 }; } };
  },
  // a crowd of leaves: cells, each domed, darker and rougher between
  leaf: () => {
    const c = tileCells(31, 14);
    const f = tileFbm(32, { base: 8, octaves: 3 });
    return { strength: 2.6, at: (u, v) => { const { near, edge } = c(u, v); const h = (1 - near) * 0.7 + Math.min(1, edge * 4) * 0.2 + f(u, v) * 0.1; return { h, rough: 0.7 + (1 - h) * 0.3 }; } };
  },
  // a wall’s render or a painted board: soft, low
  plaster: () => {
    const f = tileFbm(41, { base: 6, octaves: 5, gain: 0.55 });
    const g = rng(42);
    const fine = new Float32Array(SIZE * SIZE).map(() => g());
    return { strength: 1.1, at: (u, v) => { const n = fine[(Math.floor(v * SIZE) % SIZE) * SIZE + (Math.floor(u * SIZE) % SIZE)]; const h = f(u, v) * 0.85 + n * 0.15; return { h, rough: 0.9 + h * 0.15 }; } };
  },
  // fine scratches one way and smudges: it shines in patches
  metal: () => {
    const f = tileFbm(51, { base: 3, octaves: 4 });
    const w = tileFbm(52, { base: 16, octaves: 2 });
    return { strength: 0.6, at: (u, v) => { const s = 0.5 + 0.5 * Math.sin(TAU * (32 * v + 2 * w(u, v))); const h = s * 0.3 + f(u, v) * 0.7; return { h, rough: 0.72 + f(u, v) * 0.5 }; } };
  },
  // a weave
  cloth: () => {
    const f = tileFbm(61, { base: 4, octaves: 3 });
    return { strength: 1.4, at: (u, v) => { const a = Math.sin(TAU * 24 * u); const b = Math.sin(TAU * 24 * v); const h = 0.5 + 0.22 * (a * (b > 0 ? 1 : -1)) + f(u, v) * 0.28; return { h, rough: 0.92 + f(u, v) * 0.1 }; } };
  },
  // earth and sand: grit and pebbles
  ground: () => {
    const f = tileFbm(71, { base: 8, octaves: 4 });
    const c = tileCells(72, 18);
    return { strength: 2.2, at: (u, v) => { const h = f(u, v) * 0.6 + (1 - c(u, v).near) * 0.4; return { h, rough: 0.9 + h * 0.12 }; } };
  },
  // ice and glassy crystal: soft swells, a few fine cracks, polished
  ice: () => {
    const f = tileFbm(81, { base: 3, octaves: 4 });
    const c = tileCells(82, 5);
    return { strength: 0.9, at: (u, v) => { const crack = 1 - Math.min(1, c(u, v).edge * 14); const h = f(u, v) * 0.8 - crack * 0.2; return { h, rough: 0.6 + crack * 0.8 + f(u, v) * 0.3 }; } };
  },
};

const made = new Map();

function dataTexture(data, colour = false) {
  const t = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

// the kind’s two maps, made once a page
export function grainMaps(kind) {
  if (!GRAINS[kind]) throw new Error(`grain: no kind "${kind}" (${Object.keys(GRAINS).join(', ')})`);
  if (made.has(kind)) return made.get(kind);
  const { at, strength } = GRAINS[kind]();
  const height = new Uint8ClampedArray(SIZE * SIZE * 4);
  const rough = new Uint8ClampedArray(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const s = at(x / SIZE, y / SIZE);
      const i = (y * SIZE + x) * 4;
      height[i] = Math.max(0, Math.min(1, s.h)) * 255;
      // roughness in green, where a standard material reads it, as a multiplier
      // of the material’s own (so 1 is ‘as set’)
      rough[i] = 255;
      rough[i + 1] = Math.max(0, Math.min(1, s.rough)) * 255;
      rough[i + 3] = 255;
    }
  const maps = { normal: dataTexture(heightToNormal(height, SIZE, SIZE, strength)), rough: dataTexture(rough) };
  maps.normal.name = `grain-${kind}-normal`;
  maps.rough.name = `grain-${kind}-rough`;
  made.set(kind, maps);
  return maps;
}

// a copy of a map at its own repeat, sharing the image (one upload for all)
function repeated(t, repeat) {
  const r = Array.isArray(repeat) ? repeat : [repeat, repeat];
  if (r[0] === 1 && r[1] === 1) return t;
  const c = t.clone();
  c.repeat.set(r[0], r[1]);
  return c;
}

// The kind’s grain on a material, where it has no map of its own there: a
// modelled thing keeps its maps, a code-built one takes these. `repeat`: how
// many times across its UVs (a primitive’s UVs run 0…1 over its whole
// surface, so a big shape wants more); `strength`: the relief’s scale.
// On every tier: two small maps shared by all that wear the kind, a normal
// and a roughness sample a pixel.
export function grain(material, kind, { repeat = 2, strength = 1 } = {}) {
  const maps = grainMaps(kind);
  if ('normalMap' in material && !material.normalMap) {
    material.normalMap = repeated(maps.normal, repeat);
    material.normalScale = new THREE.Vector2(strength, strength);
  }
  if ('roughnessMap' in material && !material.roughnessMap) material.roughnessMap = repeated(maps.rough, repeat);
  material.flatShading = false;
  material.userData.grain = kind;
  material.needsUpdate = true;
  return material;
}

// Flat shading’s replacement: smooth across a gentle turn, sharp at a hard
// one (a box keeps its corners, a cylinder’s side goes round, a rock keeps
// its broken edges and loses its facets). Returns a new geometry.
export function creased(geometry, angle = CREASE) {
  const out = toCreasedNormals(geometry, angle);
  if (out !== geometry) geometry.dispose();
  return out;
}

// A polyhedron’s faces sharing their corners, shaded round (its UVs go:
// they’d split every corner on their seams; lumpy gives them back).
export function rounded(geometry) {
  geometry.deleteAttribute('normal');
  geometry.deleteAttribute('uv');
  const out = mergeVertices(geometry, 1e-4);
  if (out !== geometry) geometry.dispose();
  out.computeVertexNormals();
  return out;
}

// value noise in 3D from a seed, smooth, -1…1: lumps that are the same on
// every face that shares a point
function noise3(seed) {
  const r = rng(seed);
  const P = 32;
  const lat = new Float32Array(P * P * P).map(() => r() * 2 - 1);
  const at = (x, y, z) => lat[(((z % P) + P) % P) * P * P + (((y % P) + P) % P) * P + (((x % P) + P) % P)];
  const ease = (t) => t * t * (3 - 2 * t);
  return (x, y, z) => {
    const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z);
    const fx = ease(x - x0), fy = ease(y - y0), fz = ease(z - z0);
    let s = 0;
    for (let k = 0; k < 8; k++) {
      const dx = k & 1, dy = (k >> 1) & 1, dz = (k >> 2) & 1;
      s += at(x0 + dx, y0 + dy, z0 + dz) * (dx ? fx : 1 - fx) * (dy ? fy : 1 - fy) * (dz ? fz : 1 - fz);
    }
    return s;
  };
}

// A soft, uneven lump `radius` across where a twenty-faced icosahedron
// stood: an icosphere of `detail` steps (2: 180 faces, 3: 320) pushed in
// and out by two scales of noise, shaded round, with UVs about it (u round,
// v up) for a grain.
export function lumpy(radius = 1, { detail = 3, seed = 1, amount = 0.16, squash = [1, 1, 1] } = {}) {
  const g = rounded(new THREE.IcosahedronGeometry(1, detail));
  const n = noise3(seed);
  const pos = g.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const k = 1 + amount * (n(v.x * 1.6 + 7, v.y * 1.6 + 7, v.z * 1.6 + 7) * 0.75 + n(v.x * 4 + 19, v.y * 4 + 19, v.z * 4 + 19) * 0.25);
    uv[i * 2] = 0.5 + Math.atan2(v.z, v.x) / TAU;
    uv[i * 2 + 1] = 0.5 + Math.asin(Math.max(-1, Math.min(1, v.y))) / Math.PI;
    pos.setXYZ(i, v.x * k * radius * squash[0], v.y * k * radius * squash[1], v.z * k * radius * squash[2]);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
