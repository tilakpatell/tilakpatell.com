// The food at the party, down the lawn's west side, as the stalls stand at a
// wedding in Hyderabad: the dosa station in the middle, the filter coffee to
// its north and the tender coconuts' cart to its south. Each is under its
// own stripes (an awning with a scalloped edge and a string of bulbs, or the
// cart's big umbrella), its counter painted with its name (in Telugu where it
// can be written, ./signs.js) and laid with its things: the tawa and the
// rolled dosas, the idli steamer and the gas cylinder; the brass urn and the
// tumblers in their davaras; a heap of green coconuts, some cut, with straws.
// A chalk menu on an easel, and round tables of red plastic chairs on the
// grass in front. Every still piece is ./herokit.js's, baked; one warm lamp
// over the lot, and the bulbs glow.
//
// FOOD: where each stands ({ x, z }, facing +x, out onto the lawn), and the
//   tables' and the easel's places; ./partywalk.js keeps its solids by them
// foodStalls(kit, scene) → { tawa, urn: Vector3s (the steam's), people: [{ x, z,
//   face, kind, … }] for the party's folk }

import * as THREE from 'three';
import { neonSign, paint } from './herokit';
import { say } from './signs';
import { weaveNormal } from './surfaces';
import { budget } from '../../lib/device';

export const FOOD = {
  dosa: { x: -31, z: 24, w: 6, d: 1.6 },
  coffee: { x: -31, z: 31.5, w: 3.6, d: 1.4 },
  coconut: { x: -31, z: 16.5 },
  tables: [
    [-25.4, 20],
    [-25.4, 28.4],
    [-25.6, 33.8],
  ],
  easel: [-28.2, 20.4],
};
const RY = Math.PI / 2; // (each stall's front looks out east, onto the lawn)

// a stall's own frame: dx along its counter, y up, dz out of its front
const frame = (x, z, ry = RY) => {
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  return (dx, y, dz) => [x + dx * c + dz * s, y, z - dx * s + dz * c];
};

// stripes across, n of them, a and b in turn; with `scallops` the bottom is
// cut into a half-round under each stripe (the rest see-through)
function stripes(a, b, n, scallops = false) {
  return paint(512, scallops ? 64 : 8, (g, w, h) => {
    const sw = w / n;
    for (let i = 0; i < n; i++) {
      g.fillStyle = i % 2 ? b : a;
      if (!scallops) {
        g.fillRect(i * sw, 0, sw + 1, h);
        continue;
      }
      g.fillRect(i * sw, 0, sw + 1, h * 0.5);
      g.beginPath();
      g.ellipse(i * sw + sw / 2, h * 0.5, sw / 2, h * 0.45, 0, 0, Math.PI);
      g.fill();
    }
  });
}

// a counter's painted front: its name big, in Telugu under it where it can be
// written, a price in a gold ring (`h` the canvas's height: 256 for a counter,
// less for a board that's longer for its height; the letters go with it)
function front({ name, te, price, bg, ink, edge }, tall = 256) {
  const k = tall / 256;
  return paint(1024, tall, (g, w, h) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = edge;
    g.lineWidth = 10 * k;
    g.strokeRect(14 * k, 14 * k, w - 28 * k, h - 28 * k);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const big = te ? say({ te, en: name }) : { text: name, family: 'Cinzel, Georgia, serif' };
    g.fillStyle = ink;
    g.shadowColor = 'rgba(0, 0, 0, 0.45)';
    g.shadowOffsetY = 4;
    g.font = `700 ${Math.round(64 * k)}px Cinzel, Georgia, serif`;
    g.fillText(name, w * 0.42, h * (big.text === name ? 0.5 : 0.3), w * 0.7);
    if (big.text !== name) {
      g.font = `700 ${Math.round(58 * k)}px ${big.family}`;
      g.fillText(big.text, w * 0.42, h * 0.72, w * 0.7);
    }
    g.shadowColor = 'transparent';
    g.beginPath();
    g.arc(w * 0.87, h / 2, 74 * k, 0, Math.PI * 2);
    g.fillStyle = edge;
    g.fill();
    g.fillStyle = bg;
    g.font = `700 ${Math.round(50 * k)}px Georgia, serif`;
    g.fillText(price, w * 0.87, h / 2 + 2);
  });
}

