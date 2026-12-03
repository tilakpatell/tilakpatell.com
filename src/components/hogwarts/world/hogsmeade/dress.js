// What makes Hogsmeade’s street more than its walls (the design’s §4.9):
// the things on show behind a shop’s glass, built, on shelves, lit by the
// shop (sweets in jars, books, hats on stands, bottles: each shop its own);
// a street lamp’s lantern, glazed in an iron frame; and the snow’s
// thickness: a slab on every roof with a roll at its eave and icicles
// under it, a cap on every sill, drifts against the walls. Into the
// village’s buckets, in whatever frame the caller is in.
//
//   display(F, M, { id, x, w, y0, h, back, depth, seed, spare, goods })  the goods in one bay: back wall, shelves, goods, glass (spare: fewer of them;
//     goods: the frame the shelves and what is on them go in, F’s own by default, the window round them in F)
//   lantern(F, M, x, y, z) → the lantern’s middle
//   snowSlab(F, M, { len, L, a, at, ry, icicles, seed })  on a roof slab (./house.js’s slab, the same numbers)
//   snowCap(F, M, x, y, z, w, d)   a cap of snow on something flat
//   drift(F, M, x, y, z, r, { sx, sz })   a mound against a wall or a kerb

import * as THREE from 'three';
import { KIND } from './lettering';

const rndOf = (seed) => {
  let s = (seed * 9301 + 49297) % 233280 || 1;
  return () => ((s = (s * 9301 + 49297) % 233280) / 233280);
};
const pick = (r, list) => list[Math.floor(r() * list.length) % list.length];

const SWEETS = ['#d8344a', '#f0b430', '#5aa84a', '#e8e0d0', '#8a4ad0', '#f07a2a', '#e86aa0', '#4aa0d8'];
const CLOTH = ['#5a2a6a', '#2a4a7a', '#7a2a2a', '#2a5a3a', '#8a6a2a', '#30303a'];
const BOOKS = ['#6a2a22', '#22405a', '#2f4a2c', '#5a4a22', '#3a2a4a', '#7a5a3a', '#242830'];
const BRIGHT = ['#e8342a', '#f0c02a', '#2a8ae0', '#3ab04a', '#e06ad0', '#f08a2a'];
const BRASS = '#c8a04a';

