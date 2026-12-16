// How far a real-time picture is from the reference, in numbers. Both are
// scene-linear light in the site's unit (before any tone map), the same size,
// rows from the top: { width, height, rgb: Float32Array } (three a pixel), the
// reference's `alpha` saying where the subject is. Pure, no three.
//
// lumOf(img, i) → Rec. 709 luminance of pixel i
// errorOf(ref, rt) → { channel: [r, g, b] mean absolute error over the subject, as a share of the reference's
//   mean luminance there; bias: [r, g, b] mean signed (rt − ref) as the same share; energy: rt's light summed
//   over the subject ÷ the reference's; lit, shade: the mean ratio rt ÷ ref over the reference's brightest and
//   darkest thirds of the subject (lit: how the key and the surface agree; shade: what fills the dark side);
//   pixels: how many the subject covers }
// highlightOf(img, { cx, cy, r }) → { x, y, peak, width } in a disc of the picture (a sphere's): where its
//   brightest light is (the centroid of the pixels over half its peak), its peak luminance, and the width
//   of that patch (2√(area/π), pixels)
// shadowOf(img, region) → { dark, penumbra, radius }: on a lit plate, `dark` the umbra's luminance as a
//   share of the plate in full light, `penumbra` the mean width of the edge from 10 % to 90 % of the step
//   (its area over the length of the shadow's outline, pixels), `radius` the shadow's (pixels to 50 %)
// glintOf(img, { cx, cy, r }) → { energy, peak } in a disc of the picture (a ball's): all its light (the sum of
//   its pixels' luminance) and its brightest patch (the highest mean of a pixel and its eight neighbours, so
//   a glint smaller than a pixel is read by what it carries, not by where in the pixel it fell)
// strayOf(ref, rt, { white }) → the light a path puts where the reference has none: over the subject's pixels
//   the reference holds under a hundredth of `white` (a white face square to the star, SUN / π), the path's
//   mean light as a share of that white (a rim no light makes, an ambient; 0 is right)
// edgeOf(img) → { width, at, dark } of a shadow's straight edge standing upright in the picture: the rows
//   averaged into one profile, `width` the pixels from 10 % to 90 % of the step, `at` the pixel of its half-way
//   line, `dark` the shade's share of the lit side; width null where there is no step to find
// castOf(ref, rt, on) → { overlap, dark, refDark } of a shadow cast on a lit plate (`on`: the plate's pixels,
//   1 or 0): `overlap` the pixels both have in shadow over the pixels either has (1 the same shadow, 0 none
//   or elsewhere), each side's shadow its pixels under half its own lit plate; `dark` the path's light in the
//   reference's shadow as a share of its lit plate, `refDark` the reference's own
// furnaceOf(img, discs) → the mean luminance in each disc (a white surface under a white sky is 1)
// agree(a, b) → the same numbers as errorOf, between two real-time paths (a as the reference)
// verdict(row, tol) → [the names of the numbers in `row` past their tolerance in `tol`]

export const lumOf = (img, i) => 0.2126 * img.rgb[i * 3] + 0.7152 * img.rgb[i * 3 + 1] + 0.0722 * img.rgb[i * 3 + 2];

