// The temple gate's carving, painted on canvases: grey granite speckled
// black, white and pink, and cut in relief. The relief is drawn as a height
// (bright stands out), and both pictures come from it: the colour darkened
// in the cuts where dust and soot sit, and a normal map from its slope
// (./surfaces.js's reliefOf), so a pillar's panel catches the lamps' light
// across its figure and a beam's frieze of geese stands off the stone.
//
// panels() → { map, normalMap }: four panels in a 2 × 2 sheet (a dancer, a
//   lotus, a rearing yali, a creeper), each with its raised frame; a box's
//   UVs pick one with ./craft-style offsets (panelUV)
// granite() → the plain stone's colour, a tile GRANITE_M metres a side
// flags() → { map, normalMap }: the forecourt's slabs, FLAGS_M metres a tile
// frieze() → { map, normalMap }: a band of hamsas and creeper that repeats
//   along its length, FRIEZE_M metres a repeat
// panelUV(geo, cell) → the box geometry with every face showing panel `cell`

import * as THREE from 'three';
import { anisotropyFor } from '../../lib/three/textures';
import { reliefOf } from './surfaces';
import { rng } from './textures';

export const FRIEZE_M = 1.6;

function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })];
}

// granite's grain, over the relief: grey, the cuts darker
function stone(height, seed) {
  const { width: w, height: h } = height;
  const [c, g] = canvas(w, h);
  const r = rng(seed);
  g.fillStyle = '#8c8782';
  g.fillRect(0, 0, w, h);
  // (feldspar pink, quartz white, mica black: the speckle granite is known by)
  for (let k = 0; k < (w * h) / 22; k++) {
    const p = r();
    g.fillStyle = p < 0.45 ? `rgba(30,28,30,${0.35 + r() * 0.4})` : p < 0.8 ? `rgba(235,232,226,${0.25 + r() * 0.35})` : `rgba(190,140,125,${0.25 + r() * 0.3})`;
    const s = 0.8 + r() * 2.4;
    g.fillRect(r() * w, r() * h, s, s);
  }
  // the cuts: what's low in the relief takes the soot
  const hd = height.getContext('2d').getImageData(0, 0, w, h).data;
  const img = g.getImageData(0, 0, w, h);
  for (let i = 0; i < w * h; i++) {
    const k = 0.42 + 0.58 * (hd[i * 4] / 255) ** 0.8;
    img.data[i * 4] *= k;
    img.data[i * 4 + 1] *= k;
    img.data[i * 4 + 2] *= k * 0.97;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = anisotropyFor(8);
  return t;
}

// a stroke of relief: wide and soft, so its slope reads as roundness
function raise(g, width, path, level = 1) {
  const v = Math.round(110 + 145 * level);
  g.strokeStyle = `rgb(${v},${v},${v})`;
  g.fillStyle = g.strokeStyle;
  g.lineWidth = width;
  g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  path(g);
}

function dancer(g, S) {
  // tribhanga: the body bent three ways, one leg lifted, the arms out
  raise(g, S * 0.05, (p) => p.arc(S * 0.5, S * 0.2, S * 0.065, 0, Math.PI * 2), 1);
  g.fill();
  raise(g, S * 0.02, (p) => (p.moveTo(S * 0.44, S * 0.14), p.lineTo(S * 0.5, S * 0.05), p.lineTo(S * 0.56, S * 0.14), p.closePath()), 1);
  g.fill();
  raise(g, S * 0.1, (p) => (p.moveTo(S * 0.5, S * 0.28), p.quadraticCurveTo(S * 0.56, S * 0.4, S * 0.47, S * 0.52)), 0.95);
  g.stroke();
  raise(g, S * 0.13, (p) => p.ellipse(S * 0.48, S * 0.57, S * 0.1, S * 0.06, 0.3, 0, Math.PI * 2), 0.9);
  g.fill();
  raise(g, S * 0.06, (p) => (p.moveTo(S * 0.45, S * 0.6), p.quadraticCurveTo(S * 0.36, S * 0.72, S * 0.42, S * 0.88)), 0.85);
  g.stroke();
  raise(g, S * 0.06, (p) => (p.moveTo(S * 0.52, S * 0.6), p.quadraticCurveTo(S * 0.68, S * 0.66, S * 0.6, S * 0.78), p.lineTo(S * 0.66, S * 0.86)), 0.85);
  g.stroke();
  raise(g, S * 0.035, (p) => (p.moveTo(S * 0.5, S * 0.32), p.quadraticCurveTo(S * 0.3, S * 0.3, S * 0.26, S * 0.18)), 0.8);
  g.stroke();
  raise(g, S * 0.035, (p) => (p.moveTo(S * 0.5, S * 0.33), p.quadraticCurveTo(S * 0.7, S * 0.42, S * 0.76, S * 0.36)), 0.8);
  g.stroke();
}

function lotus(g, S) {
  for (const [rad, n, lv] of [
    [0.36, 16, 0.7],
    [0.26, 12, 0.85],
    [0.15, 8, 1],
  ])
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + rad;
      raise(g, S * 0.012, (p) => p.ellipse(S * 0.5 + Math.cos(a) * rad * S * 0.55, S * 0.5 + Math.sin(a) * rad * S * 0.55, rad * S * 0.42, S * 0.035, a, 0, Math.PI * 2), lv);
      g.fill();
    }
  raise(g, 1, (p) => p.arc(S * 0.5, S * 0.5, S * 0.06, 0, Math.PI * 2), 1);
  g.fill();
}

