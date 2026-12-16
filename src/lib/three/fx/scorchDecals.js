// The hull's scorch and burn decals: six of them, 4096 square (a 1024 cut
// for Low and Mid), made by scripts/scorch-decals.mjs from seeded noise, the
// site's own work (no CC0 set existed: docs/assets/scorch-decals.md). Each is
// transparent where the plate is untouched: a soot-black heart, burnt paint
// browning to its edge, a faint heat tint past it, and the variant's shape:
// a bolt's strike, a burst, a graze along the plate, a splash, a cluster of
// hits, a melt. ./hullScars.js lays them once its hit-light change (#2889)
// has landed.
//
//   SCORCH: the six names
//   scorchFile(name, level) → its path under public/ (the .lo cut at low and mid)
//   scorchFor(seed) → a name, the same for the same seed
//   loadScorch(name, level, loader) → Promise of a texture (sRGB, mipmapped)

import * as THREE from 'three';

export const SCORCH = Object.freeze(['strike', 'burst', 'graze', 'splash', 'cluster', 'melt']);

export const scorchFile = (name, level = 'high') => `textures/scorch/scorch-${SCORCH.includes(name) ? name : 'strike'}${level === 'low' || level === 'mid' ? '.lo' : ''}.webp`;

export const scorchFor = (seed) => SCORCH[Math.abs(Math.floor(Number(seed) || 0)) % SCORCH.length];

const base = () => `${import.meta.env?.BASE_URL ?? '/'}`.replace(/\/?$/, '/');

export function loadScorch(name, level = 'high', loader = new THREE.TextureLoader()) {
  return loader.loadAsync(base() + scorchFile(name, level)).then((t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  });
}