// one thing on a shelf, by kind, at (x, y, z), its foot on the shelf; returns how wide it was
const THINGS = {
  jar(F, M, r, x, y, z) {
    const c = pick(r, SWEETS);
    const h = 0.16 + r() * 0.1;
    F.cyl(M.show, x, y, z, 0.07, 0.065, h, { seg: 8, tint: c });
    F.cyl(M.show, x, y + h, z, 0.05, 0.07, 0.025, { seg: 8, tint: '#d8d8d0' });
    F.cyl(M.show, x, y + h + 0.025, z, 0.056, 0.056, 0.03, { seg: 8, tint: BRASS });
    return 0.19;
  },
  lolly(F, M, r, x, y, z) {
    F.cyl(M.show, x, y, z, 0.045, 0.06, 0.05, { seg: 6, tint: '#e8e0d0' });
    for (const dx of [-0.03, 0.02, 0.05]) {
      const h = 0.16 + r() * 0.1;
      F.cyl(M.show, x + dx, y + 0.04, z, 0.006, 0.006, h, { seg: 4, tint: '#e8e0d0', rz: dx * -4 });
      F.add(M.show, new THREE.SphereGeometry(0.035, 6, 5), { at: [x + dx - dx * 4 * h * 0.25, y + 0.04 + h, z], tint: pick(r, SWEETS), scale: [1, 1, 0.5] });
    }
    return 0.2;
  },
  boxOf(F, M, r, x, y, z, tints = BRIGHT) {
    const w = 0.14 + r() * 0.1;
    const h = 0.08 + r() * 0.12;
    F.box(M.show, x, y, z, w, h, 0.14, { tint: pick(r, tints), ry: (r() - 0.5) * 0.5 });
    if (r() > 0.5) F.box(M.show, x, y + h, z, w * 0.75, h * 0.7, 0.11, { tint: pick(r, tints), ry: (r() - 0.5) * 0.7 });
    return w + 0.05;
  },
  book(F, M, r, x, y, z) {
    const n = 3 + Math.floor(r() * 4);
    let dx = 0;
    for (let i = 0; i < n; i++) {
      const t = 0.03 + r() * 0.035;
      const h = 0.2 + r() * 0.1;
      F.box(M.show, x + dx + t / 2, y, z, t, h, 0.16, { tint: pick(r, BOOKS), rz: i === n - 1 && r() > 0.5 ? -0.25 : 0 });
      dx += t + 0.004;
    }
    return dx + 0.06;
  },
  stack(F, M, r, x, y, z) {
    let h = 0;
    const n = 2 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const t = 0.035 + r() * 0.03;
      F.box(M.show, x + 0.11, y + h, z, 0.2, t, 0.15, { tint: pick(r, BOOKS), ry: (r() - 0.5) * 0.6 });
      h += t;
    }
    return 0.28;
  },
  bottle(F, M, r, x, y, z) {
    const c = pick(r, ['#2f5a3a', '#5a3a1e', '#2a3a5a', '#7a2a22', '#3a3a3a']);
    const h = 0.16 + r() * 0.08;
    F.cyl(M.show, x, y, z, 0.04, 0.045, h, { seg: 7, tint: c });
    F.cyl(M.show, x, y + h, z, 0.015, 0.04, 0.05, { seg: 7, tint: c });
    F.cyl(M.show, x, y + h + 0.05, z, 0.015, 0.015, 0.05, { seg: 6, tint: c });
    F.cyl(M.show, x, y + h * 0.3, z, 0.047, 0.047, h * 0.35, { seg: 7, tint: '#d8c8a0', open: true });
    return 0.13;
  },
  tankard(F, M, r, x, y, z) {
    F.cyl(M.show, x, y, z, 0.05, 0.055, 0.12, { seg: 8, tint: '#9a9a9c' });
    F.add(M.show, new THREE.TorusGeometry(0.035, 0.01, 4, 8, Math.PI), { at: [x + 0.05, y + 0.06, z], rz: -Math.PI / 2, tint: '#9a9a9c' });
    return 0.16;
  },
  barrel(F, M, r, x, y, z) {
    F.cyl(M.show, x + 0.1, y, z, 0.1, 0.1, 0.26, { seg: 10, tint: '#6a4a2a' });
    for (const dy of [0.04, 0.2]) F.cyl(M.show, x + 0.1, y + dy, z, 0.104, 0.104, 0.02, { seg: 10, tint: '#3a3632', open: true });
    return 0.26;
  },
  hat(F, M, r, x, y, z) {
    const c = pick(r, CLOTH);
    F.cyl(M.show, x + 0.1, y, z, 0.012, 0.05, 0.16, { seg: 6, tint: '#5a4028' });
    F.cyl(M.show, x + 0.1, y + 0.16, z, 0.14, 0.14, 0.012, { seg: 12, tint: c });
    F.add(M.show, new THREE.ConeGeometry(0.075, 0.24, 10).translate(0, 0.12, 0), { at: [x + 0.1, y + 0.17, z], rz: (r() - 0.5) * 0.3, tint: c });
    F.cyl(M.show, x + 0.1, y + 0.172, z, 0.078, 0.078, 0.025, { seg: 10, tint: BRASS, open: true });
    return 0.32;
  },
  cloth(F, M, r, x, y, z) {
    let h = 0;
    for (let i = 0; i < 3; i++) {
      F.box(M.show, x + 0.12, y + h, z, 0.22 - i * 0.01, 0.045, 0.16, { tint: pick(r, CLOTH), ry: (r() - 0.5) * 0.2 });
      h += 0.045;
    }
    return 0.28;
  },
  quill(F, M, r, x, y, z) {
    F.cyl(M.show, x + 0.05, y, z, 0.035, 0.045, 0.07, { seg: 7, tint: '#1c2030' });
    F.add(M.show, new THREE.ConeGeometry(0.02, 0.26, 4).translate(0, 0.13, 0), { at: [x + 0.05, y + 0.05, z], rz: -0.35, scale: [1, 1, 0.3], tint: pick(r, ['#e8e0d0', '#a03a2a', '#3a5a8a', '#2a2a2a']) });
    return 0.17;
  },
  scroll(F, M, r, x, y, z) {
    for (let i = 0; i < 3; i++) F.cyl(M.show, x + 0.1, y + 0.03 + (i === 2 ? 0.052 : 0), z - 0.04 + (i === 2 ? 0.03 : i * 0.065), 0.03, 0.03, 0.2, { seg: 6, rz: Math.PI / 2, tint: '#d8c8a0' });
    return 0.26;
  },
  parcel(F, M, r, x, y, z) {
    const w = 0.16 + r() * 0.1;
    const h = 0.1 + r() * 0.08;
    const ry = (r() - 0.5) * 0.5;
    F.box(M.show, x + w / 2, y, z, w, h, 0.15, { tint: '#a8885a', ry });
    F.box(M.show, x + w / 2, y, z, 0.012, h + 0.004, 0.154, { tint: '#e8e0d0', ry });
    F.box(M.show, x + w / 2, y, z, w + 0.004, h + 0.004, 0.012, { tint: '#e8e0d0', ry });
    return w + 0.05;
  },
  owl(F, M, r, x, y, z) {
    const c = pick(r, ['#e8e4da', '#8a6238', '#c9a877', '#5a5048']);
    F.add(M.show, new THREE.SphereGeometry(0.07, 8, 6), { at: [x + 0.08, y + 0.1, z], scale: [1, 1.35, 0.9], tint: c });
    F.add(M.show, new THREE.SphereGeometry(0.055, 8, 6), { at: [x + 0.08, y + 0.22, z + 0.01], tint: c });
    for (const e of [-1, 1]) F.add(M.show, new THREE.SphereGeometry(0.013, 5, 4), { at: [x + 0.08 + e * 0.022, y + 0.23, z + 0.055], tint: '#f0c040' });
    return 0.2;
  },
  globe(F, M, r, x, y, z) {
    F.cyl(M.show, x + 0.09, y, z, 0.05, 0.07, 0.03, { seg: 8, tint: BRASS });
    F.cyl(M.show, x + 0.09, y + 0.03, z, 0.01, 0.01, 0.07, { seg: 5, tint: BRASS });
    F.add(M.show, new THREE.SphereGeometry(0.075, 10, 8), { at: [x + 0.09, y + 0.17, z], tint: pick(r, ['#4a6a8a', '#8aa0a8', '#c8d0d8', '#6a4a7a']) });
    F.add(M.show, new THREE.TorusGeometry(0.09, 0.008, 4, 14), { at: [x + 0.09, y + 0.17, z], rx: 0.4, tint: BRASS });
    return 0.24;
  },
  scope(F, M, r, x, y, z) {
    for (const [dx, dz] of [[-0.05, 0.03], [0.05, 0.03], [0, -0.05]]) F.cyl(M.show, x + 0.09 + dx, y, z + dz, 0.006, 0.006, 0.2, { seg: 4, tint: '#5a4028', rz: dx * 3, rx: dz * -3 });
    F.cyl(M.show, x + 0.02, y + 0.2, z, 0.022, 0.03, 0.2, { seg: 7, rz: -1.1, tint: BRASS });
    return 0.24;
  },
  ball(F, M, r, x, y, z) {
    const rr = 0.05 + r() * 0.04;
    F.add(M.show, new THREE.SphereGeometry(rr, 8, 6), { at: [x + rr, y + rr, z], tint: pick(r, BRIGHT) });
    return rr * 2 + 0.04;
  },
  rocket(F, M, r, x, y, z) {
    const c = pick(r, BRIGHT);
    F.cyl(M.show, x + 0.04, y, z, 0.03, 0.03, 0.2, { seg: 7, tint: c });
    F.add(M.show, new THREE.ConeGeometry(0.04, 0.08, 7).translate(0, 0.04, 0), { at: [x + 0.04, y + 0.2, z], tint: pick(r, BRIGHT) });
    F.cyl(M.show, x + 0.04, y - 0.0, z + 0.03, 0.004, 0.004, 0.3, { seg: 4, tint: '#c8b080' });
    return 0.12;
  },
  teapot(F, M, r, x, y, z) {
    const c = pick(r, ['#e8a0b8', '#e8e0d0', '#a0c8d8', '#d8b0d0']);
    F.add(M.show, new THREE.SphereGeometry(0.07, 9, 7), { at: [x + 0.09, y + 0.065, z], scale: [1, 0.85, 1], tint: c });
    F.cyl(M.show, x + 0.09, y + 0.12, z, 0.02, 0.035, 0.025, { seg: 7, tint: c });
    F.cyl(M.show, x + 0.16, y + 0.05, z, 0.01, 0.018, 0.09, { seg: 5, rz: -0.9, tint: c });
    F.add(M.show, new THREE.TorusGeometry(0.035, 0.009, 4, 8, Math.PI), { at: [x + 0.03, y + 0.07, z], rz: Math.PI / 2, tint: c });
    return 0.26;
  },
  cake(F, M, r, x, y, z) {
    F.cyl(M.show, x + 0.1, y, z, 0.03, 0.05, 0.08, { seg: 7, tint: '#e8e0d0' });
    F.cyl(M.show, x + 0.1, y + 0.08, z, 0.1, 0.1, 0.012, { seg: 12, tint: '#e8e0d0' });
    F.cyl(M.show, x + 0.1, y + 0.092, z, 0.075, 0.075, 0.07, { seg: 12, tint: pick(r, ['#e8a0b8', '#f0e0c0', '#8a5a3a']) });
    F.add(M.show, new THREE.SphereGeometry(0.014, 5, 4), { at: [x + 0.1, y + 0.17, z], tint: '#c8242a' });
    return 0.26;
  },
  broom(F, M, r, x, y, z) {
    const lean = -0.18 - r() * 0.1;
    F.cyl(M.show, x + 0.1, y + 0.18, z, 0.012, 0.014, 0.75, { seg: 5, rz: lean, tint: '#7a5630' });
    F.add(M.show, new THREE.ConeGeometry(0.06, 0.24, 7).translate(0, 0.12, 0), { at: [x + 0.1, y, z], rz: lean, tint: '#b08a4a' });
    F.cyl(M.show, x + 0.1 - Math.sin(lean) * 0.2, y + Math.cos(lean) * 0.2, z, 0.03, 0.03, 0.03, { seg: 6, rz: lean, tint: BRASS });
    return 0.3;
  },
  hoop(F, M, r, x, y, z) {
    F.cyl(M.show, x + 0.08, y, z, 0.008, 0.012, 0.22, { seg: 5, tint: BRASS });
    F.add(M.show, new THREE.TorusGeometry(0.07, 0.01, 5, 12), { at: [x + 0.08, y + 0.29, z], tint: BRASS });
    return 0.2;
  },
};