// the menu in chalk, as the caterer writes it up for the night
function chalk() {
  return paint(512, 704, (g, w, h) => {
    g.fillStyle = '#1d2420';
    g.fillRect(0, 0, w, h);
    // (the old chalk not quite wiped off)
    for (let i = 0; i < 26; i++) {
      g.fillStyle = `rgba(230, 235, 225, ${0.02 + (i % 5) * 0.01})`;
      g.fillRect((i * 97) % w, (i * 151) % h, 60 + (i % 4) * 40, 10 + (i % 3) * 8);
    }
    g.fillStyle = '#f4efe2';
    g.textAlign = 'center';
    g.font = '700 46px Cinzel, Georgia, serif';
    g.fillText('TODAY’S MENU', w / 2, 74);
    g.fillRect(w * 0.2, 96, w * 0.6, 3);
    const items = [
      ['Masala Dosa', '₹60'],
      ['Ghee Roast', '₹80'],
      ['Idli · Vada', '₹50'],
      ['Mysore Bonda', '₹40'],
      ['Filter Coffee', '₹20'],
      ['Elaneer', '₹40'],
    ];
    g.font = 'italic 600 34px Georgia, serif';
    items.forEach(([what, cost], i) => {
      const y = 160 + i * 64;
      g.textAlign = 'left';
      g.fillStyle = i % 2 ? '#ffe39a' : '#f4efe2';
      g.fillText(what, 44, y);
      g.textAlign = 'right';
      g.fillText(cost, w - 44, y);
    });
    g.textAlign = 'center';
    g.fillStyle = '#ff9ab8';
    g.font = 'italic 600 30px Georgia, serif';
    g.fillText('All on the house tonight ♥', w / 2, h - 48);
  });
}

