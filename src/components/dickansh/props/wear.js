// What was worn and carried: Exhibit Zero's square glasses on their stand,
// the shoe a toe came through, and a red shopping bag at four in the morning.

import * as THREE from 'three';
import { rng } from '../textures';
import { V, brass, builder, extrude, gloss, grain, lathe, loft, paint, rbox, ribbon, roundRect, steel, std, tube } from './kit';

export function glasses() {
  const b = builder();
  const acetate = gloss(0x14100e, { roughness: 0.25 });
  const metalwork = steel();
  const gold = brass();
  const lens = new THREE.MeshPhysicalMaterial({ color: 0xb8d4ff, roughness: 0.05, transparent: true, opacity: 0.12, envMapIntensity: 1.2, side: THREE.DoubleSide, depthWrite: false });
  const pad = new THREE.MeshPhysicalMaterial({ color: 0xf2efe6, roughness: 0.2, transparent: true, opacity: 0.55, depthWrite: false });
  const W = 0.44; // a rim, across
  const H = 0.36;
  const T = 0.052; // the acetate's width
  const GAP = 0.1; // between the rims: the bridge
  const Y = 0.6; // the rims' middle over the velvet
  const lean = -0.1;
  const at = (x, y, z) => [x, Y + y * Math.cos(lean) - z * Math.sin(lean), y * Math.sin(lean) + z * Math.cos(lean)];
  const rim = roundRect(W, H, 0.075);
  rim.holes.push(roundRect(W - T * 2, H - T * 2, 0.045, true));
  const glassShape = roundRect(W - T * 2 + 0.01, H - T * 2 + 0.01, 0.045);
  // an arm, drawn from the side: straight back from the hinge, thinning, then down behind the ear
  const arm = new THREE.Shape();
  arm.moveTo(0, 0.026);
  arm.lineTo(0.4, 0.016);
  arm.quadraticCurveTo(0.54, 0.012, 0.62, -0.1);
  arm.quadraticCurveTo(0.635, -0.125, 0.61, -0.128);
  arm.quadraticCurveTo(0.52, -0.02, 0.4, -0.014);
  arm.lineTo(0, -0.026);
  for (const side of [-1, 1]) {
    const x = side * (W / 2 + GAP / 2);
    b.add(extrude(rim, 0.04, 0.008, { curve: 8 }), acetate, { at: at(x, 0, 0), rot: [lean, 0, 0] });
    b.add(new THREE.ShapeGeometry(glassShape, 8), lens, { at: at(x, 0, 0.004), rot: [lean, 0, 0] });
    // two rivets at the outer corner, the hinge behind them, the arm from the hinge
    for (const dy of [0.02, -0.02]) b.add(new THREE.CylinderGeometry(0.007, 0.007, 0.006, 8), metalwork, { at: at(x + side * (W / 2 - 0.03), H / 2 - 0.05 + dy, 0.03), rot: [Math.PI / 2 + lean, 0, 0] });
    b.add(rbox(0.03, 0.06, 0.036, 0.006), acetate, { at: at(x + side * (W / 2 - 0.012), H / 2 - 0.05, -0.036), rot: [lean, 0, 0] });
    b.add(new THREE.CylinderGeometry(0.006, 0.006, 0.07, 8), gold, { at: at(x + side * (W / 2 - 0.012), H / 2 - 0.05, -0.056), rot: [lean, 0, 0] });
    b.add(extrude(arm, 0.014, 0.003, { curve: 8 }), acetate, { at: at(x + side * (W / 2 - 0.012), H / 2 - 0.05, -0.058), rot: [lean, Math.PI / 2 + side * 0.07, 0] });
    // a nose pad on its wire
    const inner = x - side * (W / 2 - 0.035);
    b.add(tube([at(inner, -0.03, -0.012), at(inner - side * 0.012, -0.05, -0.04), at(inner - side * 0.03, -0.07, -0.05)], 0.0035, { radial: 5 }), metalwork);
    b.add(new THREE.SphereGeometry(0.02, 10, 8), pad, { at: at(inner - side * 0.03, -0.075, -0.052), scale: [0.5, 1, 0.8], rot: [0, side * 0.6, 0] });
  }
  // the bridge, a saddle between the rims
  b.add(tube([at(-GAP / 2 - 0.01, 0.07, 0), at(0, 0.095, 0.004), at(GAP / 2 + 0.01, 0.07, 0)], 0.021, { radial: 8 }), acetate, { scale: [1, 1, 1] });
  // the stand: a turned brass foot, a rod, a rest of dark wood under the bridge
  b.add(lathe([[0, 0.05], [0.04, 0.05], [0.06, 0.035], [0.15, 0.03], [0.19, 0.014], [0.2, 0]], 28), gold);
  b.add(new THREE.CylinderGeometry(0.011, 0.014, 0.58, 10), gold, { at: [0, 0.33, -0.03] });
  b.add(new THREE.SphereGeometry(0.022, 10, 8), gold, { at: [0, 0.05, -0.03] });
  b.add(rbox(0.05, 0.035, 0.11, 0.012), std(0x2a1710, { roughness: 0.6 }), { at: [0, Y + 0.045, -0.035], rot: [lean, 0, 0] });
  return b.build();
}

