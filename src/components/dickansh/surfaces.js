// What the three stations under the rim are made of. Their timber, iron and
// cement wear the house's own CC0 scans (public/cc0/galaxy: Poly Haven's
// weathered planks, metal plate and concrete wall, as lib/three/core loads
// them once for the page), laid by each part's UVs in metres and coloured
// corner by corner; their cloth, carpet and mosaic are painted here on
// canvases, a tile each, with the relief worked out from the same picture.
//
// surfaces({ keep }) → { wood, iron, cement, paint, more(role, opts), sizes, ready }: a
//   station's four materials (one merged mesh each), the metres a repeat of
//   each covers (for ./craft.js's bench), and a promise of the scans
// weaveNormal() → a woven cloth's relief, a tile of it
// carpet() → { map, normalMap, metres }: a cinema's carpet
// mosaic() → { map, normalMap, metres }: a mosaic floor, chips of marble in cement
// marble() → { map, metres }: white marble, veined
// fringe() → threads with gaps between (the alpha cuts them out)
// reliefOf(canvas, depth) → a normal map from a picture's brightness

import * as THREE from 'three';
import { budget } from '../../lib/device';
import { CORE, loadCore } from '../../lib/three/core';
import { anisotropyFor } from '../../lib/three/textures';
import { rng } from './textures';

const low = () => budget().tier === 'low';
// (a scan is a detail map centred on a light grey: a part keeps its own
// colour under it with its material this much over white)
const lift = (role) => 1 / (CORE[role]?.mean ?? 0.8) ** 2.2;

export function surfaces({ keep }) {
  const jobs = [];
  const worn = (role, opts) => {
    const m = keep(new THREE.MeshStandardMaterial({ vertexColors: true, ...opts }));
    jobs.push(
      loadCore(role)
        .then((scan) => {
          if (!scan?.map) return;
          m.map = scan.map;
          // (the relief is a second picture to fetch and to sample: not on the lowest tier)
          if (!low() && scan.normalMap) m.normalMap = scan.normalMap;
          m.color.setScalar(lift(role));
          m.needsUpdate = true;
        })
        .catch(() => {}),
    );
    return m;
  };
  return {
    wood: worn('wood', { roughness: 0.72 }),
    iron: worn('metal', { roughness: 0.42, metalness: 0.8 }),
    cement: worn('concrete', { roughness: 0.9 }),
    // plastic, enamel and paper: no grain at all
    paint: keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 })),
    // another of them, for a floor of the same stuff
    more: worn,
    sizes: { wood: CORE.wood?.metres ?? 2, iron: CORE.metal?.metres ?? 2, cement: CORE.concrete?.metres ?? 2, paint: 1 },
    // (asked for when the last of them has been made)
    get ready() {
      return Promise.all(jobs);
    },
  };
}

function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })];
}

function tile(c, { srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = anisotropyFor(16);
  return t;
}

// brightness as height, its slope as a normal (the picture wraps, so its relief does)
export function reliefOf(source, depth = 2) {
  const { width: w, height: h } = source;
  const src = source.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const [c, g] = canvas(w, h);
  const out = g.createImageData(w, h);
  const at = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * depth;
      const dy = (at(x, y + 1) - at(x, y - 1)) * depth;
      const k = 1 / Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      out.data[i] = (-dx * k * 0.5 + 0.5) * 255;
      out.data[i + 1] = (dy * k * 0.5 + 0.5) * 255;
      out.data[i + 2] = (k * 0.5 + 0.5) * 255;
      out.data[i + 3] = 255;
    }
  g.putImageData(out, 0, 0);
  return tile(c, { srgb: false });
}

// a plain weave: warp over weft and under, each thread round across its width
export function weaveNormal() {
  const N = 64;
  const [c, g] = canvas(N);
  const img = g.createImageData(N, N);
  const T = 8; // a thread's width, px
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const over = (Math.floor(x / T) + Math.floor(y / T)) % 2 === 0;
      // (the thread on top here: a warp's roundness is across x, a weft's across y)
      const across = over ? (x % T) / T : (y % T) / T;
      const along = over ? (y % T) / T : (x % T) / T;
      const v = Math.sin(across * Math.PI) * (0.55 + 0.45 * Math.sin(along * Math.PI));
      img.data.set([v * 255, v * 255, v * 255, 255], (y * N + x) * 4);
    }
  g.putImageData(img, 0, 0);
  return reliefOf(c, 2.4);
}