// what each kind of shop shows, shelf by shelf (bottom first; the bottom one is the window’s floor)
const SHOWS = {
  honeydukes: [['jar', 'lolly', 'boxOf', 'jar'], ['jar', 'jar', 'lolly'], ['jar']],
  post: [['parcel', 'owl', 'parcel'], ['owl', 'scroll', 'parcel'], ['owl']],
  scrivenshaft: [['quill', 'scroll', 'stack'], ['quill', 'bottle', 'scroll'], ['quill', 'book']],
  gladrags: [['hat', 'cloth'], ['hat', 'cloth', 'hat'], ['cloth']],
  zonkos: [['boxOf', 'ball', 'rocket'], ['rocket', 'boxOf', 'ball'], ['ball', 'rocket']],
  dervish: [['globe', 'scope', 'boxOf'], ['scope', 'globe'], ['globe']],
  tomes: [['stack', 'book'], ['book', 'book', 'stack'], ['book']],
  puddifoot: [['teapot', 'cake'], ['cake', 'teapot', 'cake'], ['teapot']],
  spintwitches: [['broom', 'ball', 'hoop'], ['ball', 'hoop'], ['ball']],
  pub: [['barrel', 'bottle', 'tankard'], ['bottle', 'tankard', 'bottle'], ['bottle']],
  plain: [['book', 'jar'], ['stack', 'bottle'], ['book']],
};
const DRAPE = { honeydukes: '#7a2a4a', post: '#3a3a52', scrivenshaft: '#2a3a2e', gladrags: '#3a2a52', zonkos: '#8a3a1e', dervish: '#2a3a4a', tomes: '#3a2a22', puddifoot: '#a05a78', spintwitches: '#2a4a3a', pub: '#3a2a1c', plain: '#3a3028' };

