// The bar's numbers for a picture (issue #3001, comment 7774508180: the
// hangar and the deck against the ice world): how dark its darks go, how far
// its light spreads, how saturated it is and how much fine detail it holds.
// A faded picture is one whose darkest 1 % sits high and whose spread is
// narrow: a milky veil over everything. Pure: the driver
// (scripts/air-film-survey.mjs) reads the files and scales them to BAR.width.
//
//   luma(r, g, b) → 0 … 1, Rec. 709 weights over the 8-bit (encoded) values
//   percentile(sorted, share) → the value at that share of a sorted list
//   filmMeasure({ data, width, height, channels }) → { dark, median, bright,
//     spread, saturation, detail }: dark and bright the 1st and 99th
//     percentiles of luma, spread their difference, saturation the mean of
//     (max − min) / max over pixels, detail the mean |4-neighbour Laplacian|
//     of luma over the inside
//   misses(m) → the names of the bar's numbers `m` falls short of

export const BAR = Object.freeze({ dark: 0.06, spread: 0.8, detail: 0.05, width: 1400 });

export const luma = (r, g, b) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

export function percentile(sorted, share) {
  const i = Math.min(sorted.length - 1, Math.max(0, Math.round(share * (sorted.length - 1))));
  return sorted[i];
}

export function filmMeasure({ data, width, height, channels = 3 }) {
  const n = width * height;
  const L = new Float32Array(n);
  let sat = 0;
  for (let i = 0; i < n; i++) {
    const r = data[i * channels], g = data[i * channels + 1], b = data[i * channels + 2];
    L[i] = luma(r, g, b);
    const mx = Math.max(r, g, b);
    if (mx > 0) sat += (mx - Math.min(r, g, b)) / mx;
  }
  let lap = 0, k = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      lap += Math.abs(4 * L[i] - L[i - 1] - L[i + 1] - L[i - width] - L[i + width]);
      k++;
    }
  }
  const sorted = L.slice().sort();
  const dark = percentile(sorted, 0.01), bright = percentile(sorted, 0.99);
  return { dark, median: percentile(sorted, 0.5), bright, spread: bright - dark, saturation: sat / n, detail: k ? lap / k : 0 };
}

export function misses(m) {
  const out = [];
  if (m.dark >= BAR.dark) out.push('dark');
  if (m.spread < BAR.spread) out.push('spread');
  if (m.detail < BAR.detail) out.push('detail');
  return out;
}