function yali(g, S) {
  // the temple's lion-beast, rearing: a haunch, a chest, a head with its trunk curled
  raise(g, 1, (p) => p.ellipse(S * 0.42, S * 0.7, S * 0.16, S * 0.12, -0.3, 0, Math.PI * 2), 0.85);
  g.fill();
  raise(g, S * 0.14, (p) => (p.moveTo(S * 0.45, S * 0.66), p.quadraticCurveTo(S * 0.58, S * 0.46, S * 0.56, S * 0.3)), 0.9);
  g.stroke();
  raise(g, 1, (p) => p.ellipse(S * 0.58, S * 0.24, S * 0.11, S * 0.09, 0.4, 0, Math.PI * 2), 1);
  g.fill();
  raise(g, S * 0.03, (p) => (p.moveTo(S * 0.68, S * 0.26), p.bezierCurveTo(S * 0.8, S * 0.3, S * 0.78, S * 0.44, S * 0.7, S * 0.42)), 1);
  g.stroke();
  raise(g, S * 0.04, (p) => (p.moveTo(S * 0.56, S * 0.4), p.lineTo(S * 0.74, S * 0.5), p.lineTo(S * 0.78, S * 0.6)), 0.85);
  g.stroke();
  raise(g, S * 0.05, (p) => (p.moveTo(S * 0.36, S * 0.78), p.lineTo(S * 0.3, S * 0.9), p.moveTo(S * 0.5, S * 0.78), p.lineTo(S * 0.56, S * 0.9)), 0.8);
  g.stroke();
  raise(g, S * 0.025, (p) => (p.moveTo(S * 0.28, S * 0.66), p.bezierCurveTo(S * 0.14, S * 0.6, S * 0.2, S * 0.42, S * 0.3, S * 0.48)), 0.75);
  g.stroke();
}

function creeper(g, S, x0 = 0, w = S, h = S, y0 = 0) {
  // a vine running up in S-curves, a leaf and a curl at every turn
  for (let k = 0; k < 4; k++) {
    const y = y0 + (k + 0.5) * (h / 4);
    const s = k % 2 ? -1 : 1;
    raise(g, Math.min(w, h) * 0.035, (p) => (p.moveTo(x0 + w * 0.5, y - h / 8), p.bezierCurveTo(x0 + w * (0.5 + s * 0.35), y - h / 10, x0 + w * (0.5 + s * 0.35), y + h / 10, x0 + w * 0.5, y + h / 8)), 0.85);
    g.stroke();
    raise(g, Math.min(w, h) * 0.025, (p) => p.arc(x0 + w * (0.5 - s * 0.22), y, Math.min(w, h) * 0.07, 0, Math.PI * 1.6), 1);
    g.stroke();
  }
}

// a panel's frame: a raised border and a sunk field, the motif on it
function framed(g, x, y, S, draw) {
  g.save();
  g.translate(x, y);
  g.fillStyle = 'rgb(225,225,225)';
  g.fillRect(0, 0, S, S);
  g.fillStyle = 'rgb(60,60,60)';
  g.fillRect(S * 0.07, S * 0.05, S * 0.86, S * 0.9);
  g.beginPath();
  g.rect(S * 0.07, S * 0.05, S * 0.86, S * 0.9);
  g.clip();
  draw(g, S);
  g.restore();
}

export function panels() {
  const N = 1024;
  const S = N / 2;
  const [c, g] = canvas(N);
  framed(g, 0, 0, S, dancer);
  framed(g, S, 0, S, lotus);
  framed(g, 0, S, S, yali);
  framed(g, S, S, S, (q, s) => creeper(q, s, s * 0.15, s * 0.7, s * 0.9, s * 0.05));
  const [soft, sg] = canvas(N);
  sg.filter = 'blur(3px)';
  sg.drawImage(c, 0, 0);
  return { map: stone(soft, 41), normalMap: reliefOf(soft, 3.2) };
}

