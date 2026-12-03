// What makes a common room lived in (the design’s §4.4), built into its
// kit: oak wainscot round a round room, candles in iron brackets on the
// wall and in sticks on the tables, a ring of them hung from the roof,
// pictures in gilt frames, curtains gathered at a window, cushions and
// piles of books. Anything that burns gives back where its flame is, for
// the room to light (parts/light.js’s flames: one draw however many).
//
//   wainscot(kit, { r, h, gaps, segs, mat, rail }) round a round room, clear of its doorways
//   sconce(kit, { at: [x, y, z], ry }) → [x, y, z]   candlestick(kit, { at, h, mat }) → [x, y, z]
//   chandelier(kit, { at: [x, y, z] (its ring), r, n, drop, mat }) → [[x, y, z]]
//   picture(kit, { at, ry, w, h, tones: [sky, land] }) (a painting from the portraits' atlas; the tones without a page)   curtain(kit, { at, ry, w, h, colour, side })
//   dressBox(kit, { W, L, H, walls, panel, skip, at }): a square room’s walls (half-width W, half-length L): oak panelling
//     on the walls named in `walls` (letters of n, s, e, w; n is −z), a moulded cornice under the ceiling on all four
//   windowDress(kit, { at: [x, y, z] (the light’s foot, on the wall’s face), w, h, ry, stone, lights }): the stone
//     round a window: its pointed head filled, a roll round the arch, tracery in it, a sill
//   cushion(kit, { at, ry, colour, s })   bookpile(kit, { at, n, ry, seed })

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { PROFILES, archMould, course, ring, sweep, tracery } from '../parts/stone';
import { archPanel } from '../parts/glass';
import { panelling } from '../hallShell';
import { LEATHERS } from '../parts/shelves';
import { stillGeometry, stillMaterial } from '../portraits';

const norm = (x) => ((x % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
const inGap = (a, [g0, g1], pad = 0) => {
  const [x, s, e] = [norm(a), norm(g0 - pad), norm(g1 + pad)];
  return s <= e ? x >= s && x <= e : x >= s || x <= e;
};

export function wainscot(kit, { r, h = 1.5, gaps = [], segs = 28, mat = 'oak', rail = 'darkoak' }) {
  const run = (Math.PI * 2) / segs;
  const len = 2 * r * Math.tan(run / 2);
  for (let i = 0; i < segs; i++) {
    const a = (i + 0.5) * run;
    if (gaps.some((g) => inGap(a, g, run * 0.6))) continue;
    const at = (d) => [Math.sin(a) * (r - d), Math.cos(a) * (r - d)];
    const put = (m, d, y, w, hh, t) => kit.box(m, at(d)[0], y, at(d)[1], w, hh, t, { ry: a });
    put(mat, 0.03, 0, len + 0.04, h, 0.04);
    put(rail, 0.06, 0, len + 0.04, 0.26, 0.06);
    put(rail, 0.06, h - 0.16, len + 0.04, 0.16, 0.07);
    put(rail, 0.085, h, len + 0.06, 0.05, 0.13);
    // a stile at the joint (the next run’s too: each draws its left), a raised field between
    const j = [Math.sin(a - run / 2) * (r - 0.06), Math.cos(a - run / 2) * (r - 0.06)];
    kit.box(rail, j[0], 0.26, j[1], 0.12, h - 0.42, 0.07, { ry: a - run / 2 });
    put(mat, 0.065, 0.4, len - 0.34, h - 0.7, 0.03);
  }
}

export function sconce(kit, { at, ry = 0 }) {
  const [x, y, z] = at;
  const out = (d) => [x + Math.sin(ry) * d, z + Math.cos(ry) * d];
  kit.cyl('iron', x, y - 0.1, z, 0.07, 0.07, 0.02, { seg: 8, rx: Math.PI / 2, ry });
  const [ax, az] = out(0.12);
  kit.box('iron', ax, y - 0.02, az, 0.025, 0.025, 0.24, { ry });
  const [cx, cz] = out(0.22);
  kit.cyl('iron', cx, y - 0.03, cz, 0.05, 0.03, 0.03, { seg: 8 });
  kit.cyl('wax', cx, y, cz, 0.017, 0.019, 0.15, { seg: 6 });
  return [cx, y + 0.15, cz];
}

const STICK = [[0.07, 0], [0.075, 0.012], [0.03, 0.03], [0.018, 0.08], [0.03, 0.12], [0.016, 0.16], [0.02, 0.21], [0.04, 0.225], [0.042, 0.24]];
export function candlestick(kit, { at, h = 0.24, mat = 'brass' }) {
  const k = h / 0.24;
  kit.add(mat, new THREE.LatheGeometry(STICK.map(([r, y]) => new THREE.Vector2(r * k, y * k)), 10), { at });
  kit.cyl('wax', at[0], at[1] + h, at[2], 0.015, 0.017, 0.14, { seg: 6 });
  return [at[0], at[1] + h + 0.14, at[2]];
}

export function chandelier(kit, { at, r = 0.9, n = 8, drop = 1.6, mat = 'iron' }) {
  const [x, y, z] = at;
  kit.add(mat, new THREE.TorusGeometry(r, 0.03, 6, 28).rotateX(Math.PI / 2), { at });
  kit.add(mat, new THREE.TorusGeometry(r * 0.45, 0.02, 6, 20).rotateX(Math.PI / 2), { at: [x, y + 0.12, z] });
  const flames = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const [cx, cz] = [x + Math.cos(a) * r, z + Math.sin(a) * r];
    kit.cyl(mat, cx, y + 0.02, cz, 0.055, 0.035, 0.035, { seg: 8 });
    kit.cyl('wax', cx, y + 0.05, cz, 0.016, 0.018, 0.14, { seg: 6 });
    flames.push([cx, y + 0.19, cz]);
    if (i % 2 === 0) kit.box(mat, x + Math.cos(a) * r * 0.72, y + 0.05, z + Math.sin(a) * r * 0.72, r * 0.56, 0.02, 0.02, { ry: -a });
  }
  // (three chains up to a rose on the ceiling)
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.3;
    const g = new THREE.CylinderGeometry(0.008, 0.008, Math.hypot(drop, r * 0.45), 4);
    g.rotateZ(Math.atan2(r * 0.45, drop));
    g.rotateY(-a);
    kit.add(mat, g, { at: [x + Math.cos(a) * r * 0.225, y + 0.12 + drop / 2, z + Math.sin(a) * r * 0.225] });
  }
  kit.cyl(mat, x, y + 0.12 + drop, z, 0.09, 0.05, 0.05, { seg: 8 });
  return flames;
}

