// A city building's windows lit from inside. The generated buildings (lib/land/flight/cityModels.js) come with
// colour, normal, roughness and metalness and no emission, so their glass is dark at night, when a city is its
// windows. This makes the model the emission map it lacks, once, from its own maps: light where they say glass
// is (dark in colour and smooth; soot is dark and rough, pale cladding is neither), a patch of glass at a time,
// a share of patches lit, most warm and a few cool, each at its own strength. It is a plain emissive map on the
// model's own material, in true HDR by its intensity, so the film chain's bloom takes it, nothing is added by
// hand, and no shader is patched (it draws the same on either renderer).
//
//   GLOW → the numbers
//   windowLight(colour, rough, w, h, { share, seed }) → Uint8ClampedArray, RGBA: the emission, from the two maps' pixels
//   litWindows(material, { share, gain, seed }) → the material, with its emission map where its maps could be read
//   weatherDown(geometry, material) → the building's levels: clean at its crown, darker and browner by the level
//     to its foot (the owner, 2026-12-16: "not weathered in top but as the planets layers go down it gets worse"),
//     as vertex colours over its own maps, from each vertex's height in the model's 100 m

import * as THREE from 'three';

export const GLOW = Object.freeze({ size: 1024, cell: 6, share: 0.46, gain: 5, dark: [53, 94], smooth: [82, 148] });

const hash = (x, y, seed) => {
  let h = Math.imul(x, 0x27d4eb2f) ^ Math.imul(y, 0x165667b1) ^ Math.imul(seed, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};
const ramp = (lo, hi, v) => Math.min(1, Math.max(0, (v - lo) / (hi - lo)));

// the emission's pixels from the colour map's and the roughness map's (glTF's: roughness in green), both w × h RGBA,
// as the maps hold them (the colour's bytes are sRGB: `dark` is 0.035 to 0.11 of linear light)
export function windowLight(colour, rough, w, h, { share = GLOW.share, seed = 1 } = {}) {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      out[i + 3] = 255;
      const luma = 0.2126 * colour[i] + 0.7152 * colour[i + 1] + 0.0722 * colour[i + 2];
      const glass = (1 - ramp(GLOW.dark[0], GLOW.dark[1], luma)) * (1 - ramp(GLOW.smooth[0], GLOW.smooth[1], rough ? rough[i + 1] : 0));
      if (glass <= 0) continue;
      const cx = Math.floor(x / GLOW.cell), cy = Math.floor(y / GLOW.cell);
      if (hash(cx, cy, seed) >= share) continue;
      const cool = hash(cy, cx, seed + 3) > 0.82;
      const k = 255 * glass * (0.45 + 0.55 * hash(cx + 7, cy + 13, seed + 5));
      out[i] = (cool ? 0.72 : 1) * k;
      out[i + 1] = (cool ? 0.85 : 0.63) * k;
      out[i + 2] = (cool ? 1 : 0.32) * k;
    }
  return out;
}

// a map's pixels at w × h, or null where it cannot be read (no canvas, as on a server, or a compressed map)
function pixelsOf(texture, w, h) {
  const image = texture?.image;
  if (!image || typeof document === 'undefined') return null;
  try {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(image, 0, 0, w, h);
    return g.getImageData(0, 0, w, h).data;
  } catch {
    return null;
  }
}

export function litWindows(material, { share = GLOW.share, gain = GLOW.gain, seed = 1 } = {}) {
  if (!material?.map || material.emissiveMap) return material;
  const w = Math.min(GLOW.size, material.map.image?.width ?? 0), h = Math.min(GLOW.size, material.map.image?.height ?? 0);
  const colour = w && h ? pixelsOf(material.map, w, h) : null;
  if (!colour) return material;
  const light = windowLight(colour, pixelsOf(material.roughnessMap, w, h), w, h, { share, seed });
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d').putImageData(new ImageData(light, w, h), 0, 0);
  const map = new THREE.CanvasTexture(c);
  // (laid as the colour map is: its channel, its transform, its wrap; a bitmap is drawn as it came, never flipped)
  const from = material.map;
  map.colorSpace = THREE.SRGBColorSpace;
  map.flipY = typeof ImageBitmap !== 'undefined' && from.image instanceof ImageBitmap ? false : from.flipY;
  map.channel = from.channel;
  map.wrapS = from.wrapS;
  map.wrapT = from.wrapT;
  map.offset.copy(from.offset);
  map.repeat.copy(from.repeat);
  map.center.copy(from.center);
  map.rotation = from.rotation;
  map.anisotropy = from.anisotropy;
  material.emissiveMap = map;
  material.emissive = new THREE.Color(1, 1, 1);
  material.emissiveIntensity = gain;
  material.needsUpdate = true;
  return material;
}

// the grime at a building's foot (what its colour is multiplied by there), and where up it the wall is clean
export const GRIME = Object.freeze({ foot: [0.34, 0.29, 0.26], clean: 0.82, tall: 100 });

export function weatherDown(geometry, material) {
  const p = geometry.attributes.position;
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.max(0, p.getY(i) / (GRIME.tall * GRIME.clean)));
    // (slow near the crown, quick toward the foot: the lower levels take the soot)
    const k = t * t * (3 - 2 * t);
    for (let j = 0; j < 3; j++) c[i * 3 + j] = GRIME.foot[j] + (1 - GRIME.foot[j]) * k;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(c, 3));
  material.vertexColors = true;
  material.needsUpdate = true;
  return geometry;
}
