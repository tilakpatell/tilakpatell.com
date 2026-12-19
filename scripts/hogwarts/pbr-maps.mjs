// Paints a tangent-space normal map and a packed ORM map (R = cavity/AO,
// G = roughness, B = metallic) from a material's albedo, the same way every
// run: multi-scale Scharr gradients of the albedo's luminance for the normal
// (+Y, OpenGL), a difference of blurs for the cavity, and the class's ranges
// (pbr-classes.mjs) for roughness and metal. Both come out as linear data.
//
//   decode(buf, size) -> { w, h, rgba }                      albedo, fitted inside size
//   normalMap(img, cls) -> { w, h, rgb }                     RGB bytes, flat = 128,128,255
//   ormMap(img, cls) -> { w, h, rgb }                        RGB bytes
//   flatNormal() / constOrm(ao, rough, metal) -> { w, h, rgb }   4 x 4 maps for a material with no albedo
//   encode(map, quality) -> Buffer                           lossy WebP

import sharp from 'sharp';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const SLOPE = 0.55;
const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));

export async function decode(buf, size) {
  const img = sharp(buf, { failOn: "none" });
  const meta = await img.metadata();
  const fit = Math.min(1, size / Math.max(meta.width, meta.height));
  const w = Math.max(4, Math.round(meta.width * fit)), h = Math.max(4, Math.round(meta.height * fit));
  const out = await img.resize(w, h, { fit: 'fill', kernel: 'lanczos3' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { w, h, rgba: out.data };
}

// A box blur run three times (a good Gaussian), in time that does not grow with the radius.
function boxPass(src, dst, w, h, r, horizontal) {
  const len = horizontal ? w : h, lines = horizontal ? h : w, step = horizontal ? 1 : w, jump = horizontal ? w : 1;
  const inv = 1 / (2 * r + 1);
  for (let l = 0; l < lines; l++) {
    const base = l * jump;
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += src[base + clamp(k, 0, len - 1) * step];
    for (let i = 0; i < len; i++) {
      dst[base + i * step] = sum * inv;
      sum += src[base + Math.min(len - 1, i + r + 1) * step] - src[base + Math.max(0, i - r) * step];
    }
  }
}

export function blur(src, w, h, sigma) {
  if (sigma < 0.45) return src;
  const r = Math.max(1, Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2));
  const x = new Float32Array(src.length), y = new Float32Array(src.length);
  let cur = src;
  for (let n = 0; n < 3; n++) {
    boxPass(cur, x, w, h, r, true);
    boxPass(x, y, w, h, r, false);
    cur = y;
  }
  return y;
}

// Luminance 0..1; a see-through texel (a leaf's edge) takes the picture's mean so it makes no ridge.
function luminance({ w, h, rgba }) {
  const lum = new Float32Array(w * h);
  let sum = 0, n = 0;
  for (let i = 0; i < w * h; i++) {
    lum[i] = (0.2126 * rgba[i * 4] + 0.7152 * rgba[i * 4 + 1] + 0.0722 * rgba[i * 4 + 2]) / 255;
    if (rgba[i * 4 + 3] > 127) { sum += lum[i]; n++; }
  }
  const mean = n ? sum / n : 0.5;
  for (let i = 0; i < w * h; i++) { const a = rgba[i * 4 + 3] / 255; lum[i] = mean + (lum[i] - mean) * a; }
  return lum;
}

// Scharr, the slope per texel along columns (x) and rows (y), clamped at the edge.
function scharr(l, w, h, gx, gy, weight) {
  const at = (x, y) => l[clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1)];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const tl = at(x - 1, y - 1), t = at(x, y - 1), tr = at(x + 1, y - 1), ml = at(x - 1, y), mr = at(x + 1, y), bl = at(x - 1, y + 1), b = at(x, y + 1), br = at(x + 1, y + 1);
      const i = y * w + x;
      gx[i] += weight * ((3 * (tr - tl) + 10 * (mr - ml) + 3 * (br - bl)) / 32);
      gy[i] += weight * ((3 * (bl - tl) + 10 * (b - t) + 3 * (br - tr)) / 32);
    }
}

