// What the map's own sky gives a face in shade (docs/decisions/2026-12-14-one-picture-every-world.md):
// the level the space light's probe is set to (./spaceLight.js's `skyLevel`), in place of the ambient
// light's number. The sky's glow picture (planetMaps.js's 'sky-glow': the Milky Way's light, an
// equirect) is read a pixel at a time through Astra's own sky plate (lib/three/filmTone.js's ASTRA.sky:
// gain · image ^ power + floor · image, in the unit where a white face square to its star is 1), each
// row weighed by the sky it covers, and brought to the scene's unit. A sky of radiance L gives a face
// π·L, and the unit is full / π, so the level is the plate's mean times the key's full strength.
//
//   plateMean(px, w, h) → [r, g, b]: the plate's mean over the sphere (px: RGBA bytes, rows top down)
//   skyLevelOf(px, w, h, full) → [r, g, b]: the irradiance, in the scene's unit
//   shadeFloor(level, full) → the level, raised in its own colour to at least SHADE_FLOOR of the key's full
//   readSkyLevel(texture, full) → the floored level from a loaded texture's image, or null (no image, no canvas)
//
// The floor (2026-12-16, docs/decisions/2026-12-16-open-space-has-a-floor-of-light.md): the Milky Way's glow
// alone is 0.0031 of the key, so a shaded hull or rock came to about 3 of 255, black on the screen, after the
// fill went out in single-star space (2026-12-14). A shade is held at SHADE_FLOOR of the key, the sky's own
// colour and its shape kept (only its strength is raised), so a mid-grey hull's shade reads about 30 of 255
// and a rock's about 24: darker than the 47 the fill gave, so the terminator stays hard, but never a silhouette.

import { ASTRA } from '../../lib/three/filmTone';

export function plateMean(px, w, h, sky = ASTRA.sky) {
  const sum = [0, 0, 0];
  let weight = 0;
  for (let y = 0; y < h; y++) {
    const wy = Math.cos((0.5 - (y + 0.5) / h) * Math.PI);
    for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        const v = px[k + c] / 255;
        sum[c] += (sky.gain * v ** sky.power + sky.floor * v) * wy;
      }
      weight += wy;
    }
  }
  return sum.map((s) => (weight > 0 ? s / weight : 0));
}

export const SHADE_FLOOR = 0.043;
const luma = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
export function shadeFloor(level, full, floor = SHADE_FLOOR) {
  const want = floor * full;
  const has = luma(level);
  if (has >= want) return level;
  if (!(has > 0)) return [want, want, want];
  return level.map((c) => (c * want) / has);
}
export const skyLevelOf = (px, w, h, full) => plateMean(px, w, h).map((m) => m * full);

// (`floor`: false for the light from scratch, lightMode.js: the sky's own level, not raised)
export function readSkyLevel(texture, full, doc = typeof document === 'undefined' ? null : document, { floor = true } = {}) {
  const img = texture?.image;
  if (!img?.width || !doc) return null;
  try {
    const [w, h] = [64, 32];
    const canvas = doc.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, w, h);
    const level = skyLevelOf(g.getImageData(0, 0, w, h).data, w, h, full);
    return floor ? shadeFloor(level, full) : level;
  } catch {
    return null;
  }
}