function hamsa(g, x, y, s, dir) {
  // a goose walking, its tail a curl of feathers
  raise(g, 1, (p) => p.ellipse(x, y, s * 0.3, s * 0.15, 0, 0, Math.PI * 2), 0.95);
  g.fill();
  raise(g, s * 0.07, (p) => (p.moveTo(x + dir * s * 0.22, y - s * 0.05), p.quadraticCurveTo(x + dir * s * 0.42, y - s * 0.15, x + dir * s * 0.34, y - s * 0.36)), 1);
  g.stroke();
  raise(g, 1, (p) => p.arc(x + dir * s * 0.36, y - s * 0.38, s * 0.07, 0, Math.PI * 2), 1);
  g.fill();
  raise(g, s * 0.04, (p) => (p.moveTo(x - dir * s * 0.25, y), p.bezierCurveTo(x - dir * s * 0.55, y - s * 0.1, x - dir * s * 0.5, y - s * 0.4, x - dir * s * 0.32, y - s * 0.3)), 0.85);
  g.stroke();
}

export function frieze() {
  const [c, g] = canvas(1024, 256);
  g.fillStyle = 'rgb(60,60,60)';
  g.fillRect(0, 0, 1024, 256);
  // (a bead moulding above and below, and the geese between)
  for (const y of [18, 238]) {
    g.fillStyle = 'rgb(225,225,225)';
    g.fillRect(0, y - 14, 1024, 28);
    for (let x = 8; x < 1024; x += 24) {
      raise(g, 1, (p) => p.arc(x, y, 7, 0, Math.PI * 2), 0.55);
      g.fill();
    }
  }
  for (let k = 0; k < 4; k++) hamsa(g, 128 + k * 256, 150, 150, 1);
  for (let k = 0; k < 4; k++) creeper(g, 0, 236 + k * 256 - 40, 80, 170, 40);
  const [soft, sg] = canvas(1024, 256);
  sg.filter = 'blur(2px)';
  sg.drawImage(c, 0, 0);
  return { map: stone(soft, 43), normalMap: reliefOf(soft, 2.8) };
}

// plain granite, the speckle and nothing cut: a tile GRANITE_M metres a side
export const GRANITE_M = 1.2;
export function granite() {
  const [flat, g] = canvas(512);
  g.fillStyle = 'rgb(200,200,200)';
  g.fillRect(0, 0, 512, 512);
  const r = rng(45);
  // (a few soft blooms of weather, so a long beam isn't one even grey)
  for (let k = 0; k < 40; k++) {
    const v = 150 + r() * 90;
    g.fillStyle = `rgba(${v},${v},${v},0.18)`;
    g.beginPath();
    g.arc(r() * 512, r() * 512, 20 + r() * 70, 0, Math.PI * 2);
    g.fill();
  }
  return stone(flat, 47);
}

// the forecourt's paving: granite slabs laid in courses of their own widths,
// each a shade of its own, the joints sunk and their edges worn round; a
// tile FLAGS_M metres a side
export const FLAGS_M = 4;
export function flags() {
  const N = 1024;
  const px = N / FLAGS_M;
  const [h, g] = canvas(N);
  const r = rng(53);
  g.fillStyle = 'rgb(40,40,40)';
  g.fillRect(0, 0, N, N);
  // (courses across, each 0.6 to 1 m deep; slabs along, 0.8 to 1.6 m; the last of each made to fit, so it tiles)
  const rows = [];
  for (let y = 0; y < N - 0.55 * px; ) {
    const d = (0.6 + r() * 0.4) * px;
    rows.push([y, Math.min(d, N - y)]);
    y += d;
  }
  rows[rows.length - 1][1] = N - rows[rows.length - 1][0];
  const tone = [];
  for (const [y, d] of rows) {
    const shift = r() * px;
    for (let x = -shift; x < N; ) {
      const w = (0.8 + r() * 0.8) * px;
      const v = 175 + r() * 60;
      tone.push([x, y, w, d, v]);
      g.fillStyle = `rgb(${v},${v},${v})`;
      // (drawn twice where it runs off the right, so the tile wraps)
      for (const off of [0, N]) {
        g.beginPath();
        g.roundRect(x + 4 - off, y + 4, w - 8, d - 8, 10);
        g.fill();
      }
      x += w;
    }
  }
  // the wear: a few chips and hollows
  for (let k = 0; k < 260; k++) {
    g.fillStyle = `rgba(${r() < 0.5 ? '60,60,60' : '230,230,230'},${0.15 + r() * 0.2})`;
    g.beginPath();
    g.arc(r() * N, r() * N, 2 + r() * 14, 0, Math.PI * 2);
    g.fill();
  }
  const [soft, sg] = canvas(N);
  sg.filter = 'blur(2.5px)';
  sg.drawImage(h, 0, 0);
  return { map: stone(soft, 57), normalMap: reliefOf(soft, 2.4) };
}

// a box's every face showing one of the sheet's four panels (0 to 3)
export function panelUV(geo, cell) {
  const uv = geo.attributes.uv;
  const u0 = (cell % 2) * 0.5;
  const v0 = cell < 2 ? 0.5 : 0;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * 0.5, v0 + uv.getY(i) * 0.5);
  return geo;
}
