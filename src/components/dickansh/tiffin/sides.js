// What ./food.js puts in its katoris and under its meals: each side's look
// (its colour, how it shines, how it heaps, the specks painted in it and the
// pieces floating on it), the painted faces of the drinks (the coffee's
// froth, the chai's skin, an Osmania biscuit), the shapes turned for them
// (the froth's dome, the saucer, the chai seen through its glass, the
// biscuit), and the banana leaf: a cut piece with its midrib along the far
// edge, its veins, a few splits, curling up a little at the edges.

import * as THREE from 'three';
import { discGeo, fbm, paint, rgba, rng, VESSELS } from './foodkit';

const TAU = Math.PI * 2;

// c: its colour; mottle: [light, dark]; rough, gloss (clearcoat); dome (m, a paste
// heaps); lump; oil: the oil that rises to its edge; flecks: [colour, n, size px]; bits
export const SIDE_SPECS = {
  coconut_chutney: {
    c: '#efe9da',
    mottle: ['#fbf8f0', '#d8cfb6'],
    rough: 0.66,
    dome: 0.005,
    lump: 0.0016,
    flecks: [
      ['#5a8a2a', 60, 1.4],
      ['#ffffff', 300, 1.2],
    ],
    bits: [
      ['mustard', 18],
      ['curry', 2],
      ['chilliRed', 1],
      ['urad', 7],
    ],
  },
  palli_chutney: {
    c: '#c49d66',
    mottle: ['#d6b27c', '#a4804c'],
    rough: 0.6,
    dome: 0.0045,
    lump: 0.0016,
    flecks: [['#7a5530', 140, 1.2]],
    bits: [
      ['mustard', 14],
      ['curry', 2],
      ['chilliRed', 1],
      ['urad', 6],
    ],
  },
  tomato_chutney: {
    c: '#b4341a',
    mottle: ['#c84a22', '#8a2410'],
    rough: 0.34,
    gloss: 0.4,
    dome: 0.004,
    lump: 0.0014,
    oil: '#d6501c',
    flecks: [['#e8a050', 70, 0.9]],
    bits: [
      ['mustard', 12],
      ['curry', 2],
    ],
  },
  allam_chutney: {
    c: '#7c4118',
    mottle: ['#9a5422', '#5a2e10'],
    rough: 0.3,
    gloss: 0.4,
    dome: 0.004,
    lump: 0.0012,
    flecks: [['#c89a5a', 60, 1.2]],
    bits: [
      ['mustard', 10],
      ['curry', 2],
      ['chilliRed', 1],
      ['urad', 5],
    ],
  },
  gongura: {
    c: '#3e3b1b',
    mottle: ['#53502a', '#2a2812'],
    rough: 0.28,
    gloss: 0.5,
    dome: 0.005,
    lump: 0.002,
    oil: '#7a3812',
    flecks: [['#6a7a2a', 90, 1.4]],
    bits: [
      ['chilliRed', 3],
      ['garlic', 5],
      ['mustard', 10],
    ],
  },
  avakaya: {
    c: '#a11f0d',
    mottle: ['#bd341a', '#741408'],
    rough: 0.2,
    gloss: 0.7,
    dome: 0.006,
    lump: 0.0025,
    oil: '#c8321a',
    flecks: [['#e8c050', 140, 1]],
    bits: [
      ['mango', 7],
      ['garlic', 2],
    ],
  },
  sambar: {
    c: '#b25d1c',
    mottle: ['#c4722a', '#8c4414'],
    rough: 0.12,
    gloss: 0.6,
    dome: 0,
    lump: 0.0004,
    oil: '#d2741e',
    flecks: [
      ['#f0c060', 160, 1.2],
      ['#3f7d28', 30, 1.4],
    ],
    bits: [
      ['drumstick', 2],
      ['shallot', 4],
      ['tomato', 3],
      ['curry', 2],
      ['coriander', 5],
      ['mustard', 8],
    ],
  },
  rasam: {
    c: '#953717',
    mottle: ['#ad4a22', '#76280f'],
    rough: 0.06,
    gloss: 0.8,
    dome: 0,
    lump: 0.0003,
    flecks: [['#e8a060', 40, 1.4]],
    bits: [
      ['coriander', 9],
      ['tomato', 3],
      ['mustard', 10],
      ['curry', 2],
      ['garlic', 2],
      ['pepper', 5],
    ],
  },
  podi_ghee: {
    c: '#a65f2a',
    mottle: ['#c8904a', '#7a3a18'],
    rough: 0.92,
    dome: 0.014,
    lump: 0.0026,
    flecks: [
      ['#c8904a', 900, 1.2],
      ['#7a3a18', 700, 1.1],
      ['#f2e2c0', 120, 1],
    ],
    bits: [['sesame', 16]],
  },
  curd: { c: '#f6f4ec', mottle: ['#ffffff', '#e6e3d8'], rough: 0.3, gloss: 0.3, dome: 0.005, lump: 0.001, flecks: [] },
  appadam: { c: '#f0d898' },
  aloo_curry: {
    c: '#d49e2a',
    mottle: ['#e8b83a', '#b4821e'],
    rough: 0.34,
    gloss: 0.3,
    dome: 0.006,
    lump: 0.002,
    flecks: [['#3f7d28', 40, 1.3]],
    bits: [
      ['potato', 8],
      ['mustard', 12],
      ['curry', 2],
      ['chilliGreen', 4],
      ['coriander', 4],
      ['onion', 6],
    ],
  },
  salan: {
    c: '#8a4518',
    mottle: ['#a8581e', '#68300f'],
    rough: 0.16,
    gloss: 0.6,
    dome: 0.001,
    lump: 0.0008,
    oil: '#c8501a',
    flecks: [['#d8b070', 90, 1.2]],
    bits: [
      ['greenChilli', 2],
      ['sesame', 10],
      ['curry', 2],
    ],
  },
  raita: {
    c: '#f1efe4',
    mottle: ['#fbfaf4', '#e2dfd2'],
    rough: 0.4,
    dome: 0.004,
    lump: 0.001,
    flecks: [
      ['#c0261a', 30, 1.2],
      ['#5a3a20', 24, 1],
    ],
    bits: [
      ['onion', 14],
      ['cucumber', 8],
      ['coriander', 6],
    ],
  },
  pappu: {
    c: '#dfad38',
    mottle: ['#ecc050', '#c48f26'],
    rough: 0.3,
    gloss: 0.3,
    dome: 0.002,
    lump: 0.0012,
    flecks: [
      ['#2a1a12', 30, 1],
      ['#f6d878', 80, 1.4],
    ],
    bits: [
      ['mustard', 12],
      ['curry', 2],
      ['chilliRed', 1],
      ['tomato', 3],
      ['garlic', 3],
    ],
  },
};

