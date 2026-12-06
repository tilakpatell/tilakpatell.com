// A dosa as a sheet: a square grid the size of the dosa, cut round by its
// alpha map (an uneven edge, lace holes graded so that they open as the
// batter spreads thin: a higher alphaTest opens more of them), painted on
// both faces (the top pale and pored, the face that was on the tawa golden
// with the ladle's spiral and crisp brown rims round the holes, both from
// ../dosa/colour.js's ramp), and folded by bending the grid: rolled up on a
// spiral, folded once over a filling (a half-moon) or twice (a triangle).
// The toppings ride on it: place(x, z, h) says where a point of the flat
// sheet (h above it) has gone in the fold.
//
// makeDosa(kit, { batter, R, brown, toppings, filling, fold, p, live }) →
//   { group, set({ brown, toppings, fold, p, holes, wet }), place, dispose }
// filling(kit, kind, w, h, seed) → a heap of masala or upma, w wide, h tall
// makeUttapam(kit, { R, brown, toppings }) → { group, set({ brown }), dispose }

import * as THREE from 'three';
import { dosaColor } from '../dosa/colour';
import { BATTERS } from '../dosa/rules';
import { clamp01, fbm, foodMat, lumpy, mixHex, paint, rgba, rng, sprinkle, tint } from './foodkit';

const PX = 512;
const RD = 0.94; // the disc's edge, as a share of the sheet's half-width
const TAU = Math.PI * 2;

export const BATTER_OF = {
  plain_dosa: 'rice',
  masala_dosa: 'rice',
  ghee_karam_dosa: 'rice',
  podi_dosa: 'rice',
  onion_rava_dosa: 'rava',
  pesarattu: 'pesara',
  mla_pesarattu: 'pesara',
  onion_uttapam: 'rice',
};
// the toppings painted onto the top (the rest are pieces)
const PAINTED = ['karam', 'podi'];

const edge = (a, batter) => 1 + 0.018 * Math.sin(3 * a + 1) + 0.012 * Math.sin(7 * a + 2) + (batter === 'rava' ? 0.02 : 0.008) * Math.sin(17 * a);

// the holes: [x, y, rx, ry, rot, v] in a unit disc; v is the alpha a hole is
// painted (the order it opens in: the thin edge first)
const HOLES = {};
function holesOf(batter) {
  if (HOLES[batter]) return HOLES[batter];
  const r = rng(batter === 'rava' ? 7 : batter === 'pesara' ? 5 : 3);
  const out = [];
  const n = batter === 'rava' ? 1100 : batter === 'pesara' ? 60 : 260;
  for (let i = 0; i < n; i++) {
    const d = batter === 'rava' ? Math.sqrt(r()) * 0.97 : 0.25 + Math.pow(r(), 0.28) * 0.73;
    const a = r() * TAU;
    const s = batter === 'rava' ? 0.007 + r() * 0.02 : (0.003 + r() * r() * 0.013) * (0.35 + d * 0.75);
    out.push([Math.cos(a) * d, Math.sin(a) * d, s * (0.7 + r() * 0.6), s * (0.45 + r() * 0.5), r() * Math.PI, 0.1 + (1 - d) * 0.55 + r() * 0.18]);
  }
  return (HOLES[batter] = out);
}

function alphaTex(kit, batter) {
  return kit.get(`tex:dosa:a:${batter}`, () =>
    paint(
      PX,
      PX,
      (g, w) => {
        const c = w / 2;
        const k = c * RD;
        g.fillStyle = '#000';
        g.fillRect(0, 0, w, w);
        g.fillStyle = '#fff';
        g.beginPath();
        for (let i = 0; i <= 240; i++) {
          const a = (i / 240) * TAU;
          const q = k * edge(a, batter);
          g[i ? 'lineTo' : 'moveTo'](c + Math.cos(a) * q, c + Math.sin(a) * q);
        }
        g.fill();
        for (const [x, y, rx, ry, rot, v] of holesOf(batter)) {
          const gv = Math.round(v * 255);
          g.fillStyle = `rgb(${gv},${gv},${gv})`;
          g.beginPath();
          g.ellipse(c + x * k, c + y * k, rx * k, ry * k, rot, 0, TAU);
          g.fill();
        }
      },
      { srgb: false },
    ),
  );
}