// a picture: a moulded gilt frame and a dim old canvas in it (a sky over a land: it is flat, as a picture is)
const FRAME = [[-0.06, 0], [1, 0], [1, 0.28], [0.82, 0.5], [0.6, 0.3], [0.34, 0.56], [0.12, 0.34], [-0.06, 0.4]];
export function picture(kit, { at, ry = 0, w = 0.9, h = 0.7, tones = ['#3a4a52', '#2a2a1c'] }) {
  const t = 0.06 + Math.max(w, h) * 0.05;
  const a = w / 2;
  const b = h / 2;
  kit.add('gold', sweep([[0, -b], [-a, -b], [-a, b], [a, b], [a, -b], [0, -b]], FRAME.map(([o, z]) => [o * t, z * t])), { at, ry });
  const back = (d) => [at[0] + Math.sin(ry) * d, at[2] + Math.cos(ry) * d];
  const [x0, z0] = back(0.004);
  // (a painting from the portraits' atlas, which subject by where it hangs; two flat tones only where there is
  // no page to paint it on: they read as a card, not a picture)
  const still = stillMaterial();
  if (still) {
    kit.add(still, stillGeometry(w, h, Math.round(Math.abs(at[0] * 7 + at[1] * 3 + at[2] * 5))), { at: [x0, at[1], z0], ry });
    return;
  }
  kit.box(kit.paint(tones[0], { rough: 0.7 }), x0, at[1] - b, z0, w, h, 0.006, { ry });
  const [x1, z1] = back(0.008);
  kit.box(kit.paint(tones[1], { rough: 0.7 }), x1, at[1] - b, z1, w, h * 0.42, 0.006, { ry });
}

