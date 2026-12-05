// A light in the cast's eyes. The figures are painted with plain dark ovals
// for eyes, and under the rooms' warm lamps a face at arm's length looked
// hollow. Each eye is found in the picture as a small dark patch with skin
// all round it (hair and the robe are dark too, but never ringed by a
// face, and round where a brow is long), and a catch-light is painted into it: a soft white dot toward the
// patch's upper side, a fifth of its size. Done once a picture, in place,
// before the cloth's lift. Pure: bytes in, bytes out.
//
//   eyesOf(pixels, width) → [{ x, y, r }]: each eye's middle and radius, in texels
//   lit(pixels, width) → a new RGBA byte array, a catch-light in each eye

const DARK = 0.22; // (an eye's paint is darker than this, its brightest channel)
const MIN_SHARE = 0.00004; // the share of the picture an eye covers at least (some 40 texels of a 1,024 one: a dark speck at a seam is less)
const MAX_SHARE = 0.002; // and at most, as a share of the picture (a patch bigger is hair or cloth)
const RING = 0.7; // the share of its edge that must be skin
const ROUND = { aspect: 1.7, fill: 0.62 }; // an ellipse fills 0.79 of its box

const value = (p, i) => Math.max(p[i], p[i + 1], p[i + 2]) / 255;
function skin(p, i) {
  const r = p[i] / 255;
  const g = p[i + 1] / 255;
  const b = p[i + 2] / 255;
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  // (warm, lighter than an eye, not a saturated trim: pale to deep brown skin)
  return mx > 0.3 && r >= g && g >= b * 0.85 && (mx - mn) / mx < 0.7 && r - b > 0.05;
}

export function eyesOf(pixels, width) {
  const n = Math.floor(pixels.length / 4);
  const height = Math.floor(n / width);
  const least = Math.max(4, Math.floor(n * MIN_SHARE));
  const most = Math.max(least * 4, Math.floor(n * MAX_SHARE));
  const seen = new Uint8Array(n);
  const out = [];
  const stack = [];
  for (let start = 0; start < n; start++) {
    if (seen[start] || value(pixels, start * 4) >= DARK) continue;
    // (one dark patch, its texels and its edge)
    const texels = [];
    let edge = 0;
    let skinEdge = 0;
    let big = false;
    stack.push(start);
    seen[start] = 1;
    while (stack.length) {
      const p = stack.pop();
      if (!big) texels.push(p);
      if (texels.length > most) big = true;
      const x = p % width;
      const y = (p - x) / width;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= width || yy >= height) {
          edge++;
          continue;
        }
        const q = yy * width + xx;
        if (value(pixels, q * 4) < DARK) {
          if (!seen[q]) {
            seen[q] = 1;
            stack.push(q);
          }
          continue;
        }
        edge++;
        if (skin(pixels, q * 4)) skinEdge++;
      }
    }
    if (big || texels.length < least || !edge || skinEdge / edge < RING) continue;
    let sx = 0;
    let sy = 0;
    let x0 = width;
    let x1 = 0;
    let y0 = height;
    let y1 = 0;
    for (const p of texels) {
      const x = p % width;
      const y = (p - x) / width;
      sx += x;
      sy += y;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
    // (and round: an eye fills its box as an ellipse does, where a brow, a mouth's line or a lash is long and thin)
    const w = x1 - x0 + 1;
    const h = y1 - y0 + 1;
    if (Math.max(w, h) / Math.min(w, h) > ROUND.aspect || texels.length / (w * h) < ROUND.fill) continue;
    out.push({ x: sx / texels.length, y: sy / texels.length, r: Math.sqrt(texels.length / Math.PI) });
  }
  return out;
}

export function lit(pixels, width) {
  const out = new Uint8ClampedArray(pixels);
  const height = Math.floor(out.length / 4 / width);
  for (const e of eyesOf(pixels, width)) {
    // (toward the patch's upper side and a little to one side, as a window's light sits in an eye)
    const cx = e.x - e.r * 0.3;
    const cy = e.y - e.r * 0.35;
    const rad = Math.max(0.9, e.r * 0.22);
    for (let y = Math.floor(cy - rad - 1); y <= Math.ceil(cy + rad + 1); y++)
      for (let x = Math.floor(cx - rad - 1); x <= Math.ceil(cx + rad + 1); x++) {
        if (x < 0 || y < 0 || x >= width || y >= height) continue;
        const i = (y * width + x) * 4;
        if (value(pixels, i) >= DARK) continue; // (only inside the eye's own paint)
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / rad;
        const k = Math.max(0, Math.min(1, 1.4 - d)); // (a soft edge)
        if (!k) continue;
        for (let c = 0; c < 3; c++) out[i + c] = out[i + c] + (242 - out[i + c]) * k;
      }
  }
  return out;
}