// the goods in one bay: the wall behind them, the floor of the window draped, shelves on brackets, the goods, the glass
export function display(F, M, { id, x, w, y0, h, back, depth, seed = 1, spare = false, goods = F }) {
  const kind = KIND[id] ?? 'plain';
  const r = rndOf(seed);
  const rows = SHOWS[kind] ?? SHOWS.plain;
  const dim = id === 'hogshead' ? 0.5 : 1;
  const tone = (c) => (dim === 1 ? c : `#${new THREE.Color(c).multiplyScalar(dim).getHexString()}`);
  // (the wall behind: the shop’s panelling, lamplit; a pelmet along the top; the window’s floor)
  F.box(M.show, x, y0, back + 0.02, w, h, 0.04, { tint: tone('#b08050') });
  F.box(M.show, x, y0 + h - 0.16, back + depth - 0.1, w, 0.16, 0.03, { tint: tone(DRAPE[kind]) });
  F.box(M.show, x, y0, back + depth / 2, w, 0.05, depth, { tint: tone(DRAPE[kind]) });
  // (spare: a phone’s window, the floor’s front row and one shelf)
  const n = spare ? 2 : Math.max(2, Math.min(rows.length, Math.floor(h / 0.5)));
  for (let k = 0; k < n; k++) {
    const sy = y0 + 0.05 + (k * (h - 0.25)) / n;
    const sd = k === 0 ? depth - 0.12 : Math.max(0.2, depth * 0.55 - k * 0.04);
    const sz = k === 0 ? back + depth / 2 : back + 0.04 + sd / 2;
    if (k > 0) {
      goods.box(M.show, x, sy - 0.03, sz, w - 0.06, 0.03, sd, { tint: tone('#6a4628') });
      for (const e of [-1, 1]) goods.box(M.show, x + e * (w / 2 - 0.1), sy - 0.14, back + 0.06, 0.03, 0.12, 0.05, { tint: tone(BRASS) });
    }
    // goods along the shelf, front row and (on the window’s floor) a row behind
    const lines = k === 0 && !spare ? [sz + sd * 0.22, sz - sd * 0.2] : [sz];
    for (const [li, lz] of lines.entries()) {
      let cx = x - w / 2 + 0.1 + r() * 0.1;
      let i = Math.floor(r() * 4);
      while (cx < x + w / 2 - 0.26) {
        const what = rows[k][i++ % rows[k].length];
        const lift = li ? 0.1 : 0;
        if (lift) goods.box(M.show, cx + 0.1, sy, lz, 0.24, lift, 0.16, { tint: tone(DRAPE[kind]) });
        const base = goods;
        cx += THINGS[what](dim === 1 ? base : dimmed(base, dim), M, r, cx, sy + lift, lz) + 0.03 + r() * 0.07;
      }
    }
  }
  // the glass over it all, catching the street
  F.add(M.pane, new THREE.PlaneGeometry(w, h), { at: [x, y0 + h / 2, back + depth - 0.01] });
}