// the sneaker's outline from above at a point along it (0 the heel, 1 the
// toe): half its width there, and how far the outside swings out
const SHOE = 0.9; // long
const half = (t) => 0.02 + 0.158 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.72)), 0.55) * (0.78 + 0.22 * Math.sin(Math.PI * Math.min(1, t * 1.25)));

export function shoe() {
  const b = builder();
  const r = rng(23);
  // the upper's cloth: a knit, a paler panel along the side, stitching
  const knit = paint(512, 512, (g, w, h) => {
    g.fillStyle = '#2b4bc8';
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 6)
      for (let x = (y / 6) % 2 ? 0 : 3; x < w; x += 6) {
        g.fillStyle = `rgba(${r() < 0.5 ? '18,30,110' : '90,120,230'},${0.25 + r() * 0.3})`;
        g.fillRect(x, y, 3, 3);
      }
    // (u runs round the shoe: the two side panels sit a quarter and three quarters of the way)
    // (u runs round the shoe from its outer side over the top: a pale flash
    // up each side wall, and a line of stitching where the wall meets the top)
    for (const [cx, up] of [[0, 1], [1, 1], [0.5, -1]]) {
      g.setLineDash([]);
      g.strokeStyle = 'rgba(236,241,255,0.95)';
      g.lineCap = 'round';
      g.lineWidth = 20;
      g.beginPath();
      g.moveTo(w * (cx + up * 0.015), h * 0.3);
      g.quadraticCurveTo(w * (cx + up * 0.03), h * 0.5, w * (cx + up * 0.13), h * 0.62);
      g.stroke();
      g.setLineDash([7, 5]);
      g.strokeStyle = 'rgba(240,244,255,0.9)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(w * (cx + up * 0.16), h * 0.08);
      g.lineTo(w * (cx + up * 0.16), h * 0.9);
      g.stroke();
    }
    grain(g, w, h, r, 0.06);
  });
  const cloth = std(0xffffff, { map: knit, roughness: 0.85 });
  const rubber = std(0xf1efe8, { roughness: 0.6 });
  const gum = std(0x8a5a2c, { roughness: 0.8 });
  const dark = std(0x0d1433, { roughness: 0.9 });
  const lace = std(0xf7f5ee, { roughness: 0.8 });
  const skin = std(0xc98b62, { roughness: 0.5 });
  const SOLE = 0.075;
  // the upper: rings from heel to toe, each flat underneath and arched over
  const top = (t) => (t < 0.3 ? 0.2 + 0.09 * Math.sin((t / 0.3) * Math.PI * 0.5) : 0.29 - 0.22 * Math.pow((t - 0.3) / 0.7, 0.62));
  const rings = [];
  const N = 20;
  for (let j = 0; j <= 28; j++) {
    const t = 0.012 + (j / 28) * 0.976;
    const w = half(t) * 0.94;
    const h = top(t) * (j === 28 ? 0.35 : 1);
    const z = (t - 0.5) * SHOE;
    const ring = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const s = Math.sin(a);
      // (the sides stand nearly straight before they turn over: a foot, not an egg)
      ring.push(V(Math.cos(a) * w * (s > 0 ? 1 - 0.16 * s * s : 1), SOLE - 0.01 + (s > 0 ? Math.pow(s, 0.7) * h : s * 0.012), z));
    }
    rings.push(ring);
  }
  b.add(loft(rings, { capStart: true, capEnd: true }), cloth);
  // the sole from above, cut as one piece: a white midsole and a gum outsole under it
  const sole = new THREE.Shape();
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const x = half(t) + 0.012;
    if (i) sole.lineTo(x, (t - 0.5) * (SHOE + 0.03));
    else sole.moveTo(x, (t - 0.5) * (SHOE + 0.03));
  }
  for (let i = 40; i >= 0; i--) sole.lineTo(-half(i / 40) - 0.012, (i / 40 - 0.5) * (SHOE + 0.03));
  b.add(extrude(sole, 0.05, 0.012, { curve: 4 }), rubber, { at: [0, 0.048, 0], rot: [Math.PI / 2, 0, 0] });
  b.add(extrude(sole, 0.012, 0.004, { curve: 4 }), gum, { at: [0, 0.008, 0], rot: [Math.PI / 2, 0, 0], scale: [0.97, 0.98, 1] });
  // a rubber cap over the toe
  b.add(new THREE.SphereGeometry(0.15, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), rubber, { at: [0, SOLE - 0.012, SHOE / 2 - 0.13], scale: [0.93, 0.46, 0.8] });
  // the collar, padded, and the dark of the shoe inside it; the tongue standing out of it
  b.add(new THREE.TorusGeometry(0.105, 0.026, 8, 24), dark, { at: [0, 0.345, -0.2], rot: [Math.PI / 2 - 0.12, 0, 0], scale: [1, 1.5, 1] });
  b.add(new THREE.CircleGeometry(0.1, 20), std(0x05060c, { roughness: 1 }), { at: [0, 0.35, -0.2], rot: [-Math.PI / 2 - 0.12, 0, 0], scale: [1, 1.5, 1] });
  b.add(rbox(0.12, 0.2, 0.02, 0.01), cloth, { at: [0, 0.31, -0.05], rot: [-1.12, 0, 0] });
  b.add(tube([[0.03, 0.31, -0.415], [0, 0.4, -0.44], [-0.03, 0.31, -0.415]], 0.009, { radial: 5 }), dark);
  // laces, crossed up the throat, and a bow
  for (let k = 0; k < 5; k++) {
    const z = 0.14 - k * 0.058;
    const y = top(0.5 + z / SHOE) + SOLE + 0.006;
    const w = 0.062 + k * 0.004;
    b.add(tube([[-w, y - 0.012, z + 0.016], [0, y + 0.006, z - 0.004], [w, y - 0.012, z - 0.024]], 0.0075, { radial: 5, seg: 6 }), lace);
    b.add(tube([[w, y - 0.012, z + 0.016], [0, y + 0.009, z - 0.004], [-w, y - 0.012, z - 0.024]], 0.0075, { radial: 5, seg: 6 }), lace);
  }
  for (const side of [-1, 1]) {
    b.add(tube([[0, 0.325, -0.1], [side * 0.07, 0.36, -0.085], [side * 0.11, 0.33, -0.06], [side * 0.05, 0.315, -0.09], [0, 0.325, -0.1]], 0.007, { radial: 5, seg: 14 }), lace);
    b.add(tube([[0, 0.325, -0.1], [side * 0.05, 0.29, -0.04], [side * 0.12, 0.2, 0.0]], 0.007, { radial: 5, seg: 8 }), lace);
  }
  // and the toe that came through the top: the cloth torn round it
  const hole = [0.035, top(0.84) + SOLE - 0.012, 0.3];
  b.add(new THREE.TorusGeometry(0.043, 0.012, 6, 14), dark, { at: hole, rot: [Math.PI / 2 + 0.38, 0, 0], scale: [1, 1.15, 1] });
  b.add(new THREE.SphereGeometry(0.038, 14, 10), skin, { at: [hole[0], hole[1] + 0.014, hole[2] + 0.01], scale: [1, 0.85, 1.3], rot: [0.38, 0, 0] });
  b.add(new THREE.SphereGeometry(0.021, 10, 6), std(0xf0d2bd, { roughness: 0.3 }), { at: [hole[0], hole[1] + 0.037, hole[2] + 0.038], scale: [1, 0.3, 1.1], rot: [0.5, 0, 0] });
  const out = b.build();
  // (shown a little on the turn, on its sole)
  out.rotation.y = 0.5;
  const wrap = new THREE.Group();
  wrap.add(out);
  return wrap;
}

