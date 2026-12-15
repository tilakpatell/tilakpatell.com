// The photoreal judge's measures: what makes a picture read as fake, each a
// number from pixels alone. Pure: an image is { width, height, data } with
// data RGB bytes (3 a pixel, row by row), as sharp's raw output gives it.
// scripts/astra-judge-measure.mjs runs them on Astra's survey and on the real
// photographs; scripts/lib/photoreal.test.mjs proves each on pictures made
// for it.

const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Luminance plane, 0..255. */
export function luminance(img) {
  const { width, height, data } = img;
  const out = new Float32Array(width * height);
  for (let i = 0; i < out.length; i++) out[i] = lum(data[3 * i], data[3 * i + 1], data[3 * i + 2]);
  return out;
}

const lin = (c) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const LIN = Float32Array.from({ length: 256 }, (_, i) => lin(i));
const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);

/** sRGB bytes to CIE Lab (D65). */
export function lab(r, g, b) {
  const R = LIN[r], G = LIN[g], B = LIN[b];
  const x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047);
  const y = f(0.2126 * R + 0.7152 * G + 0.0722 * B);
  const z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/**
 * Colour: mean Lab, mean chroma, chroma's 90th percentile and mean HSV
 * saturation, over the pixels that are neither near black nor clipped.
 */
export function colour(img) {
  const { data } = img;
  let n = 0, L = 0, A = 0, B = 0, C = 0, S = 0;
  const chromas = [];
  for (let i = 0; i < data.length; i += 3 * 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if (mx < 12 || mn > 250) continue;
    const [l, a, bb] = lab(r, g, b);
    const c = Math.hypot(a, bb);
    n++; L += l; A += a; B += bb; C += c; S += (mx - mn) / mx;
    chromas.push(c);
  }
  if (!n) return { n: 0, L: 0, a: 0, b: 0, chroma: 0, chroma90: 0, saturation: 0 };
  chromas.sort((x, y) => x - y);
  return { n, L: L / n, a: A / n, b: B / n, chroma: C / n, chroma90: chromas[Math.floor(0.9 * (chromas.length - 1))], saturation: S / n };
}

/** Clipping: the share of pixels with a channel at 254 or more, and of pixels at luminance 2 or less. */
export function clipping(img) {
  const { data } = img;
  let white = 0, black = 0;
  const n = data.length / 3;
  for (let i = 0; i < data.length; i += 3) {
    if (data[i] >= 254 || data[i + 1] >= 254 || data[i + 2] >= 254) white++;
    if (lum(data[i], data[i + 1], data[i + 2]) <= 2) black++;
  }
  return { white: white / n, black: black / n };
}

/** Block statistics on a grid of `size` pixel blocks: mean and standard deviation of luminance, and blueness (b - r). */
export function blocks(img, size = 16) {
  const Y = luminance(img);
  const { width, height, data } = img;
  const cols = Math.floor(width / size), rows = Math.floor(height / size);
  const mean = new Float32Array(cols * rows), sd = new Float32Array(cols * rows), blue = new Float32Array(cols * rows);
  for (let by = 0; by < rows; by++) for (let bx = 0; bx < cols; bx++) {
    let s = 0, s2 = 0, bl = 0;
    for (let y = by * size; y < (by + 1) * size; y++) for (let x = bx * size; x < (bx + 1) * size; x++) {
      const i = y * width + x;
      s += Y[i]; s2 += Y[i] * Y[i]; bl += data[3 * i + 2] - data[3 * i];
    }
    const k = size * size, m = s / k;
    mean[by * cols + bx] = m;
    sd[by * cols + bx] = Math.sqrt(Math.max(0, s2 / k - m * m));
    blue[by * cols + bx] = bl / k;
  }
  return { cols, rows, mean, sd, blue };
}

/**
 * Aerial perspective in a picture looking at a horizon: the ground's local
 * contrast and its blueness from the nearest band (the bottom) to the
 * farthest (just under the horizon), both lit (mean luminance `minLight` or
 * more) and the near band textured. Sky is the rows above the horizon,
 * found as the lowest row of blocks whose mean texture is under `skyTexture`
 * and is brighter than the ground below it. Returns the far band's contrast
 * over the near band's (a photograph's falls well under 1) and the far
 * band's blueness minus the near band's (a photograph's rises), or null when
 * no horizon is in view.
 */