// a curtain gathered to one side of a window: cloth in deep folds from a rod
export function curtain(kit, { at, ry = 0, w = 0.7, h = 3, colour = '#7a1c22', side = 1 }) {
  const g = new THREE.PlaneGeometry(w, h, 28, 6);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const hang = 0.5 - p.getY(i) / h;
    // (gathered a little above the foot by a tie: narrower there)
    const waist = 1 - 0.35 * Math.exp(-(((hang - 0.72) / 0.12) ** 2));
    p.setX(i, p.getX(i) * waist + side * (1 - waist) * w * 0.25);
    p.setZ(i, Math.sin((p.getX(i) / w) * 26) * 0.045 * (0.5 + hang * 0.5));
  }
  g.translate(0, -h / 2, 0.06);
  g.computeVertexNormals();
  kit.add(kit.paint(colour, { rough: 0.95, side: THREE.DoubleSide }), g, { at, ry });
  kit.cyl('brass', at[0], at[1] + 0.03, at[2], 0.015, 0.015, w + 0.2, { seg: 6, rz: Math.PI / 2, ry });
}

export function cushion(kit, { at, ry = 0, colour = '#c9a24a', s = 0.42 }) {
  kit.add(kit.paint(colour, { rough: 0.95 }), new RoundedBoxGeometry(s, s * 0.34, s, 3, s * 0.16), { at, ry, rx: 0.25 });
}

export function bookpile(kit, { at, n = 3, ry = 0, seed = 1 }) {
  let y = at[1];
  for (let i = 0; i < n; i++) {
    const r = Math.abs(Math.sin((seed + i) * 12.9898) * 43758.5453) % 1;
    const t = 0.03 + r * 0.03;
    kit.box(kit.paint(LEATHERS[Math.floor(r * 97) % LEATHERS.length], { rough: 0.7 }), at[0], y, at[2], 0.2 + r * 0.06, t, 0.27 + r * 0.05, { ry: ry + (r - 0.5) * 0.9 });
    y += t;
  }
}

// a moulded ring at a height (a picture rail, a dado) round a round room
export const railRound = (kit, { r, y, mat = 'darkoak' }) => kit.add(mat, ring(PROFILES.rail.map(([o, z]) => [z, o]), r, { n: 56 }), { at: [0, y, 0] });

export function dressBox(kit, { W, L, H, walls = 'nsw', panel = 1.5, stone = 'freestone', skip = {}, at = [0, 0, 0] }) {
  const [cx, cy, cz] = at;
  const board = {
    n: (m, u, y, w, h, proud, off) => kit.box(m, cx + u, cy + y, cz - L + off, w, h, proud),
    s: (m, u, y, w, h, proud, off) => kit.box(m, cx + u, cy + y, cz + L - off, w, h, proud),
    w: (m, u, y, w, h, proud, off) => kit.box(m, cx - W + off, cy + y, cz + u, proud, h, w),
    e: (m, u, y, w, h, proud, off) => kit.box(m, cx + W - off, cy + y, cz + u, proud, h, w),
  };
  for (const k of walls) {
    const half = k === 'n' || k === 's' ? W : L;
    // (skip: { wall: [[from, to]] } stretches left bare: a door, a hearth)
    let from = -half + 0.05;
    for (const [a, b] of [...(skip[k] ?? []), [half - 0.05, half]].sort((p, q) => p[0] - q[0])) {
      if (a - from > 0.6) panelling(board[k], from, a, panel);
      from = Math.max(from, b);
    }
  }
  kit.add(stone, course(PROFILES.cornice, W * 2), { at: [cx - W, cy + H - 0.5, cz - L], ry: 0 });
  kit.add(stone, course(PROFILES.cornice, L * 2), { at: [cx + W, cy + H - 0.5, cz - L], ry: -Math.PI / 2 });
  kit.add(stone, course(PROFILES.cornice, W * 2), { at: [cx + W, cy + H - 0.5, cz + L], ry: Math.PI });
  kit.add(stone, course(PROFILES.cornice, L * 2), { at: [cx - W, cy + H - 0.5, cz + L], ry: Math.PI / 2 });
}

export function windowDress(kit, { at, w, h, ry = 0, stone = 'freestone', wall = 'ashlar', lights = 2 }) {
  const out = (d) => [at[0] + Math.sin(ry) * d, at[1], at[2] + Math.cos(ry) * d];
  kit.add(wall, archPanel(w, h, 0.5, { frame: 0.12 }), { at: out(-0.2), ry });
  kit.add(stone, archMould(w, h, PROFILES.roll.map(([o, z]) => [o * 0.8, z * 0.8])), { at: out(0.04), ry });
  kit.add(stone, tracery(w, h, { lights, bar: 0.12, depth: 0.14 }), { at: out(0.03), ry });
  const [x, y, z] = out(0.14);
  kit.box(stone, x, y - 0.18, z, w + 0.5, 0.18, 0.3, { ry });
}