export function bag() {
  const b = builder();
  const r = rng(31);
  const W = 0.52;
  const H = 0.64;
  const D = 0.22;
  // the print: paper, red; a clock at four on it, and the hour said under it
  const print = paint(512, 630, (g, w, h) => {
    g.fillStyle = '#b5122e';
    g.fillRect(0, 0, w, h);
    grain(g, w, h, r, 0.07, 3000);
    const cx = w / 2;
    const cy = h * 0.42;
    g.strokeStyle = '#fff5e6';
    g.fillStyle = '#fff5e6';
    g.lineWidth = 12;
    g.beginPath();
    g.arc(cx, cy, 128, 0, Math.PI * 2);
    g.stroke();
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      g.lineWidth = k % 3 ? 4 : 9;
      g.beginPath();
      g.moveTo(cx + Math.sin(a) * 100, cy - Math.cos(a) * 100);
      g.lineTo(cx + Math.sin(a) * 116, cy - Math.cos(a) * 116);
      g.stroke();
    }
    g.lineCap = 'round';
    const hand = (a, len, lw) => {
      g.lineWidth = lw;
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(cx + Math.sin(a) * len, cy - Math.cos(a) * len);
      g.stroke();
    };
    hand((4 / 12) * Math.PI * 2, 62, 13);
    hand(0, 92, 8);
    g.beginPath();
    g.arc(cx, cy, 11, 0, Math.PI * 2);
    g.fill();
    g.textAlign = 'center';
    g.font = '700 74px Georgia, serif';
    g.fillText('4:00 A.M.', cx, h * 0.82);
    g.font = '600 24px Georgia, serif';
    g.fillText('O P E N   A L L   N I G H T', cx, h * 0.9);
  });
  const paper = std(0xffffff, { map: print, roughness: 0.72, side: THREE.DoubleSide });
  const plain = std(0xa50f28, { roughness: 0.75, side: THREE.DoubleSide });
  // front and back carry the print; the sides are creased in, as a paper bag's are
  for (const s of [-1, 1]) b.add(new THREE.PlaneGeometry(W, H, 1, 1), paper, { at: [0, H / 2, (s * D) / 2], rot: [0, s < 0 ? Math.PI : 0, 0] });
  for (const s of [-1, 1]) {
    const side = new THREE.PlaneGeometry(D, H, 2, 6);
    const p = side.attributes.position;
    for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 0.001) p.setZ(i, -0.05 * Math.max(0, p.getY(i) / H + 0.5));
    side.computeVertexNormals();
    b.add(side, plain, { at: [(s * W) / 2, H / 2, 0], rot: [0, (s * Math.PI) / 2, 0] });
  }
  b.add(new THREE.PlaneGeometry(W, D), plain, { at: [0, 0.002, 0], rot: [-Math.PI / 2, 0, 0] });
  // the mouth turned over, and a card under each handle
  for (const s of [-1, 1]) {
    b.add(rbox(W + 0.008, 0.035, 0.008, 0.002), plain, { at: [0, H - 0.018, (s * D) / 2] });
    b.add(tube([[-0.11, H - 0.04, (s * D) / 2 - s * 0.012], [-0.1, H + 0.1, (s * D) / 2 - s * 0.03], [0, H + 0.17, (s * D) / 2 - s * 0.045], [0.1, H + 0.1, (s * D) / 2 - s * 0.03], [0.11, H - 0.04, (s * D) / 2 - s * 0.012]], 0.011, { radial: 6 }), std(0x2a0d10, { roughness: 0.9 }));
  }
  // tissue standing out of it, and the receipt gone over the front
  // (sheets of it, creased: each a plane with its points knocked about)
  // faceted: crumpled tissue, a sheet folded in flat planes
  const tissue = std(0xfbf7ef, { roughness: 0.9, flatShading: true, side: THREE.DoubleSide });
  for (const [x, z, a, tall] of [[-0.13, 0.02, 0.3, 0.34], [0.02, -0.03, -0.5, 0.4], [0.12, 0.03, 1.1, 0.3], [-0.03, 0.04, 2.0, 0.28]]) {
    const g = new THREE.PlaneGeometry(0.26, tall, 4, 4);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, (r() - 0.5) * 0.07);
    b.add(g, tissue, { at: [x, H - 0.06, z], rot: [(r() - 0.5) * 0.3, a, (r() - 0.5) * 0.4] });
  }
  const slip = paint(128, 512, (g, w, h) => {
    g.fillStyle = '#fbfaf5';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#2a2a2a';
    g.font = '700 15px monospace';
    g.textAlign = 'center';
    g.fillText('THANK YOU', w / 2, 30);
    g.font = '11px monospace';
    for (let k = 0; k < 26; k++) {
      g.fillRect(12, 56 + k * 15, 40 + r() * 36, 2.5);
      g.fillRect(w - 34, 56 + k * 15, 22, 2.5);
    }
    g.font = '700 14px monospace';
    g.fillText('TOTAL  $ . . .', w / 2, h - 22);
  });
  b.add(ribbon([[0.17, H - 0.08, D / 2 - 0.03], [0.175, H + 0.03, D / 2 + 0.005], [0.18, H - 0.08, D / 2 + 0.03], [0.185, H - 0.2, D / 2 + 0.022], [0.19, H - 0.3, D / 2 + 0.045]], 0.09, V(1, 0, 0)), std(0xffffff, { map: slip, roughness: 0.8, side: THREE.DoubleSide }));
  return b.build();
}
