// How light or dark a picture reads, from its pixels: the display's own sRGB
// values taken back to linear light and weighed as Rec. 709 luminance. Pure,
// tested beside it; scripts/station-light.mjs reads pictures through it.
//
//   linear(v)                        → one sRGB channel (0–255) as linear light (0–1)
//   luminanceStats(rgb, channels)    → { mean, median, dark, clipped } over raw pixels (dark: the share under
//                                      0.02 linear; clipped: the share with any channel at 250 or more)

const LUT = new Float64Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  LUT[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export const linear = (v) => LUT[Math.max(0, Math.min(255, Math.round(v)))];

export const DARK = 0.02;
export const CLIP = 250;

export function luminanceStats(rgb, channels = 3) {
  const n = Math.floor(rgb.length / channels);
  if (!n) return { mean: 0, median: 0, dark: 0, clipped: 0 };
  const bins = new Uint32Array(1024);
  let sum = 0;
  let dark = 0;
  let clipped = 0;
  for (let i = 0; i < n * channels; i += channels) {
    const r = rgb[i];
    const g = rgb[i + 1];
    const b = rgb[i + 2];
    const y = 0.2126 * LUT[r] + 0.7152 * LUT[g] + 0.0722 * LUT[b];
    sum += y;
    if (y < DARK) dark++;
    if (r >= CLIP || g >= CLIP || b >= CLIP) clipped++;
    bins[Math.min(1023, Math.floor(y * 1024))]++;
  }
  let seen = 0;
  let median = 0;
  for (let k = 0; k < 1024; k++) {
    seen += bins[k];
    if (seen >= n / 2) {
      median = (k + 0.5) / 1024;
      break;
    }
  }
  const round = (x) => Number(x.toFixed(4));
  return { mean: round(sum / n), median: round(median), dark: round(dark / n), clipped: round(clipped / n) };
}
