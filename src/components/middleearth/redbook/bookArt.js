// The Red Book’s binding, painted: what ./book3d.js wraps round its boards,
// spine and pages. Each tooled surface comes as three canvases from one
// drawing of its tooling: the leather’s colour, the tooling pressed into the
// grain as a normal map, and where the gold leaf lies (white) for the
// material’s metal (./mats.js’s `tooled`). Leather is goatskin dyed red and
// rubbed by a century of hobbits’ hands: browner where it is worn at the
// edges and the corners, darker where the tools pressed it, and the gold
// itself worn through in places. Nothing here is a picture of anyone’s
// binding; the tooling is the site’s own.
//
//   coverArt(w, h, { seed }) → { colour, normal, gilt }   (the front board, spine side at the left)
//   spineArt(w, h, { bands }) → { colour, normal, gilt }  (x head to tail, y across the back)
//   leatherArt(size) → { colour, normal }                  (plain, to tile: the turn-ins, the board edges)
//   edgeArt(w, h) → canvas                                 (the pages’ edges: lines of leaves, aged)
//   paperArt(size) → canvas                                (a leaf’s own paper)
//   bandArt() → canvas                                     (the headband’s silk, wound)

import { clamp01, fbm, makeCanvas, makeNoise, mix, normalFromField } from '../../../lib/paint';
import { rand } from './paint';

const LEATHER = [122, 27, 20];
const RUBBED = [92, 44, 28]; // worn through the dye, toward the hide’s brown
const GOLD = [222, 178, 92];
const SERIF = 'Cinzel, Georgia, serif';
const ITALIC = 'Georgia, serif';

// a field read from a canvas's red channel, 0…1
function fieldOf(canvas) {
  const { width: w, height: h } = canvas;
  const d = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  const f = new Float32Array(w * h);
  for (let i = 0; i < f.length; i++) f[i] = d[i * 4] / 255;
  return f;
}
// a canvas with its drawing blurred a little (a tool's edge is rounded, not cut)
function softened(src, px) {
  const c = makeCanvas(src.width, src.height);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.filter = `blur(${px}px)`;
  ctx.drawImage(src, 0, 0);
  return c;
}
// a black canvas to tool on, white strokes
function toolCanvas(w, h) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = ctx.fillStyle = '#fff';
  ctx.lineCap = ctx.lineJoin = 'round';
  return { c, ctx };
}

// the leather's grain at a small size, to be laid over a large one: goat's
// pebbled grain is cells, not noise
function grainTile(size, seed) {
  const n = makeNoise(seed);
  const f = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const pebble = 1 - Math.abs(fbm(n, u * 18, v * 18, { period: 18, octaves: 2 }) * 2 - 1);
      const fine = fbm(n, u * 64 + 9, v * 64, { period: 64, octaves: 2 });
      f[y * size + x] = pebble * 0.7 + fine * 0.3;
    }
  return f;
}

// colour, normal and gilt from a tooling drawing (`tool`: pressed; `gold`:
// laid with leaf), over grain and wear. `edge` (0…1 of the shorter side):
// how far in from the edges the rubbing reaches.
function finish(w, h, tool, gold, { seed = 1, edge = 0.06, depth = 0.55, strength = 3.2 } = {}) {
  const pressed = fieldOf(softened(tool, Math.max(0.6, w / 900)));
  const leaf = fieldOf(softened(gold, Math.max(0.4, w / 1400)));
  const tile = 128;
  const grain = grainTile(tile, seed);
  const n = makeNoise(seed + 11);
  const height = new Float32Array(w * h);
  const colour = makeCanvas(w, h);
  const gilt = makeCanvas(w, h);
  const cctx = colour.getContext('2d');
  const gctx = gilt.getContext('2d');
  const ci = cctx.createImageData(w, h);
  const gi = gctx.createImageData(w, h);
  const aspect = h / w;
  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const i = y * w + x;
      const gr = grain[(Math.floor(v * h * 0.9) % tile) * tile + (Math.floor(u * w * 0.9) % tile)];
      const mottle = fbm(n, u * 5, v * 5 * aspect, { octaves: 3 });
      // the rubbing: at the edges, most at the corners, unevenly
      const dx = Math.min(u, 1 - u);
      const dy = Math.min(v, 1 - v) * aspect;
      const near = Math.min(dx, dy);
      const corner = Math.hypot(Math.max(0, edge * 1.6 - dx), Math.max(0, edge * 1.6 - dy)) / (edge * 1.6);
      const wear = clamp01((1 - near / edge) * 0.8 + corner * 0.7 + (mottle - 0.5) * 0.6) * (0.7 + gr * 0.3);
      const scuff = clamp01((fbm(n, u * 30 + 3, v * 30 * aspect, { octaves: 2 }) - 0.72) * 4);
      const p = pressed[i];
      // the gold, worn off where hands rubbed and in the odd fleck
      const lost = clamp01(wear * 1.2 + (fbm(n, u * 90, v * 90 * aspect, { octaves: 1 }) - 0.62) * 3);
      const g = clamp01(leaf[i] * 1.3) * (1 - lost);
      height[i] = gr * 0.35 + mottle * 0.15 - p * depth - scuff * 0.08 + g * 0.06;
      const shade = (0.78 + mottle * 0.35) * (0.9 + gr * 0.12) * (1 - p * 0.28);
      const o = i * 4;
      for (let k = 0; k < 3; k++) {
        const hide = mix(LEATHER[k], RUBBED[k], clamp01(wear + scuff * 0.5)) * shade;
        ci.data[o + k] = mix(hide, GOLD[k] * (0.85 + gr * 0.2), g);
      }
      ci.data[o + 3] = 255;
      gi.data[o] = gi.data[o + 1] = gi.data[o + 2] = g * 255;
      gi.data[o + 3] = 255;
    }
  }
  cctx.putImageData(ci, 0, 0);
  gctx.putImageData(gi, 0, 0);
  return { colour, normal: normalFromField(height, w, h, strength * (w / 1024)), gilt };
}