// the face that was on the tawa
function bottomTex(kit, batter, q) {
  return kit.get(`tex:dosa:b:${batter}:${q}`, () =>
    paint(PX, PX, (g, w) => {
      const b = q / 20;
      const c = w / 2;
      const k = c * RD;
      const r = rng(21);
      const at = (dB) => dosaColor(batter, Math.min(1.1, b + dB));
      g.fillStyle = at(0);
      g.fillRect(0, 0, w, w);
      const show = clamp01((b - 0.15) * 2.2);
      // mottled: soft dark and light blooms
      for (let i = 0; i < 520; i++) {
        const a = r() * TAU;
        const d = Math.sqrt(r()) * k;
        const s = 4 + r() * 22;
        const dark = r() < 0.6;
        const gr = g.createRadialGradient(c + Math.cos(a) * d, c + Math.sin(a) * d, 0, c + Math.cos(a) * d, c + Math.sin(a) * d, s);
        gr.addColorStop(0, rgba(at(dark ? 0.12 + r() * 0.16 : -0.14), (dark ? 0.32 : 0.26) * (0.4 + show)));
        gr.addColorStop(1, rgba(at(0), 0));
        g.fillStyle = gr;
        g.fillRect(c + Math.cos(a) * d - s, c + Math.sin(a) * d - s, s * 2, s * 2);
      }
      // the ladle's spiral
      g.lineCap = 'round';
      for (let t = 0; t < 30; t += 0.04) {
        const rr = k * (0.05 + (t / 30) * 0.92);
        const wob = 0.5 + 0.5 * Math.sin(t * 3.1 + Math.sin(t * 0.7) * 3);
        g.strokeStyle = rgba(at(0.08 + wob * 0.1), (0.03 + show * 0.12) * wob * (0.5 + r()));
        g.lineWidth = 3 + 9 * r();
        g.beginPath();
        g.arc(c, c, rr, t * TAU, t * TAU + 0.3);
        g.stroke();
      }
      // a crisp rim
      const ring = g.createRadialGradient(c, c, k * 0.7, c, c, k * 1.02);
      ring.addColorStop(0, rgba(at(0.18), 0));
      ring.addColorStop(1, rgba(at(0.26), 0.85));
      g.fillStyle = ring;
      g.fillRect(0, 0, w, w);
      // dark rims round the holes
      for (const [x, y, rx, ry] of holesOf(batter)) {
        if (r() < 0.45) continue;
        const gr = g.createRadialGradient(c + x * k, c + y * k, Math.min(rx, ry) * k, c + x * k, c + y * k, Math.max(rx, ry) * k + 6);
        gr.addColorStop(0, rgba(at(0.2), 0.25 + show * 0.3));
        gr.addColorStop(1, rgba(at(0.2), 0));
        g.fillStyle = gr;
        g.fillRect(c + x * k - rx * k - 6, c + y * k - rx * k - 6, rx * k * 2 + 12, rx * k * 2 + 12);
      }
    }),
  );
}