export function errorOf(ref, rt, { mask = null } = {}) {
  const n = ref.width * ref.height;
  const on = [];
  for (let i = 0; i < n; i++) if ((mask ?? ref.alpha)?.[i] > 0.5 || (!mask && !ref.alpha)) on.push(i);
  const abs = [0, 0, 0];
  const sig = [0, 0, 0];
  let refSum = 0;
  let rtSum = 0;
  for (const i of on) {
    for (let c = 0; c < 3; c++) {
      const d = rt.rgb[i * 3 + c] - ref.rgb[i * 3 + c];
      abs[c] += Math.abs(d);
      sig[c] += d;
    }
    refSum += lumOf(ref, i);
    rtSum += lumOf(rt, i);
  }
  const mean = refSum / Math.max(1, on.length);
  const share = (v) => (mean > 0 ? v / on.length / mean : 0);
  // (thirds by the reference's own light, so lit and shade are where the reference has them)
  const sorted = on.slice().sort((a, b) => lumOf(ref, a) - lumOf(ref, b));
  const third = Math.floor(sorted.length / 3);
  // (each side's mean, with a hundredth of the reference's lit third added to both: a shade the reference
  // has as black, in deep space, is then measured against what a hundredth of the light would be, not nought)
  const meanOf = (idx, img) => idx.reduce((s, i) => s + lumOf(img, i), 0) / Math.max(1, idx.length);
  const top = sorted.slice(sorted.length - third);
  const floor = 0.01 * meanOf(top, ref);
  const ratio = (idx) => {
    const a = meanOf(idx, rt) + floor;
    const b = meanOf(idx, ref) + floor;
    return b > 0 ? a / b : 1;
  };
  return {
    channel: abs.map(share),
    bias: sig.map(share),
    energy: refSum > 0 ? rtSum / refSum : 1,
    lit: ratio(sorted.slice(sorted.length - third)),
    shade: ratio(sorted.slice(0, third)),
    pixels: on.length,
  };
}

export const agree = (a, b, opts) => errorOf(a, b, opts);

function disc(img, { cx, cy, r }, fn) {
  for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(img.height - 1, Math.ceil(cy + r)); y++) {
    for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(img.width - 1, Math.ceil(cx + r)); x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) fn(y * img.width + x, x, y);
    }
  }
}

export function highlightOf(img, region) {
  // (the peak taken at the 99th centile and each pixel against its neighbours' mean, so a firefly in the
  // reference's noise is not taken for the glint)
  const lum = [];
  const at = new Map();
  disc(img, region, (i) => {
    const v = lumOf(img, i);
    lum.push(v);
    at.set(i, v);
  });
  lum.sort((a, b) => a - b);
  const peak = lum[Math.floor(lum.length * 0.99)] ?? 0;
  let n = 0;
  let sx = 0;
  let sy = 0;
  disc(img, region, (i, x, y) => {
    let s = 0;
    let k = 0;
    for (const j of [i, i - 1, i + 1, i - img.width, i + img.width]) {
      if (at.has(j)) {
        s += at.get(j);
        k++;
      }
    }
    if (s / k >= peak / 2) {
      n++;
      sx += x;
      sy += y;
    }
  });
  return { x: n ? sx / n : region.cx, y: n ? sy / n : region.cy, peak, width: 2 * Math.sqrt(n / Math.PI) };
}

export function shadowOf(img, region) {
  const values = [];
  const at = new Map();
  disc(img, region, (i) => {
    const v = lumOf(img, i);
    values.push(v);
    at.set(i, v);
  });
  values.sort((a, b) => a - b);
  const lit = values[Math.floor(values.length * 0.9)] ?? 0;
  const umbra = values[Math.floor(values.length * 0.01)] ?? 0;
  const step = lit - umbra;
  const mid = umbra + 0.5 * step;
  let edge = 0;
  let under = 0;
  let cross = 0;
  for (const [i, v] of at) {
    if (v > umbra + 0.1 * step && v < umbra + 0.9 * step) edge++;
    if (v < mid) under++;
    // (the shadow's outline: neighbours either side of the half-way line, a step right and a step down;
    // counted on the grid that runs 4/π longer than the curve)
    for (const j of [i + 1, i + img.width]) if (at.has(j) && v < mid !== at.get(j) < mid) cross++;
  }
  const perimeter = (cross * Math.PI) / 4;
  return { dark: lit > 0 ? umbra / lit : 0, penumbra: perimeter > 0 ? edge / perimeter : 0, radius: Math.sqrt(under / Math.PI) };
}

export function furnaceOf(img, discs) {
  return discs.map((d) => {
    let s = 0;
    let n = 0;
    disc(img, d, (i) => {
      s += lumOf(img, i);
      n++;
    });
    return n ? s / n : 0;
  });
}