export function aerial(img, { size = 16, skyTexture = 3, minLight = 15 } = {}) {
  const { cols, rows, mean, sd, blue } = blocks(img, size);
  const row = (arr, r) => { let s = 0; for (let c = 0; c < cols; c++) s += arr[r * cols + c]; return s / cols; };
  let horizon = -1;
  for (let r = 0; r < rows - 2; r++) {
    if (row(sd, r) < skyTexture) horizon = r; else break;
  }
  if (horizon < 0 || horizon > rows - 5) return null;
  const ground = rows - horizon - 1;
  const band = Math.max(1, Math.floor(ground / 4));
  const span = (arr, r0, r1) => { let s = 0, k = 0; for (let r = r0; r < r1; r++) { s += row(arr, r); k++; } return s / k; };
  const farM = span(mean, horizon + 1, horizon + 1 + band), nearM = span(mean, rows - band, rows);
  if (farM < minLight || nearM < minLight) return null; // a dark band says nothing of haze
  const farC = span(sd, horizon + 1, horizon + 1 + band) / farM;
  const nearC = span(sd, rows - band, rows) / nearM;
  if (nearC < 0.02) return null; // a featureless foreground: no contrast to lose
  return { horizonRow: (horizon + 1) * size, contrastRatio: farC / Math.max(1e-4, nearC), blueShift: span(blue, horizon + 1, horizon + 1 + band) - span(blue, rows - band, rows) };
}

/** In-place radix-2 FFT of a complex array (re, im), length a power of two. */
export function fft(re, im, inverse = false) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inverse ? 2 : -2) * Math.PI) / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
  if (inverse) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}

function fft2(re, im, n, inverse) {
  const r = new Float64Array(n), i2 = new Float64Array(n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) { r[x] = re[y * n + x]; i2[x] = im[y * n + x]; }
    fft(r, i2, inverse);
    for (let x = 0; x < n; x++) { re[y * n + x] = r[x]; im[y * n + x] = i2[x]; }
  }
  for (let x = 0; x < n; x++) {
    for (let y = 0; y < n; y++) { r[y] = re[y * n + x]; i2[y] = im[y * n + x]; }
    fft(r, i2, inverse);
    for (let y = 0; y < n; y++) { re[y * n + x] = r[y]; im[y * n + x] = i2[y]; }
  }
}

/**
 * Texture repetition: the autocorrelation of a square crop's detail (the
 * luminance less its 9 x 9 box blur, windowed), and its highest peak away
 * from the origin (lags over `minLag` pixels) as a share of the origin's.
 * A tiled texture has a strong peak at its period; natural ground has none.
 * `crop` is { x, y, n } with n a power of two.
 */
export function repetition(img, crop, { minLag = 12 } = {}) {
  const { width } = img;
  const Y = luminance(img);
  const { x: x0, y: y0, n } = crop;
  const re = new Float64Array(n * n), im = new Float64Array(n * n);
  const k = 4;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let s = 0, c = 0;
    for (let dy = -k; dy <= k; dy++) for (let dx = -k; dx <= k; dx++) {
      const yy = Math.min(n - 1, Math.max(0, y + dy)), xx = Math.min(n - 1, Math.max(0, x + dx));
      s += Y[(y0 + yy) * width + x0 + xx]; c++;
    }
    const w = (0.5 - 0.5 * Math.cos((2 * Math.PI * x) / (n - 1))) * (0.5 - 0.5 * Math.cos((2 * Math.PI * y) / (n - 1)));
    re[y * n + x] = (Y[(y0 + y) * width + x0 + x] - s / c) * w;
  }
  fft2(re, im, n, false);
  for (let i = 0; i < n * n; i++) { re[i] = re[i] * re[i] + im[i] * im[i]; im[i] = 0; }
  fft2(re, im, n, true);
  const zero = re[0];
  if (zero <= 1e-9) return { peak: 0, lag: null };
  let peak = 0, lag = null;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = x > n / 2 ? x - n : x, dy = y > n / 2 ? y - n : y;
    if (Math.hypot(dx, dy) < minLag || Math.abs(dx) > n / 3 || Math.abs(dy) > n / 3) continue;
    const v = re[y * n + x] / zero;
    if (v > peak) { peak = v; lag = [dx, dy]; }
  }
  return { peak, lag };
}

/** Sobel gradient magnitude and angle of a luminance plane. */
export function gradients(Y, width, height) {
  const mag = new Float32Array(width * height), ang = new Float32Array(width * height);
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    const i = y * width + x;
    const gx = Y[i - width + 1] + 2 * Y[i + 1] + Y[i + width + 1] - Y[i - width - 1] - 2 * Y[i - 1] - Y[i + width - 1];
    const gy = Y[i + width - 1] + 2 * Y[i + width] + Y[i + width + 1] - Y[i - width - 1] - 2 * Y[i - width] - Y[i - width + 1];
    mag[i] = Math.hypot(gx, gy);
    ang[i] = Math.atan2(gy, gx);
  }
  return { mag, ang };
}

