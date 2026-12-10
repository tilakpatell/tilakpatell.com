// The sheet a crash's and a ring's flakes are cut from (crashFlavour.js's
// CELLS, in its order): sixteen small pictures painted once on a canvas, each
// in greys with its own light and shade, so one material draws them all and
// each flake's colour is its tint (paper white, a coin gold, a leaf green or
// gold). A flat square in a colour read as confetti; each of these reads as
// the thing: a sheet of ruled paper with its corner turned, a note in polished
// brass, a cut stone's facets, a doubloon's rim and its cross, a leaf's veins.
//
// flakeAtlas() → a CanvasTexture (sRGB, mipmapped), made once a page and shared

import * as THREE from 'three';
import { sharpen } from '../../lib/three/textures';
import { ATLAS, CELLS } from './crashFlavour';

// (a seeded stream: the same sheet every time)
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const grey = (v, a = 1) => `rgba(${v},${v},${v},${a})`;

// a closed path through points
const poly = (g, pts) => {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
};

// an irregular round outline: n points about the middle, each out by r × (1 ± wob)
const lumpy = (r, n, wob, rand) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2;
  const k = r * (1 - wob + rand() * wob * 2);
  return [Math.cos(a) * k, Math.sin(a) * k];
});

// each painter draws about (0, 0) in a cell S across (the canvas moved and clipped to it)
const PAINT = {
  paper(g, S, rand) {
    const w = S * 0.62;
    const h = S * 0.8;
    const x = -w / 2;
    const y = -h / 2;
    const fold = S * 0.14;
    const grad = g.createLinearGradient(x, y, x + w, y + h);
    grad.addColorStop(0, grey(255));
    grad.addColorStop(1, grey(226));
    g.fillStyle = grad;
    poly(g, [[x, y], [x + w - fold, y], [x + w, y + fold], [x + w, y + h], [x, y + h]]);
    g.fill();
    // (its rules, its margin and a few lines of writing)
    g.strokeStyle = 'rgba(120,150,200,0.55)';
    g.lineWidth = 1.2;
    for (let ly = y + h * 0.2; ly < y + h - 4; ly += h * 0.085) {
      g.beginPath();
      g.moveTo(x + 3, ly);
      g.lineTo(x + w - (ly < y + fold ? fold : 3), ly);
      g.stroke();
    }
    g.strokeStyle = 'rgba(210,90,90,0.6)';
    g.beginPath();
    g.moveTo(x + w * 0.16, y + 2);
    g.lineTo(x + w * 0.16, y + h - 2);
    g.stroke();
    g.strokeStyle = grey(90, 0.55);
    g.lineWidth = 1.4;
    for (let ly = y + h * 0.2 - 2, i = 0; i < 5; ly += h * 0.085, i++) {
      g.beginPath();
      g.moveTo(x + w * 0.22, ly);
      let px = x + w * 0.22;
      const end = x + w * (0.55 + rand() * 0.35);
      while (px < end) {
        px += 3 + rand() * 4;
        g.lineTo(px, ly - rand() * 2.5);
      }
      g.stroke();
    }
    // the turned corner, and its shade
    g.fillStyle = grey(196);
    poly(g, [[x + w - fold, y], [x + w - fold, y + fold], [x + w, y + fold]]);
    g.fill();
    g.strokeStyle = grey(150, 0.8);
    g.lineWidth = 1.5;
    poly(g, [[x, y], [x + w - fold, y], [x + w, y + fold], [x + w, y + h], [x, y + h]]);
    g.stroke();
  },
  note(g, S) {
    // an eighth note in polished metal: its head leaning, its stem, its flag
    const metal = g.createLinearGradient(-S * 0.3, -S * 0.4, S * 0.3, S * 0.4);
    metal.addColorStop(0, grey(255));
    metal.addColorStop(0.45, grey(200));
    metal.addColorStop(0.55, grey(150));
    metal.addColorStop(1, grey(235));
    g.fillStyle = metal;
    g.save();
    g.translate(-S * 0.1, S * 0.24);
    g.rotate(-0.45);
    g.beginPath();
    g.ellipse(0, 0, S * 0.17, S * 0.12, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
    g.fillRect(S * 0.04, -S * 0.38, S * 0.055, S * 0.6);
    g.beginPath();
    g.moveTo(S * 0.095, -S * 0.38);
    g.bezierCurveTo(S * 0.2, -S * 0.25, S * 0.34, -S * 0.2, S * 0.26, S * 0.02);
    g.bezierCurveTo(S * 0.27, -S * 0.12, S * 0.18, -S * 0.17, S * 0.095, -S * 0.2);
    g.closePath();
    g.fill();
    // (a glint along the stem and on the head)
    g.fillStyle = grey(255, 0.9);
    g.fillRect(S * 0.052, -S * 0.34, S * 0.014, S * 0.42);
    g.beginPath();
    g.ellipse(-S * 0.16, S * 0.2, S * 0.05, S * 0.025, -0.45, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = grey(90, 0.7);
    g.lineWidth = 1.5;
    g.save();
    g.translate(-S * 0.1, S * 0.24);
    g.rotate(-0.45);
    g.beginPath();
    g.ellipse(0, 0, S * 0.17, S * 0.12, 0, 0, Math.PI * 2);
    g.stroke();
    g.restore();
  },
  ember(g, S, rand) {
    const pts = lumpy(S * 0.3, 11, 0.35, rand);
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, S * 0.36);
    grad.addColorStop(0, grey(255));
    grad.addColorStop(0.35, grey(230, 0.95));
    grad.addColorStop(0.75, grey(120, 0.55));
    grad.addColorStop(1, grey(40, 0));
    g.fillStyle = grad;
    poly(g, pts);
    g.fill();
    // (cracks of darker ash across its face)
    g.strokeStyle = grey(30, 0.45);
    g.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      const a = rand() * Math.PI * 2;
      g.moveTo(Math.cos(a) * S * 0.08, Math.sin(a) * S * 0.08);
      g.lineTo(Math.cos(a + 0.4) * S * 0.26, Math.sin(a + 0.4) * S * 0.26);
      g.stroke();
    }
  },
  energon(g, S) {
    // a long six-sided crystal, its facets each a shade, its edges lit
    const L = S * 0.42;
    const W = S * 0.13;
    const faces = [
      [[0, -L], [-W, -L * 0.55], [-W, L * 0.55], [0, L]],
      [[0, -L], [W, -L * 0.55], [W, L * 0.55], [0, L]],
      [[0, -L], [-W * 0.35, -L * 0.6], [-W * 0.35, L * 0.6], [0, L]],
    ];
    [grey(170, 0.85), grey(235, 0.9), grey(255, 0.95)].forEach((c, i) => {
      g.fillStyle = c;
      poly(g, faces[i]);
      g.fill();
    });
    g.strokeStyle = grey(255);
    g.lineWidth = 2;
    poly(g, [[0, -L], [W, -L * 0.55], [W, L * 0.55], [0, L], [-W, L * 0.55], [-W, -L * 0.55]]);
    g.stroke();
    const halo = g.createRadialGradient(0, 0, 0, 0, 0, S * 0.48);
    halo.addColorStop(0, grey(255, 0.25));
    halo.addColorStop(1, grey(255, 0));
    g.fillStyle = halo;
    g.fillRect(-S / 2, -S / 2, S, S);
  },
  gem(g, S) {
    // a cut stone from above: its table, its crown's facets round it, a star of light
    const R = S * 0.3;
    const outer = Array.from({ length: 8 }, (_, i) => [Math.cos((i / 8) * Math.PI * 2 + Math.PI / 8) * R, Math.sin((i / 8) * Math.PI * 2 + Math.PI / 8) * R]);
    const inner = outer.map(([x, y]) => [x * 0.5, y * 0.5]);
    for (let i = 0; i < 8; i++) {
      g.fillStyle = grey(150 + ((i * 37) % 100), 0.95);
      poly(g, [outer[i], outer[(i + 1) % 8], inner[(i + 1) % 8], inner[i]]);
      g.fill();
    }
    g.fillStyle = grey(245);
    poly(g, inner);
    g.fill();
    g.strokeStyle = grey(255);
    g.lineWidth = 1.5;
    poly(g, outer);
    g.stroke();
    const glow = g.createRadialGradient(0, 0, 0, 0, 0, S * 0.5);
    glow.addColorStop(0, grey(255, 0.35));
    glow.addColorStop(1, grey(255, 0));
    g.fillStyle = glow;
    g.fillRect(-S / 2, -S / 2, S, S);
  },
  crystal(g, S, rand) {
    // a jagged shard: a few faces, each a shade, a glassy edge
    const pts = [[-S * 0.08, -S * 0.42], [S * 0.16, -S * 0.2], [S * 0.22, S * 0.18], [S * 0.02, S * 0.4], [-S * 0.2, S * 0.22], [-S * 0.22, -S * 0.1]];
    const mid = [S * 0.02 + rand() * 4, 0];
    pts.forEach((p, i) => {
      g.fillStyle = grey(150 + ((i * 53) % 105), 0.92);
      poly(g, [p, pts[(i + 1) % pts.length], mid]);
      g.fill();
    });
    g.strokeStyle = grey(255, 0.95);
    g.lineWidth = 2;
    poly(g, pts);
    g.stroke();
    g.strokeStyle = grey(255, 0.7);
    g.lineWidth = 1;
    for (const p of pts) {
      g.beginPath();
      g.moveTo(...mid);
      g.lineTo(...p);
      g.stroke();
    }
  },
  goo(g, S, rand) {
    // a splat: a body, droplets flung off it, a wet highlight
    const grad = g.createRadialGradient(-S * 0.05, -S * 0.05, 0, 0, 0, S * 0.32);
    grad.addColorStop(0, grey(255));
    grad.addColorStop(0.7, grey(200, 0.95));
    grad.addColorStop(1, grey(140, 0.9));
    g.fillStyle = grad;
    poly(g, lumpy(S * 0.24, 14, 0.3, rand));
    g.fill();
    for (let i = 0; i < 6; i++) {
      const a = rand() * Math.PI * 2;
      const d = S * (0.3 + rand() * 0.12);
      g.beginPath();
      g.arc(Math.cos(a) * d, Math.sin(a) * d, S * (0.025 + rand() * 0.03), 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = grey(255, 0.85);
    g.beginPath();
    g.ellipse(-S * 0.08, -S * 0.09, S * 0.07, S * 0.04, -0.6, 0, Math.PI * 2);
    g.fill();
  },
  pixel(g, S) {
    // a block with a bevel: lit on top and left, shaded under and right, a face in the middle
    const r = S * 0.3;
    const b = S * 0.07;
    g.fillStyle = grey(255);
    poly(g, [[-r, -r], [r, -r], [r - b, -r + b], [-r + b, -r + b], [-r + b, r - b], [-r, r]]);
    g.fill();
    g.fillStyle = grey(110);
    poly(g, [[r, -r], [r, r], [-r, r], [-r + b, r - b], [r - b, r - b], [r - b, -r + b]]);
    g.fill();
    g.fillStyle = grey(200);
    g.fillRect(-r + b, -r + b, (r - b) * 2, (r - b) * 2);
    g.fillStyle = grey(235);
    g.fillRect(-r + b * 2, -r + b * 2, b * 1.4, b * 1.4);
  },
  coin(g, S) {
    // a doubloon: its rim, a cross struck in its face, the light across it
    const R = S * 0.32;
    const face = g.createRadialGradient(-R * 0.35, -R * 0.35, R * 0.1, 0, 0, R);
    face.addColorStop(0, grey(255));
    face.addColorStop(0.6, grey(205));
    face.addColorStop(1, grey(150));
    g.fillStyle = face;
    g.beginPath();
    g.arc(0, 0, R, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = grey(120);
    g.lineWidth = S * 0.035;
    g.beginPath();
    g.arc(0, 0, R * 0.86, 0, Math.PI * 2);
    g.stroke();
    // (the cross, struck: its lit edge and its shadowed one)
    const c = R * 0.5;
    const t = R * 0.14;
    g.fillStyle = grey(140);
    g.fillRect(-t + 2, -c + 2, t * 2, c * 2);
    g.fillRect(-c + 2, -t + 2, c * 2, t * 2);
    g.fillStyle = grey(245);
    g.fillRect(-t, -c, t * 2, c * 2);
    g.fillRect(-c, -t, c * 2, t * 2);
    // (the milled edge)
    g.strokeStyle = grey(90, 0.8);
    g.lineWidth = 1;
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      g.beginPath();
      g.moveTo(Math.cos(a) * R * 0.93, Math.sin(a) * R * 0.93);
      g.lineTo(Math.cos(a) * R, Math.sin(a) * R);
      g.stroke();
    }
  },
  leaf(g, S) {
    // a leaf: its blade, its midrib and its veins
    const L = S * 0.42;
    const grad = g.createLinearGradient(-S * 0.2, -L, S * 0.2, L);
    grad.addColorStop(0, grey(250));
    grad.addColorStop(1, grey(185));
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(0, -L);
    g.bezierCurveTo(S * 0.3, -L * 0.5, S * 0.26, L * 0.5, 0, L * 0.82);
    g.bezierCurveTo(-S * 0.26, L * 0.5, -S * 0.3, -L * 0.5, 0, -L);
    g.fill();
    g.strokeStyle = grey(110, 0.85);
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, -L * 0.9);
    g.lineTo(0, L);
    g.stroke();
    g.lineWidth = 1.2;
    for (let i = 0; i < 6; i++) {
      const y = -L * 0.6 + i * L * 0.24;
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(0, y);
        g.quadraticCurveTo(s * S * 0.1, y - L * 0.05, s * S * 0.17, y - L * 0.16);
        g.stroke();
      }
    }
  },
  rubble(g, S, rand) {
    const pts = lumpy(S * 0.3, 9, 0.3, rand);
    const grad = g.createLinearGradient(-S * 0.3, -S * 0.3, S * 0.3, S * 0.3);
    grad.addColorStop(0, grey(235));
    grad.addColorStop(1, grey(120));
    g.fillStyle = grad;
    poly(g, pts);
    g.fill();
    // (grain: pits and flecks)
    for (let i = 0; i < 70; i++) {
      const a = rand() * Math.PI * 2;
      const d = Math.sqrt(rand()) * S * 0.24;
      g.fillStyle = grey(rand() < 0.5 ? 80 : 250, 0.35);
      g.fillRect(Math.cos(a) * d, Math.sin(a) * d, 2, 2);
    }
    // (a broken face, flat and lighter)
    g.fillStyle = grey(250, 0.35);
    poly(g, [pts[0], pts[1], pts[2], [0, 0]]);
    g.fill();
    g.strokeStyle = grey(70, 0.7);
    g.lineWidth = 1.5;
    poly(g, pts);
    g.stroke();
  },
  star(g, S) {
    // a twinkle: four long points, four short, a soft round glow
    const glow = g.createRadialGradient(0, 0, 0, 0, 0, S * 0.45);
    glow.addColorStop(0, grey(255));
    glow.addColorStop(0.18, grey(255, 0.55));
    glow.addColorStop(1, grey(255, 0));
    g.fillStyle = glow;
    g.fillRect(-S / 2, -S / 2, S, S);
    g.fillStyle = grey(255);
    for (const [L, W, r] of [[S * 0.46, S * 0.05, 0], [S * 0.24, S * 0.035, Math.PI / 4]]) {
      g.save();
      g.rotate(r);
      poly(g, [[0, -L], [W, 0], [0, L], [-W, 0]]);
      g.fill();
      poly(g, [[-L, 0], [0, W], [L, 0], [0, -W]]);
      g.fill();
      g.restore();
    }
  },
  ice(g, S, rand) {
    // a chunk of ring ice: six-sided, frosted through, its edges catching the sun
    const pts = Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const r = S * (0.24 + rand() * 0.08);
      return [Math.cos(a) * r, Math.sin(a) * r];
    });
    const grad = g.createRadialGradient(-S * 0.08, -S * 0.08, 0, 0, 0, S * 0.32);
    grad.addColorStop(0, grey(255, 0.95));
    grad.addColorStop(1, grey(190, 0.85));
    g.fillStyle = grad;
    poly(g, pts);
    g.fill();
    g.strokeStyle = grey(255, 0.6);
    g.lineWidth = 1;
    for (let i = 0; i < 10; i++) {
      const a = rand() * Math.PI * 2;
      const d = rand() * S * 0.2;
      g.beginPath();
      g.moveTo(Math.cos(a) * d, Math.sin(a) * d);
      g.lineTo(Math.cos(a) * d + (rand() - 0.5) * 14, Math.sin(a) * d + (rand() - 0.5) * 14);
      g.stroke();
    }
    g.strokeStyle = grey(255);
    g.lineWidth = 2.2;
    poly(g, pts);
    g.stroke();
  },
  grit(g, S, rand) {
    // a few grains together, each its own shade
    for (let i = 0; i < 7; i++) {
      const a = rand() * Math.PI * 2;
      const d = rand() * S * 0.2;
      g.save();
      g.translate(Math.cos(a) * d, Math.sin(a) * d);
      g.fillStyle = grey(150 + Math.floor(rand() * 100));
      poly(g, lumpy(S * (0.06 + rand() * 0.07), 7, 0.35, rand));
      g.fill();
      g.restore();
    }
  },
  feather(g, S) {
    // a quill and its vanes, finely barbed, tapering to its tip
    const L = S * 0.44;
    g.save();
    g.rotate(0.35);
    const grad = g.createLinearGradient(0, -L, 0, L);
    grad.addColorStop(0, grey(250));
    grad.addColorStop(1, grey(200));
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(0, -L);
    g.bezierCurveTo(S * 0.17, -L * 0.6, S * 0.14, L * 0.4, 0, L * 0.7);
    g.bezierCurveTo(-S * 0.12, L * 0.4, -S * 0.15, -L * 0.6, 0, -L);
    g.fill();
    g.strokeStyle = grey(150, 0.6);
    g.lineWidth = 1;
    for (let y = -L * 0.85; y < L * 0.65; y += 4) {
      const w = Math.sin(((y + L) / (L * 1.7)) * Math.PI) * S * 0.13;
      g.beginPath();
      g.moveTo(-w, y + 3);
      g.lineTo(0, y);
      g.lineTo(w, y + 3);
      g.stroke();
    }
    g.strokeStyle = grey(90);
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, -L);
    g.lineTo(0, L);
    g.stroke();
    g.restore();
  },
  glass(g, S) {
    const pts = [[-S * 0.22, -S * 0.3], [S * 0.26, -S * 0.12], [-S * 0.04, S * 0.34]];
    g.fillStyle = grey(225, 0.55);
    poly(g, pts);
    g.fill();
    g.strokeStyle = grey(255);
    g.lineWidth = 2.5;
    poly(g, pts);
    g.stroke();
    g.strokeStyle = grey(255, 0.8);
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(-S * 0.12, -S * 0.18);
    g.lineTo(S * 0.06, -S * 0.1);
    g.stroke();
  },
};

let shared = null;

export function flakeAtlas() {
  if (shared) return shared;
  const S = ATLAS.cell;
  const c = document.createElement('canvas');
  c.width = S * ATLAS.cols;
  c.height = S * ATLAS.rows;
  const g = c.getContext('2d');
  g.lineJoin = 'round';
  g.lineCap = 'round';
  CELLS.forEach((kind, i) => {
    g.save();
    g.beginPath();
    g.rect((i % ATLAS.cols) * S, Math.floor(i / ATLAS.cols) * S, S, S);
    g.clip();
    g.translate((i % ATLAS.cols) * S + S / 2, Math.floor(i / ATLAS.cols) * S + S / 2);
    PAINT[kind](g, S, rng(101 + i * 17));
    g.restore();
  });
  const t = new THREE.CanvasTexture(c);
  sharpen(t);
  t.colorSpace = THREE.SRGBColorSpace;
  shared = t;
  return t;
}