// (the Hog’s Head’s window: the same things, under years of dust)
function dimmed(F, k) {
  const t = (o = {}) => ({ ...o, tint: o.tint ? new THREE.Color(o.tint).multiplyScalar(k).lerp(new THREE.Color('#4a4436'), 0.4) : o.tint });
  return {
    box: (m, x, y, z, w, h, d, o) => F.box(m, x, y, z, w, h, d, t(o)),
    cyl: (m, x, y, z, r0, r1, h, o) => F.cyl(m, x, y, z, r0, r1, h, t(o)),
    add: (m, g, o) => F.add(m, g, t(o)),
  };
}

// a street lamp’s lantern on the head of its post at y: the cradle, four panes widening upward
// in their frame, the mantle, the roof and its finial, the ladder bar under it
export function lantern(F, M, x, y, z) {
  F.box(M.iron, x, y - 0.34, z, 0.62, 0.035, 0.035);
  F.cyl(M.iron, x, y - 0.06, z, 0.16, 0.06, 0.06, { seg: 4, ry: Math.PI / 4 });
  const h = 0.46;
  for (const [ex, ez] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const g = new THREE.CylinderGeometry(0.014, 0.014, Math.hypot(h, 0.11), 4);
    g.translate(0, Math.hypot(h, 0.11) / 2, 0);
    F.add(M.iron, g, { at: [x + ex * 0.105, y, z + ez * 0.105], rz: -ex * 0.17, rx: ez * 0.17 });
  }
  F.add(M.lamp, new THREE.CylinderGeometry(0.25, 0.14, h, 4, 1, true).translate(0, h / 2, 0), { at: [x, y, z], ry: Math.PI / 4 });
  F.add(M.mantle, new THREE.SphereGeometry(0.05, 8, 6), { at: [x, y + 0.2, z], scale: [1, 1.6, 1] });
  F.add(M.iron, new THREE.ConeGeometry(0.33, 0.2, 4).translate(0, 0.1, 0), { at: [x, y + h, z], ry: Math.PI / 4 });
  F.cyl(M.iron, x, y + h + 0.2, z, 0.03, 0.05, 0.08, { seg: 6 });
  F.add(M.iron, new THREE.SphereGeometry(0.035, 6, 5), { at: [x, y + h + 0.31, z] });
  snowCap(F, M, x, y + h + 0.1, z, 0.46, 0.46);
  return [x, y + 0.22, z];
}