/**
 * Straight edges and grids in what should be natural: a Hough transform of
 * the strong edges (`edge` levels of Sobel magnitude) inside a region (rows
 * from `top`, default all). Returns the longest straight line's support as
 * a share of the region's diagonal (votes from edge pixels whose own
 * gradient agrees with the line), and the share of edge pixels whose
 * orientation lies within 3 degrees of the picture's axes (a grid's mark;
 * natural ground spreads its edges over every angle).
 */
export function straightness(img, { edge = 60, top = 0, bottom } = {}) {
  const { width, height } = img;
  const y1 = bottom ?? height;
  const Y = luminance(img);
  const { mag, ang } = gradients(Y, width, height);
  const T = 180, diag = Math.ceil(Math.hypot(width, y1 - top));
  const acc = new Uint16Array(T * 2 * diag);
  const cos = Float32Array.from({ length: T }, (_, t) => Math.cos((t * Math.PI) / T)), sin = Float32Array.from({ length: T }, (_, t) => Math.sin((t * Math.PI) / T));
  let edges = 0, axial = 0;
  for (let y = top + 1; y < y1 - 1; y++) for (let x = 1; x < width - 1; x++) {
    const i = y * width + x;
    if (mag[i] < edge) continue;
    edges++;
    let a = ((ang[i] * 180) / Math.PI + 360) % 90;
    if (a < 3 || a > 87) axial++;
    const t0 = Math.round(((((ang[i] + Math.PI) % Math.PI) * T) / Math.PI)) % T;
    for (let dt = -4; dt <= 4; dt++) {
      const t = (t0 + dt + T) % T;
      const rho = Math.round(x * cos[t] + (y - top) * sin[t]) + diag;
      acc[t * 2 * diag + rho]++;
    }
  }
  let best = 0;
  for (let i = 0; i < acc.length; i++) if (acc[i] > best) best = acc[i];
  return { edges, line: best / diag, axial: edges ? axial / edges : 0 };
}

/**
 * Banding: in the smooth parts of a picture (sky, haze, a lit gradient), the
 * share of neighbouring pixel pairs that step by `step` levels or more
 * between flat runs. A dithered or deep gradient changes in single levels
 * and noise; a banded one in plateaus and steps. Returns steps per thousand
 * smooth pairs and how many smooth pairs there were.
 */
export function banding(img, { step = 2, run = 6 } = {}) {
  const { width, height } = img;
  const Y = luminance(img);
  let smooth = 0, steps = 0;
  for (let y = 0; y < height; y++) {
    let flat = 0;
    for (let x = 1; x < width; x++) {
      const i = y * width + x;
      const d = Math.abs(Y[i] - Y[i - 1]);
      if (d < 0.75) { flat++; continue; }
      if (d >= step && d < 8 && flat >= run) {
        // a step between plateaus: flat on its far side too
        let ahead = 0;
        for (let k = 1; k <= run && x + k < width; k++) if (Math.abs(Y[i + k] - Y[i + k - 1]) < 0.75) ahead++;
        if (ahead >= run - 1) steps++;
      }
      if (d < 8) smooth += flat > 0 ? 1 : 0;
      flat = 0;
    }
    smooth += flat;
  }
  return { perThousand: smooth ? (1000 * steps) / smooth : 0, smooth };
}

const box = (Y, width, height, k) => {
  const out = new Float32Array(Y.length);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let s = 0, c = 0;
    for (let dy = -k; dy <= k; dy += k) for (let dx = -k; dx <= k; dx += k) {
      const yy = Math.min(height - 1, Math.max(0, y + dy)), xx = Math.min(width - 1, Math.max(0, x + dx));
      s += Y[yy * width + xx]; c++;
    }
    out[y * width + x] = s / c;
  }
  return out;
};

/**
 * Temporal shimmer across a short camera move: frame b is aligned to frame a
 * by the whole-pixel shift (within `reach`) that best matches them, then the
 * fine detail (luminance less a blur) of the two is compared. Returns the
 * detail that changed as a share of the detail there is: a stable picture
 * moves its detail with the camera and keeps it; an aliased one sparkles.
 */
