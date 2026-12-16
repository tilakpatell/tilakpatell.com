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