// the hall's carpet: wine red, a gold lattice with a flower at each crossing,
// the pile a grain over it. Its tile is CARPET_M metres a side.
const CARPET_M = 1.6;
export function carpet() {
  const N = low() ? 256 : 512;
  const [c, g] = canvas(N);
  const r = rng(53);
  g.fillStyle = '#5e0f18';
  g.fillRect(0, 0, N, N);
  const cell = N / 2;
  // the lattice: two diagonals a cell, drawn over the edges so the tile joins
  g.lineCap = 'round';
  for (const [colour, wide] of [['#2e060b', N * 0.05], ['#b78a3a', N * 0.016]]) {
    g.strokeStyle = colour;
    g.lineWidth = wide;
    for (let k = -3; k <= 3; k++) {
      // (past each edge, so the round ends fall outside the tile)
      g.beginPath();
      g.moveTo(k * cell - cell, -cell);
      g.lineTo(k * cell + N + cell, N + cell);
      g.moveTo(k * cell - cell, N + cell);
      g.lineTo(k * cell + N + cell, -cell);
      g.stroke();
    }
  }
  // a flower in each diamond and a knot on each crossing
  const flower = (x, y, s, petal, heart) => {
    g.fillStyle = petal;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      g.beginPath();
      g.ellipse(x + Math.cos(a) * s * 0.55, y + Math.sin(a) * s * 0.55, s * 0.42, s * 0.2, a, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = heart;
    g.beginPath();
    g.arc(x, y, s * 0.24, 0, Math.PI * 2);
    g.fill();
  };
  for (let j = 0; j <= 2; j++)
    for (let i = 0; i <= 2; i++) {
      flower(i * cell, j * cell, cell * 0.2, '#c79a45', '#7a1420');
      flower((i + 0.5) * cell, (j + 0.5) * cell, cell * 0.13, '#8c1a26', '#d9b25c');
    }
  // the pile: short strokes, light and dark, all one way
  const height = canvas(N);
  height[1].fillStyle = '#808080';
  height[1].fillRect(0, 0, N, N);
  for (let k = 0; k < N * 26; k++) {
    const [x, y, l] = [r() * N, r() * N, 2 + r() * 3];
    const lightOne = r() < 0.5;
    g.fillStyle = `rgba(${lightOne ? '255,220,200' : '0,0,0'},${0.03 + r() * 0.07})`;
    g.fillRect(x, y, 1, l);
    height[1].fillStyle = `rgba(${lightOne ? '255,255,255' : '0,0,0'},${0.2 + r() * 0.3})`;
    height[1].fillRect(x, y, 1, l);
  }
  return { map: tile(c), normalMap: low() ? null : reliefOf(height[0], 1.2), metres: CARPET_M };
}

// the net centre's floor: a mosaic (chips of marble set in grey cement and
// ground flat), laid in squares between strips of glass. Two squares a side
// of its tile.
const MOSAIC_M = 1.5;
export function mosaic() {
  const N = low() ? 256 : 512;
  const [c, g] = canvas(N);
  const [hc, hg] = canvas(N);
  const r = rng(29);
  const half = N / 2;
  const GROUNDS = ['#c9c0aa', '#8f9a8c'];
  const CHIPS = ['#f1ece0', '#e7dcc4', '#2c2a28', '#7b4a34', '#c9a86a', '#5d6b5a', '#d7d2c8', '#9a3d2e'];
  hg.fillStyle = '#909090';
  hg.fillRect(0, 0, N, N);
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 2; i++) {
      g.fillStyle = GROUNDS[(i + j) % 2];
      g.fillRect(i * half, j * half, half, half);
    }
  // the chips: small, many, each a few-sided stone at its own turn
  const chips = Math.round((N * N) / 150);
  for (let k = 0; k < chips; k++) {
    const [x, y, s] = [r() * N, r() * N, (2.2 + r() * r() * 7.5) * (N / 512)];
    const sides = 3 + Math.floor(r() * 3);
    const turn = r() * 6.28;
    g.fillStyle = CHIPS[Math.floor(r() * r() * CHIPS.length)];
    // (drawn again across each edge it crosses: the tile joins)
    for (const ox of [-N, 0, N])
      for (const oy of [-N, 0, N]) {
        if (x + ox < -8 || x + ox > N + 8 || y + oy < -8 || y + oy > N + 8) continue;
        g.beginPath();
        for (let v = 0; v < sides; v++) {
          const a = turn + (v / sides) * Math.PI * 2;
          const rad = s * (0.7 + 0.3 * Math.sin(v * 2.3 + k));
          g[v ? 'lineTo' : 'moveTo'](x + ox + Math.cos(a) * rad, y + oy + Math.sin(a) * rad);
        }
        g.fill();
      }
  }
  // years of feet and a mop: a dull film, darker toward each square's edges
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 2; i++) {
      const grd = g.createRadialGradient((i + 0.5) * half, (j + 0.5) * half, half * 0.2, (i + 0.5) * half, (j + 0.5) * half, half * 0.75);
      grd.addColorStop(0, 'rgba(40,30,20,0)');
      grd.addColorStop(1, 'rgba(40,30,20,0.22)');
      g.fillStyle = grd;
      g.fillRect(i * half, j * half, half, half);
    }
  // the strips between the squares, a hair lower than the stone
  const strip = Math.max(3, N / 86);
  for (const [ctx, colour] of [[g, '#2c3a34'], [hg, '#303030']]) {
    ctx.fillStyle = colour;
    for (let k = 0; k <= 2; k++) {
      ctx.fillRect(k * half - strip / 2, 0, strip, N);
      ctx.fillRect(0, k * half - strip / 2, N, strip);
    }
  }
  return { map: tile(c), normalMap: low() ? null : reliefOf(hc, 1.5), metres: MOSAIC_M };
}

