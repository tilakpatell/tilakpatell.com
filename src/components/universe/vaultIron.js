// The Vault's iron, as maps: one forged plate of a hoop, tiling round it.
// A plate runs along u (round the hoop) and v goes round the band's
// section. At each end of a plate a seam, a dark gap between it and the
// next, and beside the seam a collar, a raised strap across the band with
// three rivets in it. Between the collars the iron is hammered (a slow
// swell), pitted (small cells, rust in them) and scuffed along its length.
// Its colour is iron's, dark and a little warm, sooty by the seams; where it
// is worn it shines, where it is pitted or rusted it does not.
//
// A surface built in code, so its maps are made in code (lib/texture.js):
// colour, normal and roughness, a plate four times as long as it is round,
// 512 × 128 by default and half that on a small device. Made once a size.
//
// ironAt(u, v) → { r, g, b (0 … 255), h, rough (0 … 1) }: pure, tested
// ironMaps(width) → { color, normal, rough }: three's textures, tiling in u and v

import * as THREE from 'three';
import { heightToNormal, tileCells, tileFbm } from '../../lib/texture';

const SEAM = 0.012; // half the gap between two plates, of a plate's length
const COLLAR = [0.03, 0.085]; // where a collar stands, from a plate's end
const RIVETS = 3; // across a collar
const swell = tileFbm(71, { base: 3, octaves: 4 });
const fine = tileFbm(72, { base: 24, octaves: 3 });
const pits = tileCells(73, 26);
const wear = tileFbm(74, { base: 5, octaves: 4, gain: 0.55 });

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function ironAt(u, v) {
  // how far from the nearer end of the plate
  const end = Math.min(u, 1 - u);
  const seam = 1 - smooth(SEAM * 0.6, SEAM, end);
  const collar = smooth(COLLAR[0] - 0.006, COLLAR[0], end) * (1 - smooth(COLLAR[1], COLLAR[1] + 0.006, end));
  // a rivet: a dome in the middle of the collar, RIVETS of them round the band (a plate is four times as long as it is round)
  const cu = (end - (COLLAR[0] + COLLAR[1]) / 2) * 4;
  const cv = ((v * RIVETS) % 1) - 0.5;
  const rd = Math.hypot(cu * RIVETS, cv);
  const rivet = collar * Math.max(0, 1 - (rd / 0.3) ** 2);
  const pit = pits(u, v);
  const hole = (1 - smooth(0.05, 0.22, pit.near)) * smooth(0.45, 0.7, wear(u, v));
  const scuff = smooth(0.62, 0.8, wear(u * 1 + 0.37, v + 0.21)) * (0.5 + 0.5 * Math.sin(v * 180 + fine(u, v) * 9));
  const h = 0.42 + 0.16 * swell(u, v) + 0.03 * fine(u, v) + 0.2 * collar + 0.16 * Math.sqrt(rivet) - 0.4 * seam - 0.14 * hole;
  // iron: dark and a little warm; soot by the seam, rust in the pits, bare metal where it is scuffed
  const soot = 1 - 0.55 * Math.max(seam, smooth(0.0, 0.05, COLLAR[0] - end) * 0.5);
  const tone = (0.2 + 0.07 * swell(u, v) + 0.1 * scuff) * soot;
  const rust = hole * 0.75;
  return {
    r: 255 * (tone * (1 + 0.1 * (1 - rust)) + 0.16 * rust),
    g: 255 * (tone * 0.94 + 0.06 * rust),
    b: 255 * (tone * 0.88 + 0.015 * rust),
    h: Math.min(1, Math.max(0, h)),
    rough: Math.min(1, Math.max(0.18, 0.5 + 0.16 * fine(u, v) + 0.32 * hole + 0.25 * seam - 0.26 * scuff - 0.1 * Math.sqrt(rivet))),
  };
}

const made = new Map();
export function ironMaps(width = 512) {
  if (made.has(width)) return clones(made.get(width));
  const w = width;
  const h = width / 4;
  const color = new Uint8ClampedArray(w * h * 4);
  const height = new Uint8ClampedArray(w * h * 4);
  const rough = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const s = ironAt(x / w, y / h);
      const i = (y * w + x) * 4;
      color[i] = s.r;
      color[i + 1] = s.g;
      color[i + 2] = s.b;
      color[i + 3] = 255;
      height[i] = s.h * 255;
      rough[i] = 255;
      rough[i + 1] = s.rough * 255; // (green, where a standard material reads it)
      rough[i + 3] = 255;
    }
  const tex = (data, colour) => {
    const t = new THREE.DataTexture(new Uint8Array(data.buffer), w, h, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    if (colour) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  const maps = { color: tex(color, true), normal: tex(heightToNormal(height, w, h, 3.2), false), rough: tex(rough, false) };
  made.set(width, maps);
  return clones(maps);
}
// (a caller's own copies, sharing the pictures: it sets its own repeat and lets its own go)
const clones = (maps) => Object.fromEntries(Object.entries(maps).map(([k, t]) => [k, t.clone()]));
