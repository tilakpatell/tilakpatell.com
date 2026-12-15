// What a hull's pixels say, from two frames of the same view: one with the
// hull drawn and one with it hidden. A pixel that moved is the hull's.
//
//   hullStats(withHull, without, { channels = 3, moved = 12 }) → {
//     pixels, share          the hull's pixels, and their share of the frame
//     clipped                the share with every channel at 250 or over (white, no detail left)
//     crushed                the share with every channel at 5 or under (black, no detail left)
//     p01 … p99              centiles of linear luminance (Rec. 709), 0 … 1
//     contrast               p90 over p10: the lit plate against the trench
//     mean                   the mean of the display values' luminance, 0 … 255
//     saturation             the mean HSV saturation, 0 … 1
//     histogram              sixteen equal bins of display luminance, each a share
//   }
//   CLIP: the most of a sunlit hull that may clip (the review's bar, 2%)
//
// A photograph of a pale grey painted hull in hard sun, exposed for the hull
// (docs/superpowers/evidence/destroyer-hull/README.md works these out): the
// sunlit paint near the display's 60 to 75%, nothing clipped but glints (under
// 1%), the shade two to four stops under the lit plate, so p90 over p10 of 6
// to 20 in space (no sky to fill the shade) and 3 to 6 in air.
export const CLIP = 0.02;

const lin = (v) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const LIN = Float64Array.from({ length: 256 }, (_, i) => lin(i));

export function hullStats(withHull, without, { channels = 3, moved = 12 } = {}) {
  const n = Math.min(withHull.length, without.length) / channels;
  const lum = [];
  const histogram = new Array(16).fill(0);
  let clipped = 0, crushed = 0, sat = 0, mean = 0;
  for (let i = 0; i < n; i++) {
    const o = i * channels;
    const r = withHull[o], g = withHull[o + 1], b = withHull[o + 2];
    if (Math.abs(r - without[o]) + Math.abs(g - without[o + 1]) + Math.abs(b - without[o + 2]) < moved) continue;
    const hi = Math.max(r, g, b), lo = Math.min(r, g, b);
    if (lo >= 250) clipped++;
    if (hi <= 5) crushed++;
    sat += hi ? (hi - lo) / hi : 0;
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    mean += y;
    histogram[Math.min(15, Math.floor(y / 16))]++;
    lum.push(0.2126 * LIN[r] + 0.7152 * LIN[g] + 0.0722 * LIN[b]);
  }
  const pixels = lum.length;
  if (!pixels) return { pixels: 0, share: 0, clipped: 0, crushed: 0, p01: 0, p10: 0, p50: 0, p90: 0, p99: 0, contrast: 0, mean: 0, saturation: 0, histogram };
  lum.sort((a, b) => a - b);
  const at = (q) => lum[Math.min(pixels - 1, Math.floor(q * pixels))];
  const p10 = at(0.1), p90 = at(0.9);
  return {
    pixels, share: pixels / n, clipped: clipped / pixels, crushed: crushed / pixels,
    p01: at(0.01), p10, p50: at(0.5), p90, p99: at(0.99),
    contrast: p90 / Math.max(p10, 1 / 4096), mean: mean / pixels, saturation: sat / pixels,
    histogram: histogram.map((h) => +(h / pixels).toFixed(4)),
  };
}