// a side's surface: its colour mottled, oil gathered at the rim, specks
export function sideTex(kit, id) {
  return kit.get(`tex:side:${id}`, () =>
    paint(256, 256, (g, w) => {
      const r = rng(id.length * 31 + id.charCodeAt(0));
      const c = w / 2;
      if (id === 'froth') return froth(g, w, r);
      if (id === 'chai') return chai(g, w, r);
      if (id === 'biscuit') return biscuit(g, w, r);
      const s = SIDE_SPECS[id];
      g.fillStyle = s.c;
      g.fillRect(0, 0, w, w);
      const [light, dark] = s.mottle ?? [s.c, s.c];
      for (let i = 0; i < 260; i++) {
        const [x, y] = [r() * w, r() * w];
        const rr = 6 + r() * 26;
        const gr = g.createRadialGradient(x, y, 0, x, y, rr);
        const col = r() < 0.5 ? light : dark;
        gr.addColorStop(0, rgba(col, 0.35));
        gr.addColorStop(1, rgba(col, 0));
        g.fillStyle = gr;
        g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
      }
      if (s.oil) {
        const ring = g.createRadialGradient(c, c, c * 0.62, c, c, c);
        ring.addColorStop(0, rgba(s.oil, 0));
        ring.addColorStop(1, rgba(s.oil, 0.75));
        g.fillStyle = ring;
        g.fillRect(0, 0, w, w);
        for (let i = 0; i < 40; i++) {
          const a = r() * TAU;
          const d = (0.3 + r() * 0.6) * c;
          g.fillStyle = rgba(s.oil, 0.35);
          g.beginPath();
          g.ellipse(c + Math.cos(a) * d, c + Math.sin(a) * d, 2 + r() * 6, 1.5 + r() * 4, r() * 3, 0, TAU);
          g.fill();
        }
      }
      for (const [col, n, sz] of s.flecks ?? []) {
        g.fillStyle = col;
        for (let i = 0; i < n; i++) {
          g.globalAlpha = 0.5 + r() * 0.5;
          g.beginPath();
          g.ellipse(r() * w, r() * w, sz * (0.5 + r()), sz * (0.4 + r() * 0.6), r() * 3, 0, TAU);
          g.fill();
        }
      }
      g.globalAlpha = 1;
    }),
  );
}