export function shimmer(a, b, { reach = 6 } = {}) {
  const { width, height } = a;
  const A = luminance(a), B = luminance(b);
  const m = reach + 2;
  let best = Infinity, shift = [0, 0];
  for (let sy = -reach; sy <= reach; sy++) for (let sx = -reach; sx <= reach; sx++) {
    let s = 0;
    for (let y = m; y < height - m; y += 3) for (let x = m; x < width - m; x += 3) s += Math.abs(A[y * width + x] - B[(y + sy) * width + x + sx]);
    if (s < best) { best = s; shift = [sx, sy]; }
  }
  const hA = box(A, width, height, 2), hB = box(B, width, height, 2);
  let changed = 0, detail = 0;
  for (let y = m; y < height - m; y++) for (let x = m; x < width - m; x++) {
    const i = y * width + x, j = (y + shift[1]) * width + x + shift[0];
    const da = A[i] - hA[i], db = B[j] - hB[j];
    changed += Math.abs(da - db);
    detail += Math.abs(da);
  }
  return { shift, ratio: detail ? changed / detail : 0 };
}

/**
 * Holes and seams: pixels near black (luminance 4 or less) whose 9 x 9
 * neighbourhood's mean is over `around` levels (a hole in a lit picture),
 * and pure magenta or green error colours. Shares of the picture.
 */
export function holes(img, { around = 50 } = {}) {
  const { width, height, data } = img;
  const Y = luminance(img);
  const near = box(Y, width, height, 4);
  let hole = 0, error = 0;
  for (let i = 0; i < Y.length; i++) {
    if (Y[i] <= 4 && near[i] > around) hole++;
    const r = data[3 * i], g = data[3 * i + 1], b = data[3 * i + 2];
    if ((r > 240 && b > 240 && g < 20) || (g > 240 && r < 20 && b < 20)) error++;
  }
  return { holes: hole / Y.length, errors: error / Y.length };
}

/**
 * Two pictures of the same camera at two qualities: their mean colour's
 * distance (Lab), and a structural likeness of their luminance at a quarter
 * of the size (SSIM over 8 x 8 windows). Low should be Ultra, only cheaper:
 * the same colours and the same shapes.
 */
export function likeness(a, b) {
  const ca = colour(a), cb = colour(b);
  const shrink = (img) => {
    const Y = luminance(img), w = Math.floor(img.width / 4), h = Math.floor(img.height / 4);
    const out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0;
      for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 4; dx++) s += Y[(4 * y + dy) * img.width + 4 * x + dx];
      out[y * w + x] = s / 16;
    }
    return { Y: out, w, h };
  };
  const A = shrink(a), B = shrink(b);
  const C1 = (0.01 * 255) ** 2, C2 = (0.03 * 255) ** 2;
  let ssim = 0, n = 0;
  for (let y = 0; y + 8 <= A.h; y += 4) for (let x = 0; x + 8 <= A.w; x += 4) {
    let ma = 0, mb = 0;
    for (let dy = 0; dy < 8; dy++) for (let dx = 0; dx < 8; dx++) { ma += A.Y[(y + dy) * A.w + x + dx]; mb += B.Y[(y + dy) * A.w + x + dx]; }
    ma /= 64; mb /= 64;
    let va = 0, vb = 0, cov = 0;
    for (let dy = 0; dy < 8; dy++) for (let dx = 0; dx < 8; dx++) {
      const p = A.Y[(y + dy) * A.w + x + dx] - ma, q = B.Y[(y + dy) * A.w + x + dx] - mb;
      va += p * p; vb += q * q; cov += p * q;
    }
    va /= 63; vb /= 63; cov /= 63;
    ssim += ((2 * ma * mb + C1) * (2 * cov + C2)) / ((ma * ma + mb * mb + C1) * (va + vb + C2));
    n++;
  }
  return { deltaE: Math.hypot(ca.L - cb.L, ca.a - cb.a, ca.b - cb.b), ssim: n ? ssim / n : 0 };
}

/**
 * Scale cues: a drawn object's size against its true size. `drawn` is
 * [{ name, height }] in metres as drawn, `truth` { name: [low, high] }.
 * Returns each one with its ratio to the true range's ends, and whether it
 * is under `short` of the low end or over `tall` of the high end.
 */
export function scale(drawn, truth, { short = 0.8, tall = 1.25 } = {}) {
  return drawn.filter((d) => truth[d.name]).map((d) => {
    const [lo, hi] = truth[d.name];
    const under = d.height / lo, over = d.height / hi;
    return { name: d.name, height: d.height, truth: [lo, hi], under, over, wrong: under < short || over > tall };
  });
}