// a fillet: a ruled line round a box, in 0…1 of the canvas
function fillet(ctx, w, h, inset, width, aspect) {
  const ix = inset * w;
  const iy = inset * w * (aspect ? 1 : h / w);
  ctx.lineWidth = width * w;
  ctx.strokeRect(ix, iy, w - ix * 2, h - iy * 2);
}
// a corner piece: a leaf on a curling stem, and three dots, turned to its corner
function fleuron(ctx, x, y, s, turn) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.lineWidth = s * 0.07;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(s * 0.5, 0, s * 0.7, s * 0.3, s * 0.45, s * 0.55);
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(0, s * 0.5, s * 0.3, s * 0.7, s * 0.55, s * 0.45);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(s * 0.52, s * 0.52, s * 0.16, s * 0.07, Math.PI / 4, 0, Math.PI * 2);
  ctx.fill();
  for (const [a, b] of [[0.95, 0.2], [0.2, 0.95], [0.8, 0.8]]) {
    ctx.beginPath();
    ctx.arc(s * a, s * b, s * 0.06, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
function words(ctx, text, x, y, size, { font = SERIF, weight = 700, italic = false } = {}) {
  ctx.font = `${italic ? 'italic ' : ''}${weight} ${Math.round(size)}px ${font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

export function coverArt(w, h, { seed = 41 } = {}) {
  const tool = toolCanvas(w, h);
  const gold = toolCanvas(w, h);
  const both = (fn) => {
    fn(tool.ctx);
    fn(gold.ctx);
  };
  // the frames: a broad fillet and a fine one in gold, a blind line inside them
  both((c) => fillet(c, w, h, 0.07, 0.009, true));
  both((c) => fillet(c, w, h, 0.095, 0.0032, true));
  fillet(tool.ctx, w, h, 0.125, 0.004, true);
  // a row of small stamped dots along the inner frame
  const ix = 0.11 * w;
  both((c) => {
    for (let x = ix + 0.02 * w; x < w - ix - 0.01 * w; x += 0.022 * w)
      for (const y of [ix, h - ix]) {
        c.beginPath();
        c.arc(x, y, 0.0035 * w, 0, Math.PI * 2);
        c.fill();
      }
  });
  // the corners
  const s = 0.11 * w;
  const k = 0.135 * w;
  for (const [x, y, t] of [[k, k, 0], [w - k, k, Math.PI / 2], [w - k, h - k, Math.PI], [k, h - k, -Math.PI / 2]]) both((c) => fleuron(c, x, y, s, t));
  // the title, and who wrote it
  both((c) => {
    words(c, 'THERE AND', w / 2, h * 0.27, w * 0.085);
    words(c, 'BACK AGAIN', w / 2, h * 0.345, w * 0.085);
    words(c, 'The Red Book of Westmarch', w / 2, h * 0.425, w * 0.04, { font: ITALIC, weight: 500, italic: true });
    words(c, 'by Bilbo and Frodo Baggins', w / 2, h * 0.84, w * 0.036, { font: ITALIC, weight: 500, italic: true });
  });
  // the Ring, a band round a star of eight points (the star blind, the band in gold)
  const cx = w / 2;
  const cy = h * 0.6;
  const r = w * 0.11;
  both((c) => {
    c.lineWidth = w * 0.009;
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.stroke();
    c.lineWidth = w * 0.003;
    c.beginPath();
    c.arc(cx, cy, r * 1.14, 0, Math.PI * 2);
    c.stroke();
  });
  tool.ctx.lineWidth = w * 0.005;
  tool.ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 ? r * 0.32 : r * 0.78;
    tool.ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  tool.ctx.closePath();
  tool.ctx.stroke();
  // a hand's mark: the leather pressed a little where it is always held, by the fore edge
  const wobble = rand(seed);
  tool.ctx.globalAlpha = 0.12;
  for (let i = 0; i < 3; i++) {
    tool.ctx.beginPath();
    tool.ctx.ellipse(w * (0.9 + wobble() * 0.04), h * (0.48 + wobble() * 0.1), w * 0.05, h * 0.06, 0, 0, Math.PI * 2);
    tool.ctx.fill();
  }
  return finish(w, h, tool.c, gold.c, { seed, edge: 0.07 });
}

// the spine: raised bands across it (`bands`, 0…1 along it, head to tail),
// a pair of gilt lines either side of each, the title in the second panel,
// the Ring in the fourth and a small flower in the rest
export function spineArt(w, h, { bands }) {
  const tool = toolCanvas(w, h);
  const gold = toolCanvas(w, h);
  const both = (fn) => {
    fn(tool.ctx);
    fn(gold.ctx);
  };
  const line = (c, x, width) => {
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(x, h * 0.06);
    c.lineTo(x, h * 0.94);
    c.stroke();
  };
  both((c) => {
    for (const b of bands)
      for (const d of [-0.016, 0.016]) line(c, (b + d) * w, w * 0.0024);
    for (const b of [0.018, 0.982]) line(c, b * w, w * 0.0035);
  });
  const panels = [0, ...bands, 1];
  const mid = (i) => ((panels[i] + panels[i + 1]) / 2) * w;
  const across = (c, i, draw) => {
    c.save();
    c.translate(mid(i), h / 2);
    c.rotate(Math.PI / 2);
    draw(c);
    c.restore();
  };
  both((c) => {
    across(c, 1, (k) => words(k, 'RED BOOK', 0, 0, h * 0.11));
    across(c, 3, (k) => {
      k.lineWidth = h * 0.045;
      k.beginPath();
      k.arc(0, 0, h * 0.22, 0, Math.PI * 2);
      k.stroke();
    });
    for (const i of [0, 2, 4, 5])
      across(c, i, (k) => {
        for (let p = 0; p < 4; p++) {
          k.beginPath();
          k.ellipse(0, -h * 0.09, h * 0.035, h * 0.09, 0, 0, Math.PI * 2);
          k.fill();
          k.rotate(Math.PI / 2);
        }
        k.beginPath();
        k.arc(0, 0, h * 0.04, 0, Math.PI * 2);
        k.fill();
      });
  });
  return finish(w, h, tool.c, gold.c, { seed: 77, edge: 0.04, strength: 2.4 });
}

export function leatherArt(size = 256) {
  const blank = toolCanvas(size, size).c;
  const { colour, normal } = finish(size, size, blank, blank, { seed: 9, edge: 0.001 });
  return { colour, normal };
}

// the pages' edges: the leaves' lines, the paper aged darker toward the
// outsides, foxed in spots, and a little dirtier at the head
export function edgeArt(w = 512, h = 256) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const n = makeNoise(5);
  const r = rand(23);
  const lines = new Float32Array(h);
  for (let y = 0; y < h; y++) lines[y] = 0.82 + r() * 0.18 - (y % 3 === 0 ? 0.12 : 0);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const v = y / h;
      const age = 1 - Math.min(1, Math.min(u, 1 - u) * 9) * 0.12 - fbm(n, u * 6, v * 3, { octaves: 2 }) * 0.1;
      const fox = clamp01((fbm(n, u * 40 + 7, v * 20, { octaves: 2 }) - 0.7) * 5) * 0.25;
      const deckle = 0.96 + fbm(n, u * 140, v * 2, { octaves: 1 }) * 0.06;
      const k = lines[y] * age * deckle;
      const o = (y * w + x) * 4;
      img.data[o] = 236 * k - fox * 60;
      img.data[o + 1] = 222 * k - fox * 90;
      img.data[o + 2] = 184 * k - fox * 120;
      img.data[o + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  return c;
}

// a leaf's own paper: laid lines, fibres, and the cream of rag paper
export function paperArt(size = 256) {
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const n = makeNoise(13);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const laid = 0.985 + Math.sin(v * size * 0.9) * 0.012;
      const fibre = fbm(n, u * 24, v * 96, { period: 24, octaves: 3 }) * 0.08;
      const k = laid * (0.94 + fibre);
      const o = (y * size + x) * 4;
      img.data[o] = 240 * k;
      img.data[o + 1] = 228 * k;
      img.data[o + 2] = 196 * k;
      img.data[o + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  return c;
}

// the headband: silk wound red and gold over a core, the wraps slanting
export function bandArt() {
  const w = 128;
  const h = 16;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  for (let x = -h; x < w + h; x += 8) {
    ctx.fillStyle = (x / 8) % 2 ? '#c9a24a' : '#8e1d18';
    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.lineTo(x + 4, 0);
    ctx.lineTo(x + 8, 0);
    ctx.lineTo(x + 4, h);
    ctx.fill();
  }
  return c;
}