function froth(g, w, r) {
  g.fillStyle = '#c9965e';
  g.fillRect(0, 0, w, w);
  const c = w / 2;
  const gr = g.createRadialGradient(c, c, 0, c, c, c);
  gr.addColorStop(0, 'rgba(226,196,152,0.85)');
  gr.addColorStop(0.7, 'rgba(206,164,112,0.5)');
  gr.addColorStop(1, 'rgba(150,92,48,0.85)');
  g.fillStyle = gr;
  g.fillRect(0, 0, w, w);
  for (let i = 0; i < 900; i++) {
    const [x, y] = [r() * w, r() * w];
    const s = 0.8 + r() * r() * 5;
    g.strokeStyle = `rgba(140,90,50,${0.25 + r() * 0.3})`;
    g.fillStyle = `rgba(250,236,214,${0.4 + r() * 0.4})`;
    g.lineWidth = 0.7;
    g.beginPath();
    g.arc(x, y, s, 0, TAU);
    g.fill();
    g.stroke();
  }
}

function chai(g, w, r) {
  g.fillStyle = '#c99260';
  g.fillRect(0, 0, w, w);
  // the malai's skin: soft wrinkles
  for (let i = 0; i < 60; i++) {
    g.strokeStyle = `rgba(240,214,178,${0.15 + r() * 0.25})`;
    g.lineWidth = 1 + r() * 2;
    g.beginPath();
    const [x, y] = [r() * w, r() * w];
    g.moveTo(x, y);
    g.bezierCurveTo(x + (r() - 0.5) * 60, y + (r() - 0.5) * 60, x + (r() - 0.5) * 60, y + (r() - 0.5) * 60, x + (r() - 0.5) * 80, y + (r() - 0.5) * 80);
    g.stroke();
  }
  const c = w / 2;
  const ring = g.createRadialGradient(c, c, c * 0.75, c, c, c);
  ring.addColorStop(0, 'rgba(230,200,160,0)');
  ring.addColorStop(1, 'rgba(236,212,176,0.9)');
  g.fillStyle = ring;
  g.fillRect(0, 0, w, w);
}

function biscuit(g, w, r) {
  const c = w / 2;
  const gr = g.createRadialGradient(c, c, 0, c, c, c);
  gr.addColorStop(0, '#e2b468');
  gr.addColorStop(0.75, '#d49a4a');
  gr.addColorStop(1, '#a8682a');
  g.fillStyle = gr;
  g.fillRect(0, 0, w, w);
  for (let i = 0; i < 1500; i++) {
    g.fillStyle = r() < 0.5 ? 'rgba(255,240,200,0.5)' : 'rgba(150,90,40,0.3)';
    g.fillRect(r() * w, r() * w, 1 + r() * 2, 1 + r() * 2);
  }
  // the docker's pricks
  g.fillStyle = 'rgba(120,70,30,0.6)';
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    const d = i === 0 ? 0 : c * 0.45;
    g.beginPath();
    g.arc(c + Math.cos(a) * d, c + Math.sin(a) * d, 3, 0, TAU);
    g.fill();
  }
}

const lathe = (pts, seg = 48) =>
  new THREE.LatheGeometry(
    pts.map(([a, b]) => new THREE.Vector2(a, b)),
    seg,
  );

export function drinkGeo(kit, kind) {
  return kit.get(`geo:drink:${kind}`, () => {
    if (kind === 'froth') return discGeo(kit, 0.007, 0.0012, 9).clone();
    if (kind === 'saucer')
      return lathe(
        [
          [0, 0.0012],
          [0.03, 0.0012],
          [0.031, 0],
          [0.034, 0],
          [0.034, 0.002],
          [0.06, 0.0105],
          [0.068, 0.0145],
          [0.0675, 0.016],
          [0.059, 0.0125],
          [0.032, 0.0056],
          [0, 0.0056],
        ],
        64,
      );
    if (kind === 'chaiBody') {
      const V = VESSELS.glass;
      return lathe([
        [0, V.floor],
        [V.inner(V.floor) - 0.0006, V.floor],
        [V.inner(V.rim) - 0.0006, V.rim],
        [0, V.rim],
      ]);
    }
    if (kind === 'biscuit')
      return lathe(
        [
          [0, 0],
          [0.025, 0],
          [0.0278, 0.0025],
          [0.0282, 0.0065],
          [0.025, 0.0092],
          [0.012, 0.0098],
          [0, 0.0099],
        ],
        40,
      );
    throw new Error(`no drink part ${kind}`);
  });
}

// ── the banana leaf ──
const LW = 0.56;
const LD = 0.36;

