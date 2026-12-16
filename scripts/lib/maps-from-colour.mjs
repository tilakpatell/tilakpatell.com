// A ship's missing PBR maps, made from its own colour map (pure: pixels in,
// pixels out; scripts/ship-maps-bake.mjs reads and writes the files).
//
//   heightFromColour(rgba, w, h) → Float32Array: panel lines, plate edges and
//     hatches as height. The colour's luminance less its local mean (so a
//     painted band or a shadow baked in is not read as a slope), minus a groove
//     where the edge detector finds a dark line. Not a blur of the colour.
//   normalFromHeight(height, w, h, { strength }) → RGBA tangent-space normal,
//     glTF's convention (green up: +y is the image's up, so a texel below a
//     ridge leans down). Sampled with wrap, as the maps repeat.
//   metalRoughFromColour(rgba, w, h) → RGBA in glTF's metal-rough layout
//     (G roughness, B metalness, R 255, A 255): bare metal, paint, glass and
//     dark recesses told apart by value and saturation, every texel within the
//     physical ranges in RANGE.
//
// Every input is sRGB 8-bit RGBA (sharp's raw output), row 0 at the top.

export const RANGE = {
  metal: { metalness: [0.75, 0.95], roughness: [0.28, 0.6] },
  paint: { metalness: [0.0, 0.15], roughness: [0.45, 0.75] },
  recess: { metalness: [0.0, 0.3], roughness: [0.75, 0.95] },
  glass: { metalness: [0.0, 0.05], roughness: [0.05, 0.15] },
};

const wrap = (i, n) => ((i % n) + n) % n;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export function luminance(rgba, w, h) {
  const out = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) out[i] = (0.2126 * rgba[4 * i] + 0.7152 * rgba[4 * i + 1] + 0.0722 * rgba[4 * i + 2]) / 255;
  return out;
}

// three passes of a wrapped box, about a Gaussian of sigma ≈ r
export function localMean(src, w, h, r) {
  let a = Float32Array.from(src);
  let b = new Float32Array(w * h);
  const n = 2 * r + 1;
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) {
      let s = 0;
      for (let k = -r; k <= r; k++) s += a[y * w + wrap(k, w)];
      for (let x = 0; x < w; x++) {
        b[y * w + x] = s / n;
        s += a[y * w + wrap(x + r + 1, w)] - a[y * w + wrap(x - r, w)];
      }
    }
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let k = -r; k <= r; k++) s += b[wrap(k, h) * w + x];
      for (let y = 0; y < h; y++) {
        a[y * w + x] = s / n;
        s += b[wrap(y + r + 1, h) * w + x] - b[wrap(y - r, h) * w + x];
      }
    }
  }
  return a;
}

function sobel(f, w, h, x, y) {
  const at = (dx, dy) => f[wrap(y + dy, h) * w + wrap(x + dx, w)];
  const gx = at(1, -1) + 2 * at(1, 0) + at(1, 1) - at(-1, -1) - 2 * at(-1, 0) - at(-1, 1);
  const gy = at(-1, 1) + 2 * at(0, 1) + at(1, 1) - at(-1, -1) - 2 * at(0, -1) - at(1, -1);
  return [gx / 8, gy / 8];
}

export function heightFromColour(rgba, w, h) {
  const lum = luminance(rgba, w, h);
  const mean = localMean(lum, w, h, Math.max(2, Math.round(Math.max(w, h) / 160)));
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const detail = lum[i] - mean[i];
      const [gx, gy] = sobel(lum, w, h, x, y);
      const edge = Math.hypot(gx, gy);
      // a dark line or a step down is cut in; a bright one stands a little proud
      out[i] = (detail < 0 ? 1.4 : 0.7) * detail - (detail < 0 ? 0.8 : 0.2) * edge;
    }
  }
  return out;
}

export function normalFromHeight(height, w, h, { strength = 6 } = {}) {
  const out = new Uint8ClampedArray(4 * w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [gx, gy] = sobel(height, w, h, x, y);
      // gy is down the image; glTF's +y is up it
      let nx = -gx * strength;
      let ny = gy * strength;
      let nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l;
      ny /= l;
      nz /= l;
      const o = 4 * (y * w + x);
      out[o] = Math.round((nx * 0.5 + 0.5) * 255);
      out[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      out[o + 3] = 255;
    }
  }
  return out;
}

// what a texel is, by its value and saturation (and how busy its neighbourhood)
export function classify(r, g, b) {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const sat = max > 0 ? (max - min) / max : 0;
  const blueish = b > r * 1.15 && b > g * 1.05;
  const recess = 1 - smooth(0.06, 0.16, max);
  const paint = smooth(0.18, 0.4, sat);
  const glass = blueish && max < 0.35 && sat > 0.3 ? 1 : 0;
  return { recess, paint, glass, metal: (1 - recess) * (1 - paint) * (1 - glass) };
}

const lerp = ([a, b], t) => a + (b - a) * t;

export function metalRoughFromColour(rgba, w, h) {
  const lum = luminance(rgba, w, h);
  const mean = localMean(lum, w, h, Math.max(2, Math.round(Math.max(w, h) / 160)));
  const out = new Uint8ClampedArray(4 * w * h);
  for (let i = 0; i < w * h; i++) {
    const { recess, paint, glass, metal } = classify(rgba[4 * i], rgba[4 * i + 1], rgba[4 * i + 2]);
    // wear: a texel brighter than its neighbours is polished (smoother), a darker one grimed (rougher)
    const wear = clamp01(0.5 - 4 * (lum[i] - mean[i]));
    // A grey texel is grey paint: a plated hull is painted, and its maps read that from its colour alone. Only
    // where it is clearly brighter than the panel round it (worn through, polished) is it bare metal. Taken as
    // metal outright, it made every grey hull a mirror (the Death Star's and the Acclamator's: metal 0.85).
    const bare = smooth(0.15, 0.45, (lum[i] - mean[i]) / Math.max(mean[i], 1e-3));
    const weights = { metal: metal * bare, paint: (1 - recess) * paint * (1 - glass) + metal * (1 - bare), recess, glass: (1 - recess) * glass };
    let total = 0;
    let rough = 0;
    let metalness = 0;
    for (const [kind, k] of Object.entries(weights)) {
      total += k;
      rough += k * lerp(RANGE[kind].roughness, wear);
      metalness += k * lerp(RANGE[kind].metalness, 1 - wear);
    }
    out[4 * i] = 255;
    out[4 * i + 1] = Math.round((rough / total) * 255);
    out[4 * i + 2] = Math.round((metalness / total) * 255);
    out[4 * i + 3] = 255;
  }
  return out;
}