export function foodStalls(kit, scene) {
  const keep = kit.keep;
  const steel = kit.mat('steel', { color: 0xc8ccd2, metalness: 1, roughness: 0.3 });
  const brass = kit.mat('brass', { color: 0xd9a441, metalness: 1, roughness: 0.25 });
  const wood = kit.mat('stallWood', { color: 0x6a4424, roughness: 0.8 });
  const dark = kit.mat('stallDark', { color: 0x1a1210, roughness: 0.7 });
  const green = kit.mat('coconutGreen', { color: 0x5a8a2a, roughness: 0.6 });
  const flesh = kit.mat('coconutFlesh', { color: 0xf2ecd8, roughness: 0.8 });
  const dosaMat = kit.mat('dosa', { color: 0xd99a3a, roughness: 0.7 });
  const painted = (tex) => keep(new THREE.MeshStandardMaterial({ map: keep(tex), roughness: 0.75, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.22 }));
  // (the awnings' cloth, woven: a canvas's relief above low, so the stripes read as cloth close to and not paint)
  const weave = budget().tier === 'low' ? null : keep(weaveNormal());
  weave?.repeat.set(28, 28);
  const cut = (tex) => keep(new THREE.MeshStandardMaterial({ map: keep(tex), roughness: 0.8, alphaTest: 0.5, side: THREE.DoubleSide, ...(weave ? { normalMap: weave } : {}) }));
  const plane = keep(new THREE.PlaneGeometry(1, 1));
  const bulbs = [];

  // a stall: its counter (front painted), its shelf behind, its posts, a striped
  // awning that tips toward you, the scalloped edge and the bulbs along it
  const booth = (at, { w, d, body, top, paint: face, awning }) => {
    const foot = at(0, 0, 0.25);
    kit.shade(foot[0], foot[2], w + 0.7, d + 1.3, RY); // (its shadow on the lawn, under the counter and the awning)
    kit.add('box', body, { p: at(0, 0.48, 0), r: [0, RY, 0], s: [w, 0.96, d] });
    kit.add('box', dark, { p: at(0, 0.06, 0.02), r: [0, RY, 0], s: [w + 0.04, 0.12, d + 0.04] });
    kit.add('box', top, { p: at(0, 0.99, 0), r: [0, RY, 0], s: [w + 0.12, 0.06, d + 0.12] });
    // (the canvas as long for its height as the front, so the letters aren't stretched)
    kit.addGeo(plane, painted(front(face, Math.round((1024 * 0.76) / (w - 0.14)))), { p: at(0, 0.52, d / 2 + 0.006), r: [0, RY, 0], s: [w - 0.14, 0.76, 1] });
    kit.add('box', body, { p: at(0, 1.7, -d / 2 - 0.05), r: [0, RY, 0], s: [w, 1.4, 0.08] });
    kit.add('box', wood, { p: at(0, 1.62, -d / 2 + 0.12), r: [0, RY, 0], s: [w - 0.2, 0.04, 0.28] });
    const jars = ['#e0332f', '#f2a81d', '#7ac23a', '#e86ac0', '#f2ede2', '#5a2e14'];
    for (let i = 0; i < Math.floor(w / 0.6); i++) {
      const dx = -w / 2 + 0.4 + i * 0.6;
      kit.add('cyl', kit.mat(`jar${jars[i % jars.length]}`, { color: jars[i % jars.length], roughness: 0.35 }), { p: at(dx, 1.76, -d / 2 + 0.12), s: [0.2, 0.24, 0.2] });
      kit.add('cyl', steel, { p: at(dx, 1.9, -d / 2 + 0.12), s: [0.21, 0.04, 0.21] });
    }
    const out = d / 2 + 0.75; // (how far the awning reaches past the counter)
    const n = Math.round((w + 0.5) / 0.42);
    const tip = 0.12; // (it tips toward you)
    const deep = out + d / 2 + 0.1;
    const mid = (out - d / 2 - 0.1) / 2;
    const under = (dz) => 2.8 - Math.tan(tip) * (dz - mid); // (the awning's underside over dz)
    for (const sx of [-1, 1])
      for (const dz of [-d / 2 - 0.05, out - 0.08]) kit.add('cyl', steel, { p: at(sx * (w / 2 + 0.15), under(dz) / 2, dz), s: [0.07, under(dz), 0.07] });
    kit.add('box', cut(stripes(awning[0], awning[1], n)), { p: at(0, 2.82, mid), r: [tip, RY, 0], s: [w + 0.5, 0.05, deep], order: 'YXZ' });
    const edgeY = 2.82 - Math.sin(tip) * (deep / 2);
    kit.addGeo(plane, cut(stripes(awning[0], awning[1], n, true)), { p: at(0, edgeY - 0.17, out + 0.02), r: [0, RY, 0], s: [w + 0.5, 0.34, 1] });
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      bulbs.push(new THREE.Vector3(...at(-w / 2 - 0.2 + u * (w + 0.4), edgeY - 0.42 - Math.sin(u * Math.PI) * 0.12, out + 0.05)));
    }
  };

  // the dosa station
  const ds = FOOD.dosa;
  const D = frame(ds.x, ds.z);
  booth(D, {
    w: ds.w,
    d: ds.d,
    body: kit.mat('counter', { color: 0x7a0a14, roughness: 0.6 }),
    top: steel,
    paint: { name: 'DOSA · IDLI · VADA', te: 'దోశ · ఇడ్లీ · వడ', price: '₹60', bg: '#7a0a14', ink: '#ffd24a', edge: '#f2c562' },
    awning: ['#ffc21a', '#e0332f'],
  });
  kit.add('cyl', kit.mat('tawa', { color: 0x151515, metalness: 0.6, roughness: 0.5 }), { p: D(-1.2, 1.05, 0), s: [1.5, 0.05, 1.5] });
  for (const [dx, dz] of [
    [-1.45, -0.15],
    [-0.95, 0.2],
  ])
    kit.add('cyl', dosaMat, { p: D(dx, 1.085, dz), s: [0.52, 0.012, 0.52] });
  kit.add('cyl', steel, { p: D(1.3, 1.03, 0.1), s: [1.6, 0.02, 0.7] });
  for (let i = 0; i < 4; i++) kit.add('cone', dosaMat, { p: D(0.75 + i * 0.38, 1.13, 0.1), r: [0, RY, Math.PI / 2], s: [0.22, 0.62, 0.22] });
  for (const [dx, hex] of [
    [-2.55, 0xf2ede2],
    [-2.2, 0xd94a1e],
    [-1.85, 0x3a8a3a],
  ]) {
    kit.add('cyl', steel, { p: D(dx, 1.08, 0.5), s: [0.3, 0.12, 0.3] });
    kit.add('cyl', kit.mat(`chutney${hex}`, { color: hex, roughness: 0.6 }), { p: D(dx, 1.14, 0.5), s: [0.26, 0.02, 0.26] });
  }
  kit.add('cyl', steel, { p: D(-2.5, 1.25, -0.4), s: [0.42, 0.46, 0.42] }); // the batter
  kit.add('cyl', kit.mat('batter', { color: 0xf0e6cc, roughness: 0.4 }), { p: D(-2.5, 1.47, -0.4), s: [0.38, 0.02, 0.38] });
  kit.add('cyl', steel, { p: D(-2.38, 1.62, -0.38), r: [0, 0, 0.35], s: [0.03, 0.5, 0.03] });
  for (let i = 0; i < 3; i++) kit.add('cyl', steel, { p: D(2.45, 1.1 + i * 0.16, -0.35), s: [0.52, 0.15, 0.52] }); // the idli steamer
  kit.add('half', steel, { p: D(2.45, 1.5, -0.35), s: [0.52, 0.26, 0.52] });
  for (let i = 0; i < 8; i++) kit.add('cyl', steel, { p: D(0.4, 1.03 + i * 0.022, -0.45), s: [0.36, 0.016, 0.36] }); // the plates
  for (let i = 0; i < 5; i++) kit.add('box', kit.mat('leaf', { color: 0x2f7a2a, roughness: 0.6 }), { p: D(2.5, 1.03 + i * 0.012, 0.42), r: [0, RY + i * 0.15, 0], s: [0.7, 0.008, 0.36] });
  const gas = kit.mat('gasRed', { color: 0xc8202a, roughness: 0.45, metalness: 0.2 });
  kit.add('cyl', gas, { p: D(-2.75, 0.55, -1.25), s: [0.38, 0.9, 0.38] });
  kit.add('half', gas, { p: D(-2.75, 1.0, -1.25), s: [0.38, 0.2, 0.38] });
  kit.add('cyl', dark, { p: D(-2.75, 1.12, -1.25), s: [0.1, 0.1, 0.1] });
  put(neonSign(kit, [{ text: 'LIVE DOSA', color: '#ffb020' }], { w: 4.4, h: 1.1, frame: '#ff3a3a' }), scene, D(0, 3.75, -0.5));
  for (const dx of [-1.6, 1.6]) kit.add('cyl', steel, { p: D(dx, 3.12, -0.5), s: [0.05, 0.36, 0.05] });

  // the filter coffee
  const cf = FOOD.coffee;
  const C = frame(cf.x, cf.z);
  booth(C, {
    w: cf.w,
    d: cf.d,
    body: kit.mat('coffeeBody', { color: 0x4a240f, roughness: 0.65 }),
    top: wood,
    paint: { name: 'FILTER COFFEE', te: 'ఫిల్టర్ కాఫీ', price: '₹20', bg: '#3e1e0c', ink: '#f6e3c0', edge: '#d9a441' },
    awning: ['#f6e3c0', '#6a3414'],
  });
  kit.add('cyl', brass, { p: C(-1.0, 1.45, -0.2), s: [0.56, 0.84, 0.56] }); // the urn
  kit.add('half', brass, { p: C(-1.0, 1.87, -0.2), s: [0.56, 0.3, 0.56] });
  kit.add('sphere', brass, { p: C(-1.0, 2.04, -0.2), s: 0.1 });
  kit.add('box', brass, { p: C(-1.0, 1.2, 0.12), s: [0.05, 0.05, 0.16] });
  kit.add('cyl', steel, { p: C(-0.3, 1.32, -0.3), s: [0.4, 0.6, 0.4] }); // the milk
  kit.add('half', steel, { p: C(-0.3, 1.62, -0.3), s: [0.4, 0.16, 0.4] });
  for (let i = 0; i < 8; i++) {
    const dx = 0.35 + (i % 4) * 0.32;
    const dz = Math.floor(i / 4) * 0.34 - 0.05;
    const cup = i % 3 ? steel : brass;
    kit.add('cyl', cup, { p: C(dx, 1.05, dz), s: [0.22, 0.06, 0.22] }); // the davara
    kit.add('cyl', cup, { p: C(dx, 1.15, dz), s: [0.12, 0.18, 0.12] }); // the tumbler in it
  }
  kit.add('sphere', steel, { p: C(1.45, 1.14, -0.35), s: [0.3, 0.22, 0.3] }); // the kettle
  kit.add('cyl', steel, { p: C(1.62, 1.18, -0.35), r: [0, 0, -0.9], s: [0.04, 0.22, 0.04] });
  put(neonSign(kit, [{ text: 'FILTER COFFEE', color: '#7affd0' }], { w: 3.2, h: 0.8, frame: '#22c3ff' }), scene, C(0, 3.55, -0.5));
  for (const dx of [-1.2, 1.2]) kit.add('cyl', steel, { p: C(dx, 3.08, -0.5), s: [0.05, 0.3, 0.05] });

  // the tender coconuts' cart, under its umbrella
  const cc = FOOD.coconut;
  const K = frame(cc.x, cc.z);
  kit.add('box', wood, { p: K(0, 0.92, 0), r: [0, RY, 0], s: [3, 0.1, 1.5] });
  for (const dz of [-0.76, 0.76]) kit.add('box', kit.mat('cartGreen', { color: 0x1f6f5c, roughness: 0.6 }), { p: K(0, 1.12, dz), r: [0, RY, 0], s: [3, 0.34, 0.04] });
  kit.addGeo(plane, painted(front({ name: 'ELANEER', te: 'కొబ్బరి నీళ్ళు', price: '₹40', bg: '#1f6f5c', ink: '#f6f0d8', edge: '#ffd24a' }, 104)), { p: K(0, 1.12, 0.785), r: [0, RY, 0], s: [2.8, 0.3, 1] });
  for (const dz of [-0.86, 0.86]) {
    kit.add('ring', dark, { p: K(0, 0.48, dz), r: [0, RY, 0], s: [0.96, 0.96, 1.4] });
    kit.add('cyl', steel, { p: K(0, 0.48, dz), r: [Math.PI / 2, RY, 0], s: [0.12, 0.1, 0.12], order: 'YXZ' });
    for (let k = 0; k < 4; k++) kit.add('box', steel, { p: K(0, 0.48, dz), r: [0, RY, (k * Math.PI) / 4], s: [0.9, 0.025, 0.025], order: 'YXZ' });
  }
  kit.add('cyl', steel, { p: K(0, 0.48, 0), r: [Math.PI / 2, RY, 0], s: [0.05, 1.72, 0.05], order: 'YXZ' });
  for (const dz of [-0.5, 0.5]) kit.add('cyl', wood, { p: K(1.95, 0.92, dz), r: [0, RY, Math.PI / 2], s: [0.06, 0.9, 0.06], order: 'YXZ' });
  for (const dz of [-0.6, 0.6]) kit.add('box', wood, { p: K(-1.3, 0.44, dz), r: [0, RY, 0], s: [0.08, 0.88, 0.08] });
  // the heap, in three layers, and three cut open with their straws
  const nut = (dx, y, dz) => kit.add('sphere', green, { p: K(dx, y, dz), r: [0, dx * 3, 0.3], s: [0.4, 0.46, 0.4] });
  for (let layer = 0; layer < 3; layer++)
    for (let i = 0; i < 5 - layer; i++) for (let j = 0; j < 3 - layer; j++) nut(-1.0 + i * 0.4 + layer * 0.2, 1.19 + layer * 0.34, -0.42 + j * 0.4 + layer * 0.2);
  for (let i = 0; i < 3; i++) {
    const dx = 0.85 + i * 0.4;
    nut(dx, 1.19, 0.35);
    kit.add('half', flesh, { p: K(dx, 1.38, 0.35), s: [0.24, 0.08, 0.24] });
    kit.add('cyl', kit.mat(`straw${i}`, { color: ['#ff4f9a', '#ffd23a', '#3ad0ff'][i], roughness: 0.4 }), { p: K(dx + 0.04, 1.55, 0.35), r: [0, 0, -0.25], s: [0.025, 0.42, 0.025] });
  }
  kit.add('box', steel, { p: K(1.1, 1.0, -0.4), r: [0, RY + 0.4, 0], s: [0.5, 0.02, 0.1] }); // the knife
  kit.add('box', wood, { p: K(1.42, 1.0, -0.27), r: [0, RY + 0.4, 0], s: [0.18, 0.04, 0.06] });
  for (let i = 0; i < 6; i++) kit.add('sphere', green, { p: K(-1.9 + (i % 3) * 0.42, 0.22 + Math.floor(i / 3) * 0.32, 0.9 + (i % 2) * 0.1), s: [0.42, 0.46, 0.42] });
  kit.add('cyl', steel, { p: K(0.2, 2.0, 0), s: [0.05, 2.2, 0.05] });
  kit.add('cone', cut(stripes('#2fb06a', '#ffd23a', 16)), { p: K(0.2, 3.05, 0), s: [3.6, 0.6, 3.6] });
  put(neonSign(kit, [{ text: 'ELANEER · COCONUT', color: '#7affd0' }], { w: 3.2, h: 0.8, frame: '#22c3ff' }), scene, K(0, 1.95, -1.0));
  for (const dx of [-1.5, 1.5]) kit.add('cyl', steel, { p: K(dx, 1.17, -1.02), s: [0.05, 2.34, 0.05] });

  // the menu, on its easel by the dosa
  const [ex, ez] = FOOD.easel;
  const E = frame(ex, ez);
  kit.addGeo(plane, painted(chalk()), { p: E(0, 1.25, 0.03), r: [-0.12, RY, 0], s: [0.9, 1.24, 1], order: 'YXZ' });
  kit.add('box', wood, { p: E(0, 1.25, 0), r: [-0.12, RY, 0], s: [1.0, 1.34, 0.04], order: 'YXZ' });
  for (const sx of [-1, 1]) kit.add('box', wood, { p: E(sx * 0.42, 0.9, 0.06), r: [-0.12, RY, 0], s: [0.05, 1.8, 0.05], order: 'YXZ' });
  kit.add('box', wood, { p: E(0, 0.85, -0.38), r: [0.36, RY, 0], s: [0.05, 1.7, 0.05], order: 'YXZ' });

  // the tables, white, and four red plastic chairs at each
  const white = kit.mat('plasticWhite', { color: 0xf2f0ea, roughness: 0.45 });
  const red = kit.mat('plasticRed', { color: 0xc8202a, roughness: 0.45 });
  for (const [tx, tz] of FOOD.tables) {
    kit.add('cyl', white, { p: [tx, 0.74, tz], s: [1.1, 0.04, 1.1] });
    kit.add('cyl', white, { p: [tx, 0.37, tz], s: [0.08, 0.74, 0.08] });
    kit.add('cyl', white, { p: [tx, 0.02, tz], s: [0.5, 0.04, 0.5] });
    kit.add('cyl', steel, { p: [tx - 0.2, 0.775, tz + 0.1], s: [0.34, 0.016, 0.34] });
    kit.add('cone', dosaMat, { p: [tx - 0.2, 0.81, tz + 0.1], r: [0, 0.5, Math.PI / 2], s: [0.12, 0.42, 0.12] });
    kit.add('cyl', steel, { p: [tx + 0.24, 0.84, tz - 0.12], s: [0.12, 0.16, 0.12] });
    for (let k = 0; k < 4; k++) {
      const a = k * (Math.PI / 2) + 0.4;
      const cx = tx + Math.sin(a) * 0.82;
      const cz = tz + Math.cos(a) * 0.82;
      const back = [Math.sin(a) * 0.22, Math.cos(a) * 0.22];
      kit.add('box', red, { p: [cx, 0.45, cz], r: [0, a, 0], s: [0.46, 0.04, 0.44] });
      kit.add('box', red, { p: [cx + back[0], 0.72, cz + back[1]], r: [0.12, a, 0], s: [0.46, 0.46, 0.04], order: 'YXZ' });
      for (const [lx, lz] of [
        [-0.19, -0.18],
        [0.19, -0.18],
        [-0.19, 0.18],
        [0.19, 0.18],
      ])
        kit.add('cyl', red, { p: [cx + lx * Math.cos(a) + lz * Math.sin(a), 0.22, cz - lx * Math.sin(a) + lz * Math.cos(a)], s: [0.035, 0.44, 0.035] });
    }
  }

  // the bulbs under every awning, and the one warm lamp over the lot (a real
  // light's falloff, as strong as it was at the dosa counter 4 m off)
  const string = keep(kit.beads(bulbs, ['#ffd890', '#fff0c8'], 0.05, 3.2));
  scene.add(string);
  const lamp = new THREE.PointLight(0xffc070, 52, 15, 2);
  lamp.position.set(-28, 3.4, 24);
  scene.add(lamp);

  const people = [
    { x: D(-1.2, 0, -0.95)[0], z: D(-1.2, 0, -0.95)[2], face: RY, kind: 'cook', shirt: 0xf2ede2, legs: 0xf2ede2 },
    { x: C(-0.6, 0, -0.95)[0], z: C(-0.6, 0, -0.95)[2], face: RY, kind: 'cook', shirt: 0x6a3414, legs: 0xf2ede2 },
    { x: K(0.4, 0, -1.25)[0], z: K(0.4, 0, -1.25)[2], face: RY, kind: 'cook', shirt: 0x2f7a2a, legs: 0x1c2233 },
    // the queue for the dosas, and one at the coconuts
    { x: -28.4, z: 23.2, face: -RY, kind: 'wave', shirt: 0xff3fa4 },
    { x: -27.9, z: 24.6, face: -RY - 0.3, kind: 'uncle', shirt: 0xf2ede2, legs: 0xf2ede2, belly: true },
    { x: -27.3, z: 25.8, face: -RY - 0.5, kind: 'slow', shirt: 0x2a4fa8 },
    { x: -28.6, z: 16.8, face: -RY, kind: 'wave', shirt: 0xffd23a },
  ];
  return {
    tawa: new THREE.Vector3(...D(-1.2, 1.12, 0)),
    urn: new THREE.Vector3(...C(-1.0, 2.1, -0.2)),
    people,
  };
}

// a mesh stood at a place, turned to face the lawn
function put(mesh, scene, p, ry = RY) {
  mesh.position.set(...p);
  mesh.rotation.y = ry;
  scene.add(mesh);
}