function leafTex(kit, kind) {
  return kit.get(`tex:leaf:${kind}`, () =>
    paint(
      1024,
      660,
      (g, w, h) => {
        const r = rng(kind === 'alpha' ? 81 : 82);
        // the outline: square at the midrib (far, top), round at the near corners, the tip to the right
        const outline = () => {
          g.beginPath();
          g.moveTo(10, 0);
          g.lineTo(w - 120, 0);
          g.quadraticCurveTo(w - 4, 30, w - 6, h * 0.42);
          g.quadraticCurveTo(w - 10, h - 30, w - 160, h - 8);
          g.lineTo(90, h - 4);
          g.quadraticCurveTo(6, h - 16, 4, h - 120);
          g.lineTo(4, 0);
          g.closePath();
        };
        if (kind === 'alpha') {
          g.fillStyle = '#000';
          g.fillRect(0, 0, w, h);
          g.fillStyle = '#fff';
          outline();
          g.fill();
          // splits along the veins, in from the near edge
          g.strokeStyle = '#000';
          for (let i = 0; i < 6; i++) {
            const x = 140 + r() * (w - 360);
            const len = 40 + r() * 120;
            g.lineWidth = 1.5 + r() * 2.5;
            g.beginPath();
            g.moveTo(x, h);
            g.lineTo(x - len * 0.35, h - len);
            g.stroke();
          }
          return;
        }
        const grad = g.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, '#1d5418');
        grad.addColorStop(0.08, '#24621c');
        grad.addColorStop(0.5, '#2a6e20');
        grad.addColorStop(1, '#22601a');
        g.fillStyle = grad;
        g.fillRect(0, 0, w, h);
        // the fine striations, slanting from the midrib
        for (let x = -200; x < w + 100; x += 2.2) {
          const major = Math.round(x / 2.2) % 11 === 0;
          g.strokeStyle = major ? 'rgba(150,200,100,0.22)' : r() < 0.5 ? 'rgba(10,40,10,0.14)' : 'rgba(120,180,90,0.07)';
          g.lineWidth = major ? 1.6 : 1;
          g.beginPath();
          g.moveTo(x, 18);
          g.quadraticCurveTo(x + 40, h * 0.5, x + 120, h);
          g.stroke();
        }
        // sheen and a few blotches
        for (let i = 0; i < 40; i++) {
          const [x, y] = [r() * w, r() * h];
          const s = 30 + r() * 120;
          const gr = g.createRadialGradient(x, y, 0, x, y, s);
          gr.addColorStop(0, r() < 0.5 ? 'rgba(120,190,80,0.18)' : 'rgba(20,70,20,0.15)');
          gr.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = gr;
          g.fillRect(x - s, y - s, s * 2, s * 2);
        }
        // the midrib
        const mid = g.createLinearGradient(0, 0, 0, 26);
        mid.addColorStop(0, '#9fc25a');
        mid.addColorStop(0.6, '#b8d270');
        mid.addColorStop(1, 'rgba(120,180,70,0)');
        g.fillStyle = mid;
        g.fillRect(0, 0, w, 26);
        // a dry, brown edge here and there
        for (let i = 0; i < 18; i++) {
          const x = r() * w;
          const gr = g.createRadialGradient(x, h, 0, x, h, 18 + r() * 30);
          gr.addColorStop(0, 'rgba(120,100,40,0.55)');
          gr.addColorStop(1, 'rgba(120,100,40,0)');
          g.fillStyle = gr;
          g.fillRect(x - 50, h - 50, 100, 50);
        }
      },
      { srgb: kind !== 'alpha' },
    ),
  );
}

export function leafGeo(kit) {
  return kit.get('geo:leaf', () => {
    const g = new THREE.PlaneGeometry(LW, LD, 84, 54);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const [x, z] = [p.getX(i), p.getZ(i)];
      const near = Math.max(0, (z - LD * 0.25) / (LD * 0.25));
      const far = Math.max(0, (-z - LD * 0.42) / (LD * 0.08));
      const tip = Math.max(0, (x - LW * 0.36) / (LW * 0.14));
      const y = 0.0012 + near * near * 0.012 + far * 0.004 + tip * tip * 0.006 + Math.sin((x + z * 0.35) * 260) * 0.0004 + fbm(x * 8, 0, z * 8, 3) * 0.0025;
      p.setY(i, y);
    }
    g.computeVertexNormals();
    return g;
  });
}

export function leafMat(kit) {
  return kit.get('mat:leaf', () => {
    const map = leafTex(kit, 'colour');
    return new THREE.MeshPhysicalMaterial({ map, bumpMap: map, bumpScale: 0.8, alphaMap: leafTex(kit, 'alpha'), alphaTest: 0.5, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.3, side: THREE.DoubleSide, color: 0xb8c0b0 });
  });
}
