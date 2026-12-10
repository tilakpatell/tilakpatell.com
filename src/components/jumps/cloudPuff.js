// The puff a wisp of the way down is cut from (WayCover.jsx, arrival.js): a billow of cloud
// painted once, a fractal of value noise over a soft fall-off from its middle, so its edge
// breaks up into billows rather than fading as a disc, and lit from above, its tops bright and
// its undersides in a pale shade. `puffAt` is pure and tested; `paintPuff` draws it into a
// canvas each wisp copies (the browser composites them; nothing is painted again as they fall).

export const PUFF = Object.freeze({
  size: 192, // px a side
  octaves: 5,
  seed: 11,
});

const hash = (x, y, s) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const smooth = (t) => t * t * (3 - 2 * t);

function noise(x, y, s) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = smooth(x - xi);
  const v = smooth(y - yi);
  const a = hash(xi, yi, s);
  const b = hash(xi + 1, yi, s);
  const c = hash(xi, yi + 1, s);
  const d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// fBm in [0, 1]: each octave twice as fine and half as strong
function fbm(x, y, s) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let f = 1;
  for (let o = 0; o < PUFF.octaves; o++) {
    sum += amp * noise(x * f, y * f, s + o * 31);
    norm += amp;
    amp *= 0.5;
    f *= 2;
  }
  return sum / norm;
}

const clamp01 = (x) => Math.min(1, Math.max(0, x));

// The puff at (u, v) in [0, 1]²: { a, its cover; l, its light }.
export function puffAt(u, v) {
  const dx = (u - 0.5) * 2;
  const dy = (v - 0.5) * 2;
  const r = Math.hypot(dx, dy);
  if (r >= 1) return { a: 0, l: 0 };
  const n = fbm(u * 4, v * 4, PUFF.seed);
  // (the fall-off, pushed in and out by the noise: billows at the edge, solid in the middle)
  const body = 1 - r + (n - 0.5) * 0.9;
  const a = clamp01(smooth(clamp01(body * 1.6)) * (1 - r * r));
  // (the light: from above, and on what stands out of the cloud)
  const l = clamp01(0.55 - dy * 0.3 + (n - 0.5) * 0.8);
  return { a, l };
}

// The puff drawn into a canvas, white where it is lit and grey in its shade.
export function paintPuff(doc = document) {
  const s = PUFF.size;
  const canvas = doc.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const g = canvas.getContext('2d');
  if (!g) return canvas;
  const img = g.createImageData(s, s);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const { a, l } = puffAt((x + 0.5) / s, (y + 0.5) / s);
      const k = (y * s + x) * 4;
      // (white where the sun is on it, a pale cool grey in its shade: lighter than the deck it
      // falls through, whatever its colour, as cloud seen from inside is)
      const grey = Math.round(192 + 63 * l);
      img.data[k] = grey;
      img.data[k + 1] = Math.min(255, grey + 3);
      img.data[k + 2] = Math.min(255, grey + 8);
      img.data[k + 3] = Math.round(a * 255);
    }
  }
  g.putImageData(img, 0, 0);
  return canvas;
}
