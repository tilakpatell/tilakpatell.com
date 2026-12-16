// What a nebula's colour and its figure are measured by, on plain pixel
// buffers (RGBA, row by row), so each is tested without a browser and the
// same code reads a photograph and a frame (scripts/lib/nebula-shots.mjs's
// `round`, scripts/nebula-photo.mjs):
//
// colourOf(img, mask) → { n, white, hue, coloured }: over the mask's pixels,
//   the share with any channel at 250 or more (clipped: a photograph of gas
//   keeps under 1 %), and the hue's spread, the circular standard deviation
//   in radians of the hue of those whose saturation is over 0.15 (one colour
//   reads near 0, hydrogen's red beside oxygen's teal over 1); coloured is
//   the share over that saturation. Null hue when none is.
// figureOf(light, width) → { px, fill, rimSpread } or null: whether a figure
//   reads as a disc or a ring. `light` is a number a pixel (a cloud's own
//   light: the frame less the same frame without it); its bright part is
//   what is over a quarter of its 95th percentile. From that part's middle,
//   in 180 directions, how far its farthest bright pixel is: `fill` is the
//   bright pixels over the area those reaches enclose (a disc 1, a filled
//   oval of filaments over a half, the Cygnus Loop's arcs 0.23), and
//   `rimSpread` the reaches' standard deviation over their mean (a ring or a
//   disc 0, an oval 0.2, the Cygnus Loop 0.48: its arcs at their own
//   distances with gaps between). Null under 400 bright pixels.
// skyOf(img, mask, { star }) → { black, stars, starSaturation }: away from the
//   mask, the mean level of what is not a star (luminance under `star`), how
//   many pixels are stars, and their mean saturation (white stars: near 0).
const lum = (d, i) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
const saturation = (r, g, b) => {
  const most = Math.max(r, g, b);
  return most ? (most - Math.min(r, g, b)) / most : 0;
};

export function colourOf(img, mask) {
  let n = 0, white = 0, x = 0, y = 0, k = 0;
  for (let p = 0; p < mask.length; p++) {
    if (!mask[p]) continue;
    n++;
    const r = img[p * 4], g = img[p * 4 + 1], b = img[p * 4 + 2];
    const most = Math.max(r, g, b), d = most - Math.min(r, g, b);
    if (most >= 250) white++;
    if (!most || d / most <= 0.15) continue;
    const h = (Math.PI / 3) * (most === r ? ((g - b) / d) % 6 : most === g ? (b - r) / d + 2 : (r - g) / d + 4);
    x += Math.cos(h);
    y += Math.sin(h);
    k++;
  }
  if (!n) return { n: 0, white: 0, hue: null, coloured: 0 };
  return { n, white: white / n, hue: k ? Math.sqrt(-2 * Math.log(Math.min(1, Math.max(Math.hypot(x, y) / k, 1e-12)))) : null, coloured: k / n };
}

export function skyOf(img, mask, { star = 120 } = {}) {
  let dark = 0, level = 0, stars = 0, sat = 0;
  for (let p = 0; p < mask.length; p++) {
    if (mask[p]) continue;
    const l = lum(img, p * 4);
    if (l < star) {
      dark++;
      level += l;
    } else {
      stars++;
      sat += saturation(img[p * 4], img[p * 4 + 1], img[p * 4 + 2]);
    }
  }
  return { black: dark ? level / dark : 0, stars, starSaturation: stars ? sat / stars : 0 };
}

export function figureOf(light, width, { bins = 180, least = 400 } = {}) {
  const sorted = Array.from(light).filter((l) => l > 0).sort((a, b) => a - b);
  if (sorted.length < least) return null;
  const level = 0.25 * sorted[Math.floor(sorted.length * 0.95)];
  let n = 0, mx = 0, my = 0;
  for (let p = 0; p < light.length; p++) {
    if (!(light[p] >= level)) continue;
    n++;
    mx += p % width;
    my += Math.floor(p / width);
  }
  if (n < least) return null;
  mx /= n;
  my /= n;
  const far = new Float64Array(bins);
  for (let p = 0; p < light.length; p++) {
    if (!(light[p] >= level)) continue;
    const dx = (p % width) - mx, dy = Math.floor(p / width) - my;
    const b = Math.floor(((Math.atan2(dy, dx) + Math.PI) / (2 * Math.PI)) * bins) % bins;
    far[b] = Math.max(far[b], Math.hypot(dx, dy) + 0.5);
  }
  let area = 0, sum = 0;
  for (const f of far) {
    area += (Math.PI / bins) * f * f;
    sum += f;
  }
  const mean = sum / bins;
  let sq = 0;
  for (const f of far) sq += (f - mean) ** 2;
  return { px: n, fill: Math.min(1, n / area), rimSpread: Math.sqrt(sq / bins) / mean };
}