// the face that was up: pale and pored, gold at the thin edges, and whatever was painted on it
function topTex(kit, batter, q, painted) {
  return kit.get(`tex:dosa:t:${batter}:${q}:${painted.join(',')}`, () =>
    paint(PX, PX, (g, w) => {
      const b = q / 20;
      const c = w / 2;
      const k = c * RD;
      const r = rng(31);
      const raw = BATTERS[batter].color;
      const top = (dB) => mixHex(raw, dosaColor(batter, Math.min(1.1, b * 0.78 + dB)), 0.55 + b * 0.3);
      g.fillStyle = top(0);
      g.fillRect(0, 0, w, w);
      // pores
      for (let i = 0; i < 5000; i++) {
        const a = r() * TAU;
        const d = Math.sqrt(r()) * k;
        g.fillStyle = r() < 0.55 ? rgba(top(0.14), 0.35) : 'rgba(255,250,235,0.22)';
        g.beginPath();
        g.arc(c + Math.cos(a) * d, c + Math.sin(a) * d, 0.6 + r() * 1.6, 0, TAU);
        g.fill();
      }
      // gold where it's thin: the edge and round the holes
      const ring = g.createRadialGradient(c, c, k * 0.8, c, c, k * 1.02);
      ring.addColorStop(0, rgba(top(0.1), 0));
      ring.addColorStop(1, rgba(dosaColor(batter, b * 0.95 + 0.1), 0.75 * clamp01(b * 1.6)));
      g.fillStyle = ring;
      g.fillRect(0, 0, w, w);
      g.lineWidth = 1.2;
      for (const [x, y, rx, ry, rot] of holesOf(batter)) {
        g.strokeStyle = rgba(dosaColor(batter, b + 0.05), 0.35 * clamp01(b * 1.5));
        g.beginPath();
        g.ellipse(c + x * k, c + y * k, rx * k + 1.5, ry * k + 1.5, rot, 0, TAU);
        g.stroke();
      }
      const fleck = (n, cols, s0, s1, rad = 0.85) => {
        for (let i = 0; i < n; i++) {
          const a = r() * TAU;
          const d = Math.sqrt(r()) * k * rad;
          g.fillStyle = cols[Math.floor(r() * cols.length)];
          g.beginPath();
          g.ellipse(c + Math.cos(a) * d, c + Math.sin(a) * d, s0 + r() * s1, s0 + r() * s1 * 0.6, r() * 3, 0, TAU);
          g.fill();
        }
      };
      if (batter === 'rava') {
        fleck(1400, ['rgba(255,248,220,0.5)', 'rgba(220,190,120,0.4)'], 0.8, 1.6); // the semolina
        fleck(160, ['#2a1c12', '#3a2818'], 0.8, 1.4); // cumin and pepper
        fleck(70, ['#3f7d28', '#2f6a1e'], 1.2, 2.2); // coriander
      }
      if (batter === 'pesara') {
        fleck(900, ['rgba(80,120,30,0.35)', 'rgba(60,90,20,0.3)', 'rgba(200,210,120,0.35)'], 0.8, 2.2);
        fleck(90, ['#e8d8a0', '#d8c080'], 1, 2); // ginger
        fleck(60, ['#2a1c12'], 0.8, 1.2); // cumin
      }
      if (painted.includes('karam')) {
        // the red chutney, smeared over the middle with the back of a ladle
        for (let i = 0; i < 90; i++) {
          const a = r() * TAU;
          const d = Math.sqrt(r()) * k * 0.62;
          const s = 10 + r() * 26;
          const x = c + Math.cos(a) * d;
          const y = c + Math.sin(a) * d;
          const gr = g.createRadialGradient(x, y, 0, x, y, s);
          gr.addColorStop(0, 'rgba(176,34,18,0.55)');
          gr.addColorStop(0.7, 'rgba(196,52,24,0.35)');
          gr.addColorStop(1, 'rgba(196,52,24,0)');
          g.fillStyle = gr;
          g.fillRect(x - s, y - s, s * 2, s * 2);
        }
        fleck(500, ['#8a140c', '#c8381e', '#e86a2a'], 0.6, 1.6, 0.62);
      }
      if (painted.includes('podi')) {
        fleck(4200, ['#9a5a2a', '#a8402a', '#7a4220', '#c89a5a', '#6a2a14'], 0.6, 1.8, 0.8);
        fleck(220, ['#f2e2c0'], 0.8, 1.2, 0.8); // the sesame
      }
    }),
  );
}