// the stairs' marble: warm white, grey veins wandering across it, a few of
// them gold. Its tile is MARBLE_M metres a side.
const MARBLE_M = 3;
export function marble() {
  const N = low() ? 256 : 512;
  const [c, g] = canvas(N);
  const r = rng(83);
  g.fillStyle = '#efeae0';
  g.fillRect(0, 0, N, N);
  // clouds under the veins
  for (let k = 0; k < 60; k++) {
    const [x, y, s] = [r() * N, r() * N, (30 + r() * 90) * (N / 512)];
    for (const ox of [-N, 0, N])
      for (const oy of [-N, 0, N]) {
        const grd = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, s);
        grd.addColorStop(0, `rgba(${r() < 0.5 ? '120,116,110' : '255,255,255'},0.1)`);
        grd.addColorStop(1, 'rgba(128,128,128,0)');
        g.fillStyle = grd;
        g.fillRect(x + ox - s, y + oy - s, s * 2, s * 2);
      }
  }
  // the veins: each a wandering line, drawn again across every edge it leaves by
  g.lineCap = 'round';
  for (let k = 0; k < 26; k++) {
    let [x, y] = [r() * N, r() * N];
    let a = r() * 6.28;
    const pts = [[x, y]];
    for (let i = 0; i < 26; i++) {
      a += (r() - 0.5) * 0.9;
      x += Math.cos(a) * N * 0.035;
      y += Math.sin(a) * N * 0.035;
      pts.push([x, y]);
    }
    g.strokeStyle = k % 6 === 0 ? `rgba(176,134,58,${0.22 + r() * 0.2})` : `rgba(96,98,104,${0.14 + r() * 0.3})`;
    g.lineWidth = (0.6 + r() * r() * 3) * (N / 512);
    for (const ox of [-N, 0, N])
      for (const oy of [-N, 0, N]) {
        g.beginPath();
        pts.forEach(([px, py], i) => g[i ? 'lineTo' : 'moveTo'](px + ox, py + oy));
        g.stroke();
      }
  }
  return { map: tile(c), metres: MARBLE_M };
}

// threads hanging from a hem: a strip of them, the gaps cut out by the alpha
export function fringe({ colour = '#e2b354', dark = '#8a611c', threads = 48 } = {}) {
  const [c, g] = canvas(256, 64);
  const r = rng(7);
  g.clearRect(0, 0, 256, 64);
  // (the band they hang from, across the top)
  g.fillStyle = colour;
  g.fillRect(0, 0, 256, 12);
  g.fillStyle = dark;
  g.fillRect(0, 9, 256, 3);
  const step = 256 / threads;
  for (let k = 0; k < threads; k++) {
    g.fillStyle = k % 3 === 0 ? dark : colour;
    g.fillRect(k * step + step * 0.15, 10, step * 0.62, 40 + r() * 14);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = anisotropyFor(8);
  return t;
}