// the snow on a roof slab (the slab’s own numbers): a thickness of it, a roll along the eave, icicles under the roll
export function snowSlab(F, M, { len, L, a, at, ry = 0, t = 0.2, icicles = false, seed = 1 }) {
  const g = new THREE.BoxGeometry(len - 0.08, t, L - 0.1, Math.max(2, Math.round(len / 1.2)), 1, 3);
  // (not a plank: its top heaped a little, thinning to the ridge)
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setY(i, p.getY(i) * (0.55 + 0.45 * (p.getZ(i) / L + 0.5)) + Math.sin(p.getX(i) * 1.7 + seed) * 0.025);
  g.translate(0, t / 2, L / 2);
  g.rotateX(a);
  F.add(M.drift, g, { at, ry });
  const roll = new THREE.CylinderGeometry(t * 0.62, t * 0.62, len - 0.06, 7, Math.max(2, Math.round(len / 1.2)));
  roll.rotateZ(Math.PI / 2);
  roll.translate(0, t * 0.42, L - 0.04);
  roll.rotateX(a);
  F.add(M.drift, roll, { at, ry });
  if (!icicles) return;
  const r = rndOf(seed);
  const ey = -Math.sin(a) * (L - 0.04) + Math.cos(a) * 0.02;
  const ez = Math.cos(a) * (L - 0.04) + 0.05;
  for (let x = -len / 2 + 0.2; x < len / 2 - 0.15; x += 0.14 + r() * 0.5) {
    const h = 0.12 + r() * r() * 0.5;
    const c = new THREE.ConeGeometry(0.018 + h * 0.035, h, 5);
    c.rotateX(Math.PI);
    c.translate(x, ey - h / 2, ez);
    F.add(M.ice, c, { at, ry });
  }
}

export function snowCap(F, M, x, y, z, w, d, t = 0.07) {
  const g = new THREE.SphereGeometry(0.5, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  F.add(M.drift, g, { at: [x, y - 0.01, z], scale: [w, t * 2.4, d] });
}

export function drift(F, M, x, y, z, r, { sx = 1, sz = 1, h = 0.32, ry = 0 } = {}) {
  const g = new THREE.SphereGeometry(1, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  F.add(M.drift, g, { at: [x, y - 0.03, z], scale: [r * sx, h, r * sz], ry });
}