// ── the sheet ──
function sheetGeo(R, nx = 64, nz = 128) {
  const pos = new Float32Array((nx + 1) * (nz + 1) * 3);
  const uv = new Float32Array((nx + 1) * (nz + 1) * 2);
  const idx = [];
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      const v = j * (nx + 1) + i;
      pos[v * 3] = (i / nx - 0.5) * 2 * R;
      pos[v * 3 + 2] = (j / nz - 0.5) * 2 * R;
      uv[v * 2] = i / nx;
      uv[v * 2 + 1] = 1 - j / nz;
      if (i < nx && j < nz) {
        const a = v;
        const b = v + nx + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.userData.flat = pos.slice();
  return g;
}

// bend a point over a hinge at u = 0 (u < 0 folds), height v above the sheet,
// by angle A, round a centre C above it
function bend(u, v, A, C) {
  if (u >= 0 || A <= 0) return [u, v];
  const d = -u;
  const rho = Math.max(C - v, 1e-4);
  const arc = rho * A;
  if (d <= arc) {
    const a = d / rho;
    return [-rho * Math.sin(a), C - rho * Math.cos(a)];
  }
  const e = d - arc;
  return [-rho * Math.sin(A) - e * Math.cos(A), C - rho * Math.cos(A) + e * Math.sin(A)];
}

// the shapes: the bend's sizes (metres) for a dosa of radius R
const FOLDS = {
  roll: { r0: 0.0105, g: 0.003, taper: 0.32 },
  lacy: { r0: 0.016, g: 0.0055, taper: 0.22 },
  half: { C: 0.004 },
  halfFilled: { C: 0.019 },
  triangle: { C: 0.0035, C2: 0.012 },
};

// where (x, h above, z) of the flat sheet goes: out = [x, y, z]
function deform(fold, p, R, x, h, z, out) {
  out[0] = x;
  out[1] = h;
  out[2] = z;
  if (!fold || p <= 0) return out;
  if (fold === 'roll' || fold === 'lacy') {
    const F = FOLDS[fold];
    const f = 1 + F.taper * (x / R);
    const r0 = F.r0 * f;
    const g = F.g * f;
    const L = p * 2 * R;
    const s = z + R;
    if (s > L) return out;
    const th = (q) => (-r0 + Math.sqrt(r0 * r0 + (g * q) / Math.PI)) / (g / TAU);
    const rad = (t) => r0 + (g * t) / TAU;
    const tL = th(L);
    const ts = th(s);
    const al = tL - ts;
    const rho = Math.max(1e-4, rad(ts) - h);
    const yA = rad(tL);
    out[1] = yA - rho * Math.cos(al);
    out[2] = -R + L - rho * Math.sin(al);
    return out;
  }
  const C = fold === 'triangle' ? FOLDS.triangle.C : fold === 'halfFilled' ? FOLDS.halfFilled.C : FOLDS.half.C;
  const p1 = fold === 'triangle' ? clamp01(p * 2) : p;
  const [z1, y1] = bend(z, h, p1 * Math.PI, C);
  out[1] = y1;
  out[2] = z1;
  if (fold === 'triangle' && p > 0.5) {
    const [x2, y2] = bend(x, y1, clamp01(p * 2 - 1) * Math.PI, 2 * C + FOLDS.triangle.C2 * 0.5);
    out[0] = x2;
    out[1] = y2;
  }
  return out;
}

const tmp = [0, 0, 0];
function refold(geo, fold, p, R) {
  const flat = geo.userData.flat;
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    deform(fold, p, R, flat[i * 3], 0, flat[i * 3 + 2], tmp);
    pos.setXYZ(i, tmp[0], tmp[1], tmp[2]);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
}

// ── the fillings ──
export function filling(kit, kind = 'masala', w = 0.1, h = 0.03, seed = 3) {
  const g = new THREE.Group();
  const geo = kit.get(`geo:fill:${kind}:${w}:${h}:${seed}`, () => {
    const s = lumpy(new THREE.SphereGeometry(0.5, 64, 24, 0, TAU, 0, Math.PI / 2), 0.16, 6, seed);
    lumpy(s, 0.03, 30, seed + 1, 2);
    s.scale(w, h * 1.5, w * 0.55);
    const r = rng(seed);
    const base = new THREE.Color(kind === 'masala' ? 0xe0a828 : 0xe2c27c);
    const c = new THREE.Color();
    return tint(s, (x, y, z) => c.copy(base).offsetHSL(0, 0, fbm(x * 90, y * 90, z * 90, seed) * 0.2 + (r() - 0.5) * 0.05));
  });
  const m = new THREE.Mesh(geo, foodMat(kit, `fill:${kind}`, { vc: true, rough: kind === 'masala' ? 0.5 : 0.75, gloss: kind === 'masala' ? 0.3 : 0 }));
  m.castShadow = true;
  g.add(m);
  const hh = (x, z) => Math.max(0, h * Math.sqrt(Math.max(0, 1 - (x / (w * 0.5)) ** 2 - (z / (w * 0.275)) ** 2)));
  const at = (r) => {
    const a = r() * TAU;
    const d = Math.sqrt(r()) * 0.85;
    return [Math.cos(a) * d * w * 0.5, Math.sin(a) * d * w * 0.275];
  };
  const bits =
    kind === 'masala'
      ? [
          ['potato', 40],
          ['onion', 24],
          ['mustard', 40],
          ['curry', 4],
          ['chilliGreen', 8],
          ['chana', 14],
          ['coriander', 6],
        ]
      : [
          ['mustard', 40],
          ['curry', 3],
          ['carrot', 16],
          ['peas', 12],
          ['cashew', 5],
          ['chilliGreen', 8],
          ['chana', 12],
          ['coriander', 6],
        ];
  g.add(sprinkle(kit, bits, { h: hh, at, seed: seed + 9, scale: kind === 'masala' ? 0.85 : 0.8, tilt: 1.2 }));
  return g;
}

// ── a dosa ──
const quant = (b) => Math.round(clamp01(b / 1.1) * 22);

export function makeDosa(kit, o = {}) {
  const batter = o.batter ?? 'rice';
  const R = o.R ?? 0.21;
  const live = !!o.live;
  const own = []; // (a live dosa's own geometry and materials)
  const geo = live ? sheetGeo(R) : kit.get(`geo:sheet:${R}:${o.fold ?? 'flat'}`, () => sheetGeo(R));
  if (live) own.push(geo);
  const ghee = (o.toppings ?? []).includes('ghee');
  const mk = (side) => {
    const opts = { color: 0xffffff, roughness: 0.62, metalness: 0, side, alphaMap: alphaTex(kit, batter), alphaTest: 0.9, bumpScale: 1.4 };
    const m = ghee ? new THREE.MeshPhysicalMaterial({ ...opts, clearcoat: 0.85, clearcoatRoughness: 0.22, roughness: 0.48 }) : new THREE.MeshStandardMaterial(opts);
    return m;
  };
  const key = (side) => `mat:dosa:${side}:${batter}:${quant(o.brown ?? 0.62)}:${ghee}:${(o.toppings ?? []).filter((t) => PAINTED.includes(t)).join(',')}`;
  const front = live ? mk(THREE.FrontSide) : kit.get(key('f'), () => mk(THREE.FrontSide));
  const back = live ? mk(THREE.BackSide) : kit.get(key('b'), () => mk(THREE.BackSide));
  if (live) own.push(front, back);
  const group = new THREE.Group();
  const top = new THREE.Mesh(geo, front);
  const under = new THREE.Mesh(geo, back);
  top.castShadow = under.castShadow = true;
  top.receiveShadow = under.receiveShadow = true;
  group.add(top, under);
  const bits = new THREE.Group(); // the toppings, each instance placed by the fold
  group.add(bits);
  let fill = null;
  const state = { brown: -1, toppings: [], fold: null, p: 0, painted: '' };

  const place = (x, z, h) => deform(state.fold, state.p, R, x, h, z, [0, 0, 0]);

  const lay = () => {
    for (const m of bits.children) {
      const base = m.userData.base;
      const dm = new THREE.Object3D();
      base.forEach((it, i) => {
        const [x, y, z] = place(it.p[0], it.p[2], it.p[1]);
        dm.position.set(x, y, z);
        dm.rotation.set(...it.r);
        dm.scale.set(...it.s);
        dm.updateMatrix();
        m.setMatrixAt(i, dm.matrix);
      });
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
    }
    if (fill) {
      if (state.fold === 'roll' || state.fold === 'lacy') {
        // (rolled in: a thin log down the core, seen at the ends)
        const [, y, z] = place(0, -R + 0.004, 0.002);
        fill.position.set(0, y - 0.004, z);
        fill.scale.set(1.5, 0.3, 0.3);
      } else {
        fill.position.set(0, 0.0005, R * 0.42);
        fill.scale.setScalar(1);
      }
    }
  };

  const set = (v = {}) => {
    const brown = v.brown ?? state.brown;
    const toppings = v.toppings ?? state.toppings;
    const painted = toppings.filter((t) => PAINTED.includes(t)).join(',');
    if (quant(brown) !== quant(state.brown) || painted !== state.painted) {
      const q = quant(brown);
      if (live || !front.map) {
        front.map = front.bumpMap = topTex(kit, batter, q, painted ? painted.split(',') : []);
        back.map = back.bumpMap = bottomTex(kit, batter, q);
        front.needsUpdate = back.needsUpdate = true;
      }
      state.painted = painted;
    }
    state.brown = brown;
    if (v.holes != null) front.alphaTest = back.alphaTest = 0.04 + clamp01(v.holes) * 0.86;
    if (v.wet != null) {
      // (raw batter: glossy, a shade darker until it sets)
      front.roughness = 0.62 - clamp01(v.wet) * 0.42;
      front.color.setScalar(1 - clamp01(v.wet) * 0.12);
    }
    if (toppings.join() !== state.toppings.join()) {
      state.toppings = toppings.slice();
      for (const m of bits.children) kit.release(m);
      bits.clear();
      const pieces = [];
      for (const t of toppings) {
        if (t === 'onion') pieces.push(['onion', batter === 'rava' ? 70 : 90], ['coriander', 14]);
        if (t === 'chilli') pieces.push(['chilliGreen', 26]);
        if (t === 'tomato') pieces.push(['tomato', 30]);
        if (t === 'coriander') pieces.push(['coriander', 36]);
        if (t === 'karam') pieces.push(['karamFlake', 40]);
        if (t === 'podi') pieces.push(['podiFlake', 140]);
      }
      if (pieces.length) bits.add(...sprinkle(kit, pieces, { rad: R * 0.78, seed: 41, tilt: 0.2 }).children);
      const wantFill = v.filling ?? o.filling ?? (toppings.includes('masala') ? 'masala' : toppings.includes('upma') ? 'upma' : null);
      if (fill) {
        group.remove(fill);
        fill.traverse((m) => m.isInstancedMesh && kit.release(m));
      }
      fill = wantFill ? filling(kit, wantFill, R * 0.95, 0.03, wantFill === 'masala' ? 3 : 4) : null;
      if (fill) group.add(fill);
    }
    const fold = v.fold !== undefined ? v.fold : state.fold;
    const p = v.p ?? state.p;
    const refolding = fold !== state.fold || p !== state.p;
    state.fold = fold;
    state.p = p;
    if (refolding || !geo.userData.done) {
      if (live || !geo.userData.done) refold(geo, fold, p, R);
      geo.userData.done = true;
      lay();
    }
  };

  set({ brown: o.brown ?? 0.62, toppings: o.toppings ?? [], fold: o.fold ?? null, p: o.p ?? (o.fold ? 1 : 0), holes: o.holes ?? 1, filling: o.filling });
  return {
    group,
    set,
    place,
    R,
    dispose() {
      for (const x of own) x.dispose();
      for (const m of bits.children) kit.release(m);
    },
  };
}

// ── an uttapam: thick, round, its toppings pressed into the top ──
function uttapamTex(kit, q, face) {
  return kit.get(`tex:utt:${face}:${q}`, () =>
    paint(256, 256, (g, w) => {
      const b = q / 20;
      const c = w / 2;
      const r = rng(face === 'top' ? 51 : 52);
      const at = (dB) => (face === 'top' ? mixHex('#f0dcaa', dosaColor('rice', b * 0.85 + dB), 0.62) : mixHex('#e8c88a', dosaColor('rice', Math.min(1.1, b + dB)), 0.7));
      g.fillStyle = at(0);
      g.fillRect(0, 0, w, w);
      for (let i = 0; i < (face === 'top' ? 2600 : 900); i++) {
        const a = r() * TAU;
        const d = Math.sqrt(r()) * c;
        const s = face === 'top' ? 0.6 + r() * 2.2 : 2 + r() * 10;
        g.fillStyle = rgba(at(r() < 0.6 ? 0.12 + r() * 0.15 : -0.1), face === 'top' ? 0.4 : 0.22);
        g.beginPath();
        g.arc(c + Math.cos(a) * d, c + Math.sin(a) * d, s, 0, TAU);
        g.fill();
      }
      const ring = g.createRadialGradient(c, c, c * 0.6, c, c, c);
      ring.addColorStop(0, rgba(at(0.1), 0));
      ring.addColorStop(1, rgba(at(0.22), 0.7));
      g.fillStyle = ring;
      g.fillRect(0, 0, w, w);
    }),
  );
}

export function makeUttapam(kit, o = {}) {
  const R = o.R ?? 0.1;
  const T = 0.012;
  const group = new THREE.Group();
  const top = kit.get(`geo:utt:top:${R}`, () => {
    const g = new THREE.CircleGeometry(R * 0.93, 64, 0, TAU);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, T + fbm(p.getX(i) * 50, 0, p.getZ(i) * 50, 5) * 0.0018);
    g.computeVertexNormals();
    return g;
  });
  const side = kit.get(`geo:utt:side:${R}`, () => {
    const pts = [
      [0, 0],
      [R * 0.9, 0],
      [R * 0.97, 0.002],
      [R, T * 0.45],
      [R * 0.985, T * 0.85],
      [R * 0.93, T],
    ].map(([a, b]) => new THREE.Vector2(a, b));
    return lumpy(new THREE.LatheGeometry(pts, 64), 0.0012, 60, 7);
  });
  const mats = {
    top: new THREE.MeshStandardMaterial({ roughness: 0.7, bumpScale: 2 }),
    side: new THREE.MeshStandardMaterial({ roughness: 0.6 }),
  };
  const mt = new THREE.Mesh(top, mats.top);
  const ms = new THREE.Mesh(side, mats.side);
  mt.castShadow = ms.castShadow = mt.receiveShadow = true;
  group.add(mt, ms);
  const tops = o.toppings ?? ['onion', 'tomato', 'chilli'];
  const pieces = [];
  if (tops.includes('onion')) pieces.push(['onion', 170], ['coriander', 40]);
  if (tops.includes('tomato')) pieces.push(['tomato', 34]);
  if (tops.includes('chilli')) pieces.push(['chilliGreen', 30]);
  if (pieces.length) group.add(sprinkle(kit, pieces, { rad: R * 0.86, h: () => T - 0.0016, seed: 61, scale: 1, tilt: 0.5 }));
  let q = -1;
  const set = (v = {}) => {
    const nq = quant(v.brown ?? 0.62);
    if (nq === q) return;
    q = nq;
    mats.top.map = mats.top.bumpMap = uttapamTex(kit, q, 'top');
    mats.side.color.set(mixHex('#e8c88a', dosaColor('rice', q / 20 + 0.08), 0.75));
    mats.top.needsUpdate = mats.side.needsUpdate = true;
  };
  set(o);
  return {
    group,
    set,
    dispose() {
      mats.top.dispose();
      mats.side.dispose();
    },
  };
}