export function normalMap(img, cls) {
  const { w, h } = img, k = Math.max(0.4, w / 1024), sc = Math.max(0.55, w / 1024);
  const lum = luminance(img), gx = new Float32Array(w * h), gy = new Float32Array(w * h);
  for (const [sigma, weight] of [[0.7, 1], [2.2, 1.1], [6, 1.3]]) scharr(blur(lum, w, h, sigma * sc), w, h, gx, gy, weight);
  const out = new Uint8Array(w * h * 3), strength = cls.bump * 8 * k;
  for (let i = 0; i < w * h; i++) {
    // height = luminance, so the surface leans away from brighter texels; +Y is up the picture, rows run down it
    let nx = -gx[i] * strength, ny = gy[i] * strength;
    const m = Math.hypot(nx, ny);
    // a soft knee at 0.55: a hard colour edge (a UV island's border) leans the surface no further than a bevel would
    if (m > 1e-6) { const f = (SLOPE * Math.tanh(m / SLOPE)) / m; nx *= f; ny *= f; }
    const nz = Math.sqrt(1 - nx * nx - ny * ny);
    out[i * 3] = Math.round((nx * 0.5 + 0.5) * 255);
    out[i * 3 + 1] = Math.round((ny * 0.5 + 0.5) * 255);
    out[i * 3 + 2] = Math.round((nz * 0.5 + 0.5) * 255);
  }
  return { w, h, rgb: out };
}

// 0..1, how skin-like a texel is (warm, mid-saturated, lit), for the figures' one shared atlas.
function skinOf(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (d < 1e-4 || mx !== r) return 0;
  const hue = (60 * (((g - b) / d) % 6) + 360) % 360, sat = d / mx;
  return smooth(4, 12, hue) * (1 - smooth(36, 46, hue)) * smooth(0.14, 0.2, sat) * (1 - smooth(0.52, 0.62, sat)) * smooth(0.4, 0.5, mx);
}

export function ormMap(img, cls) {
  const { w, h, rgba } = img, n = w * h, s = Math.max(0.55, w / 1024);
  const lum = luminance(img), fine = blur(lum, w, h, 0.8 * s), wide = blur(lum, w, h, 6 * s), mid = blur(lum, w, h, 2.5 * s);
  let skin = null;
  if (cls.skin) {
    skin = new Float32Array(n);
    for (let i = 0; i < n; i++) skin[i] = skinOf(rgba[i * 4] / 255, rgba[i * 4 + 1] / 255, rgba[i * 4 + 2] / 255);
    skin = blur(skin, w, h, 1.5 * s);
  }
  const out = new Uint8Array(n * 3), [lo, hi] = cls.rough;
  for (let i = 0; i < n; i++) {
    const pit = Math.max(0, wide[i] - fine[i]);
    const ao = clamp(1 - cls.cavity * clamp(pit * 5, 0, 1), 0.4, 1);
    // grime and shadow are rougher; polish on the bright and the worn
    const t = clamp((1 - mid[i]) * 0.65 + clamp(0.5 + (wide[i] - lum[i]) * 1.6, 0, 1) * 0.35, 0, 1);
    let rough = lo + (hi - lo) * t;
    if (skin) rough += (cls.skin[0] + (cls.skin[1] - cls.skin[0]) * t - rough) * skin[i];
    let metal = 0;
    if (cls.metal) metal = cls.metal[0] + (cls.metal[1] - cls.metal[0]) * clamp(0.5 + (fine[i] - wide[i]) * 3 + (mid[i] - 0.4) * 0.5, 0, 1);
    out[i * 3] = Math.round(ao * 255);
    out[i * 3 + 1] = Math.round(clamp(rough) * 255);
    out[i * 3 + 2] = Math.round(metal * 255);
  }
  return { w, h, rgb: out };
}

export const flatNormal = () => ({ w: 4, h: 4, rgb: Uint8Array.from({ length: 48 }, (_, i) => [128, 128, 255][i % 3]) });
export const constOrm = (ao, rough, metal) => ({ w: 4, h: 4, rgb: Uint8Array.from({ length: 48 }, (_, i) => Math.round(255 * [ao, rough, metal][i % 3])) });

export function encode({ w, h, rgb }, quality) {
  return sharp(Buffer.from(rgb.buffer, rgb.byteOffset, rgb.length), { raw: { width: w, height: h, channels: 3 } })
    .webp({ quality, effort: 6, smartSubsample: true, alphaQuality: 100 }).toBuffer();
}
