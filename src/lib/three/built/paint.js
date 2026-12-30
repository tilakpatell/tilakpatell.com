// A surface painted in code as a physical material: four pictures the same
// size drawn in step (its colour, its height, its roughness, how much of it
// is metal), so a rivet drawn once is bright, raised, smooth and metal in the
// same place, and from them the three maps a standard material takes: the
// colour, a normal map taken from the height, and one map of occlusion,
// roughness and metalness (red, green, blue: what three reads each from).
// The method is the owner’s reference station’s (its tex.js, in
// docs/superpowers/evidence/home-stations/README.md’s source), kept whole:
// tiles that repeat with no seam, wear put on the roughness, a cavity’s
// shade from the height.
//
// Nothing here knows three or a world; the pixel sums are pure and tested
// (paint.test.js), the drawing is the canvas’s. A seed paints the same
// picture every time.
//
//   noiseField(size, seed, base, octaves, gain) → Float32Array, size², 0 … 1: fractal value noise that
//     tiles (kept a page: the same field is asked for by many surfaces)
//   softened(height, size, passes) → the height blurred a little, wrapping (a relief’s edge a slope, not a step)
//   normalsOf(height, size, strength) → RGBA bytes, a tangent-space normal map of a height 0 … 1, wrapping
//   ormOf(height, rough, metal) → RGBA bytes: red the cavity’s shade, green the roughness, blue the metal
//   createPainter(size) → the painter:
//     base(c, h, r, m)   the whole tile one value a picture
//     fill(path, v), line(path, width, v), rect(x, y, w, h, v), circle(x, y, radius, v)
//       v: { c?, h?, r?, m?, a?, cap? }: a colour (a CSS colour), a height, a roughness and a metal
//       share (each 0 … 1, or a CSS colour), only the pictures named drawn; a: its opacity
//     blob(which, x, y, radius, value, alpha)   a soft round patch on one picture ('C', 'H', 'R', 'M'), wrapped
//     scratches(random, count, least, most, v, width)
//     noise({ c?, h?, r?, m? }, field)   a field added to the pictures named, each by its amount
//     colour → the colour picture’s 2D context, for what only it takes (lettering)
//     build({ normal, cut? }) → { size, colour, normal, orm, cut }: canvases; `cut` an alpha canvas of
//       the painter’s own making (a grating’s holes), passed through
//   SOFTEN: the passes a height is blurred by before its normals are taken

import { makeCanvas } from '../../canvas';
import { seeded } from '../../seeded';

export { seeded };
export const SOFTEN = 2;

const TAU = Math.PI * 2;
const clampByte = (v) => Math.max(0, Math.min(255, v)) | 0;
export const rgb = (r, g, b) => `rgb(${clampByte(r)},${clampByte(g)},${clampByte(b)})`;
const linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const tone = (hex, k = 1, add = 0) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return rgb(linear(((n >> 16) & 255) / 255) * 255 * k + add, linear(((n >> 8) & 255) / 255) * 255 * k + add, linear((n & 255) / 255) * 255 * k + add);
};
const grey = (v) => {
  const k = Math.max(0, Math.min(255, Math.round(v * 255)));
  return `rgb(${k},${k},${k})`;
};
const styleOf = (v) => (typeof v === 'number' ? grey(v) : v);

const fields = new Map();
export function noiseField(size, seed = 1, base = 4, octaves = 5, gain = 0.5) {
  const key = [size, seed, base, octaves, gain].join();
  const had = fields.get(key);
  if (had) return had;
  const out = new Float32Array(size * size);
  let amp = 1;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    const f = base << o;
    if (f > size / 2) break;
    const r = seeded(seed * 977 + o * 101);
    const lattice = new Float32Array(f * f);
    for (let i = 0; i < f * f; i++) lattice[i] = r();
    const cell = size / f;
    for (let y = 0; y < size; y++) {
      const gy = y / cell;
      const y0 = Math.floor(gy) % f;
      const y1 = (y0 + 1) % f;
      let ty = gy - Math.floor(gy);
      ty = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < size; x++) {
        const gx = x / cell;
        const x0 = Math.floor(gx) % f;
        const x1 = (x0 + 1) % f;
        let tx = gx - Math.floor(gx);
        tx = tx * tx * (3 - 2 * tx);
        const a = lattice[y0 * f + x0];
        const b = lattice[y0 * f + x1];
        const c = lattice[y1 * f + x0];
        const d = lattice[y1 * f + x1];
        out[y * size + x] += amp * ((a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty);
      }
    }
    total += amp;
    amp *= gain;
  }
  if (total > 0) for (let i = 0; i < out.length; i++) out[i] /= total;
  fields.set(key, out);
  return out;
}

// a 1-2-1 blur along x then y, wrapping, `passes` times (two is about a pixel’s spread)
export function softened(height, size, passes = SOFTEN) {
  let from = height;
  for (let p = 0; p < passes; p++) {
    const mid = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      const row = y * size;
      for (let x = 0; x < size; x++) mid[row + x] = (from[row + ((x - 1 + size) % size)] + 2 * from[row + x] + from[row + ((x + 1) % size)]) / 4;
    }
    const to = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      const up = ((y - 1 + size) % size) * size;
      const down = ((y + 1) % size) * size;
      const row = y * size;
      for (let x = 0; x < size; x++) to[row + x] = (mid[up + x] + 2 * mid[row + x] + mid[down + x]) / 4;
    }
    from = to;
  }
  return from;
}