export function verdict(row, tol) {
  const out = [];
  for (const [k, limit] of Object.entries(tol)) {
    const v = row[k];
    if (v == null) continue;
    if (Array.isArray(limit)) {
      if (v < limit[0] || v > limit[1]) out.push(k);
    } else if (Array.isArray(v) ? v.some((x) => Math.abs(x) > limit) : Math.abs(v) > limit) out.push(k);
  }
  return out;
}

export function glintOf(img, region) {
  let energy = 0;
  let peak = 0;
  const W = img.width;
  disc(img, region, (i, x, y) => {
    energy += lumOf(img, i);
    if (x < 1 || y < 1 || x > W - 2 || y > img.height - 2) return;
    let s = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += lumOf(img, i + dy * W + dx);
    peak = Math.max(peak, s / 9);
  });
  return { energy, peak };
}

export function strayOf(ref, rt, { white, mask = null } = {}) {
  let sum = 0;
  let n = 0;
  for (let i = 0; i < ref.width * ref.height; i++) {
    if (!((mask ?? ref.alpha)?.[i] > 0.5) || lumOf(ref, i) >= 0.01 * white) continue;
    sum += lumOf(rt, i);
    n++;
  }
  return n && white > 0 ? sum / n / white : 0;
}

export function edgeOf(img) {
  const W = img.width;
  const prof = new Float64Array(W);
  for (let y = 0; y < img.height; y++) for (let x = 0; x < W; x++) prof[x] += lumOf(img, y * W + x) / img.height;
  const sorted = Array.from(prof).sort((a, b) => a - b);
  const lo = sorted[Math.floor(W * 0.05)];
  const hi = sorted[Math.floor(W * 0.95)];
  const step = hi - lo;
  if (!(hi > 0) || step < 0.1 * hi) return { width: null, at: null, dark: hi > 0 ? lo / hi : 1 };
  // (the shade on the left or the right: read from the dark side to the lit)
  const p = prof[0] <= prof[W - 1] ? Array.from(prof) : Array.from(prof).reverse();
  const cross = (f) => {
    const v = lo + f * step;
    // (the last crossing upward: noise in the shade may cross and fall back)
    let at = null;
    for (let x = 1; x < W; x++) if (p[x - 1] < v && p[x] >= v) at = x - 1 + (v - p[x - 1]) / (p[x] - p[x - 1]);
    return at;
  };
  const a = cross(0.1);
  const b = cross(0.9);
  const mid = cross(0.5);
  if (a == null || b == null || mid == null) return { width: null, at: null, dark: lo / hi };
  const flip = prof[0] <= prof[W - 1] ? (x) => x : (x) => W - 1 - x;
  return { width: Math.abs(b - a), at: flip(mid), dark: lo / hi };
}

export function castOf(ref, rt, on) {
  const idx = [];
  for (let i = 0; i < ref.width * ref.height; i++) if (on[i] > 0.5) idx.push(i);
  // (the lit plate: the median of the plate's pixels, the shadow covering under half of them)
  const median = (img) => {
    const v = idx.map((i) => lumOf(img, i)).sort((a, b) => a - b);
    return v[Math.floor(v.length / 2)] ?? 0;
  };
  const litRef = median(ref);
  const litRt = median(rt);
  let both = 0;
  let either = 0;
  let dark = 0;
  let refDark = 0;
  let n = 0;
  for (const i of idx) {
    const a = lumOf(ref, i) < 0.5 * litRef;
    const b = lumOf(rt, i) < 0.5 * litRt;
    if (a && b) both++;
    if (a || b) either++;
    if (a) {
      n++;
      dark += lumOf(rt, i);
      refDark += lumOf(ref, i);
    }
  }
  return { overlap: either ? both / either : 1, dark: n && litRt > 0 ? dark / n / litRt : 0, refDark: n && litRef > 0 ? refDark / n / litRef : 0, pixels: n };
}
