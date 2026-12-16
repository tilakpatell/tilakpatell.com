// How each path turns light into a picture, so the bench shows each as the
// visitor sees it: the one picture's film (lib/three/filmTone.js), the map's
// film after its own exposure (universe/post.js's MAP_FILM), the galaxy's
// shoulder (post.js's `shoulder`), three's ACES (the previews). Pure.
//
// TONES: { film, 'map-film', shoulder, aces }: x (linear, after the exposure) → 0 … 1, a channel or a colour
// encode(v) → the sRGB curve
// pictureOf(img, { tone, exposure }) → Uint8 RGB (sRGB), the picture the path shows

import { film } from '../../src/lib/three/filmTone.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
export const encode = (x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);

// three's ACESFilmicToneMapping (tonemapping_pars_fragment: the input matrix, RRT and ODT fit, the output
// matrix, after its own exposure / 0.6)
const ACES_IN = [0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777];
const ACES_OUT = [1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602];
const mat = (m, [r, g, b]) => [m[0] * r + m[3] * g + m[6] * b, m[1] * r + m[4] * g + m[7] * b, m[2] * r + m[5] * g + m[8] * b];
function aces(c) {
  let v = mat(ACES_IN, c.map((x) => x / 0.6));
  v = v.map((x) => (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081));
  return mat(ACES_OUT, v).map(clamp01);
}
function shoulder(c) {
  const peak = Math.max(...c);
  if (peak < 0.8) return c.map(clamp01);
  const top = 1 - 0.04 / (peak - 0.6);
  const k = top / peak;
  const t = 1 - 1 / (0.15 * (peak - top) + 1);
  return c.map((x) => clamp01(x * k * (1 - t) + top * t));
}

export const TONES = {
  film: (c) => c.map((x) => film(Math.max(0, x))),
  'map-film': (c) => c.map((x) => film(Math.max(0, x))),
  shoulder,
  aces,
};

export function pictureOf(img, { tone = 'film', exposure = 1 } = {}) {
  const n = img.width * img.height;
  const out = Buffer.alloc(n * 3);
  const fn = TONES[tone] ?? TONES.film;
  for (let i = 0; i < n; i++) {
    const c = fn([img.rgb[i * 3] * exposure, img.rgb[i * 3 + 1] * exposure, img.rgb[i * 3 + 2] * exposure]);
    for (let k = 0; k < 3; k++) out[i * 3 + k] = Math.round(255 * clamp01(encode(c[k])));
  }
  return out;
}