// (a canvas’s rows run down the page and a texture’s v up it: the row above is the higher v)
export function normalsOf(height, size, strength = 2) {
  const out = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    const up = ((y - 1 + size) % size) * size;
    const down = ((y + 1) % size) * size;
    const row = y * size;
    for (let x = 0; x < size; x++) {
      const dx = (height[row + ((x + 1) % size)] - height[row + ((x - 1 + size) % size)]) * strength;
      const dy = (height[up + x] - height[down + x]) * strength;
      const il = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const i = (row + x) * 4;
      out[i] = (-dx * il * 0.5 + 0.5) * 255;
      out[i + 1] = (-dy * il * 0.5 + 0.5) * 255;
      out[i + 2] = (il * 0.5 + 0.5) * 255;
      out[i + 3] = 255;
    }
  }
  return out;
}

// the shade a cavity keeps: a height of nought at 0.45 of its light, full light from half way up
export const CAVITY = Object.freeze({ floor: 115 / 255, gain: 1.1 });
export function ormOf(height, rough, metal) {
  const n = height.length;
  const out = new Uint8ClampedArray(n * 4);
  for (let j = 0, i = 0; j < n; j++, i += 4) {
    out[i] = Math.min(255, (CAVITY.floor + height[j] * CAVITY.gain) * 255);
    out[i + 1] = rough[j] * 255;
    out[i + 2] = metal[j] * 255;
    out[i + 3] = 255;
  }
  return out;
}

const PICTURES = ['C', 'H', 'R', 'M'];
const KEY = { C: 'c', H: 'h', R: 'r', M: 'm' };

export function createPainter(size) {
  const S = size;
  const ctx = {};
  for (const k of PICTURES) ctx[k] = makeCanvas(S, S).getContext('2d', { willReadFrequently: true });
  // one channel of a picture as 0 … 1
  const read = (k) => {
    const d = ctx[k].getImageData(0, 0, S, S).data;
    const out = new Float32Array(S * S);
    for (let j = 0, i = 0; j < out.length; j++, i += 4) out[j] = d[i] / 255;
    return out;
  };
  const draw = (path, v, stroke, width) => {
    for (const k of PICTURES) {
      const value = v[KEY[k]];
      if (value === undefined) continue;
      const c = ctx[k];
      c.save();
      c.globalAlpha = v.a ?? 1;
      c.beginPath();
      path(c);
      if (stroke) {
        c.strokeStyle = styleOf(value);
        c.lineWidth = width;
        c.lineCap = v.cap ?? 'butt';
        c.stroke();
      } else {
        c.fillStyle = styleOf(value);
        c.fill();
      }
      c.restore();
    }
  };
  const p = {
    size: S,
    colour: ctx.C,
    fill: (path, v) => draw(path, v, false),
    line: (path, width, v) => draw(path, v, true, width),
    rect: (x, y, w, h, v) => draw((c) => c.rect(x, y, w, h), v, false),
    circle: (x, y, radius, v) => draw((c) => c.arc(x, y, radius, 0, TAU), v, false),
    base: (c, h, r, m) => p.rect(0, 0, S, S, { c, h, r, m }),
    blob(which, x, y, radius, value, alpha) {
      const c = ctx[which];
      const colour = styleOf(value);
      for (const ox of [-S, 0, S])
        for (const oy of [-S, 0, S]) {
          const cx = x + ox;
          const cy = y + oy;
          if (cx + radius < 0 || cx - radius > S || cy + radius < 0 || cy - radius > S) continue;
          const g = c.createRadialGradient(cx, cy, 0, cx, cy, radius);
          g.addColorStop(0, colour);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          c.save();
          c.globalAlpha = alpha;
          c.fillStyle = g;
          c.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
          c.restore();
        }
    },
    scratches(random, count, least, most, v, width = 1) {
      for (let i = 0; i < count; i++) {
        const x = random() * S;
        const y = random() * S;
        const a = random() * TAU;
        const l = least + random() * (most - least);
        const bend = (random() - 0.5) * l * 0.3;
        const w = width * (0.5 + random());
        const alpha = (v.a ?? 1) * (0.3 + random() * 0.7);
        p.line(
          (c) => {
            c.moveTo(x, y);
            c.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + bend, y + Math.sin(a) * l * 0.5 - bend, x + Math.cos(a) * l, y + Math.sin(a) * l);
          },
          w,
          { ...v, a: alpha },
        );
      }
    },
    noise(amount, field) {
      for (const k of PICTURES) {
        const a = amount[KEY[k]];
        if (!a) continue;
        const img = ctx[k].getImageData(0, 0, S, S);
        const d = img.data;
        for (let i = 0, j = 0; i < d.length; i += 4, j++) {
          const n = (field[j] - 0.5) * 2 * a * 255;
          d[i] += n;
          d[i + 1] += n;
          d[i + 2] += n;
        }
        ctx[k].putImageData(img, 0, 0);
      }
    },
    // one picture’s bytes, to change by hand and put back (a roughness clamped, a veining added)
    edit(which, change) {
      const img = ctx[which].getImageData(0, 0, S, S);
      change(img.data);
      ctx[which].putImageData(img, 0, 0);
    },
    build({ normal = 2, cut = null } = {}) {
      const height = softened(read('H'), S);
      const put = (bytes) => {
        const canvas = makeCanvas(S, S);
        const c = canvas.getContext('2d');
        const img = c.createImageData(S, S);
        img.data.set(bytes);
        c.putImageData(img, 0, 0);
        return canvas;
      };
      return { size: S, colour: ctx.C.canvas, normal: put(normalsOf(height, S, normal)), orm: put(ormOf(height, read('R'), read('M'))), cut };
    },
  };
  return p;
}
