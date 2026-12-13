// What flickers in a run of frames, as plain numbers (no browser, so it's
// tested in Node): for scripts/dickansh-flicker.mjs.
//
// A pixel that something moves across smoothly changes one way for a few
// frames; a pixel that flickers (a leaf's cut-out edge shimmering, two
// surfaces fighting in depth, a model swapped for its lighter cut and back,
// a sprite sorted in front and then behind) changes one way and straight
// back. So a flicker is counted as a reversal: a change of more than
// `threshold` (lightness, 0 to 255) from one frame to the next, followed at
// once by one as large the other way.
//
// reversals(frames, { threshold }) → { count: Uint16Array (a pixel's
//   reversals), share (the share of pixels with any), mean (reversals a pixel
//   a frame pair, over all of them) }
// cells(count, w, h, n) → [{ x, y, share }] the frame cut into n × n cells,
//   each with the share of its pixels that reversed, the worst first
// heat(rgba, count, w, h) → a copy of the frame, dimmed and grey, with every
//   pixel that reversed in red, brighter the more it did (to look at)

export function reversals(frames, { threshold = 12 } = {}) {
  const n = frames[0].length;
  const count = new Uint16Array(n);
  let total = 0;
  let any = 0;
  for (let i = 0; i < n; i++) {
    let c = 0;
    let was = 0; // (the last frame-to-frame change past the threshold, -1, 0 or 1, if it was the one just before)
    for (let k = 1; k < frames.length; k++) {
      const d = frames[k][i] - frames[k - 1][i];
      const s = d > threshold ? 1 : d < -threshold ? -1 : 0;
      if (s && was && s !== was) c += 1;
      was = s;
    }
    count[i] = c;
    total += c;
    if (c) any += 1;
  }
  const pairs = Math.max(1, frames.length - 2);
  return { count, share: any / n, mean: total / (n * pairs) };
}

export function cells(count, w, h, n = 8) {
  const out = [];
  for (let cy = 0; cy < n; cy++)
    for (let cx = 0; cx < n; cx++) {
      const [x0, x1] = [Math.floor((cx * w) / n), Math.floor(((cx + 1) * w) / n)];
      const [y0, y1] = [Math.floor((cy * h) / n), Math.floor(((cy + 1) * h) / n)];
      let hit = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (count[y * w + x]) hit += 1;
      out.push({ x: cx, y: cy, share: hit / Math.max(1, (x1 - x0) * (y1 - y0)) });
    }
  return out.sort((a, b) => b.share - a.share);
}

export function heat(rgba, count, w, h) {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const L = 0.2126 * rgba[i * 4] + 0.7152 * rgba[i * 4 + 1] + 0.0722 * rgba[i * 4 + 2];
    const g = L * 0.45;
    const c = count[i];
    out[i * 4] = c ? Math.min(255, 150 + c * 35) : g;
    out[i * 4 + 1] = c ? 20 : g;
    out[i * 4 + 2] = c ? 20 : g;
    out[i * 4 + 3] = 255;
  }
  return out;
}
