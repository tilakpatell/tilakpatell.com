// The working day: a laptop stuck on its blue screen (its trackpad taped
// over, a mouse beside it ever since) and a briefcase with the applications
// that went out of it.

import * as THREE from 'three';
import { bsodTexture, rng } from '../textures';
import { brass, builder, extrude, gloss, grain, metal, paint, rbox, std, tube } from './kit';

export function laptop() {
  const b = builder();
  const r = rng(91);
  const W = 0.84;
  const D = 0.58;
  const shell = metal(0x3a3e45, 0.42, { metalness: 0.75 });
  const dark = std(0x0d0d0f, { roughness: 0.6 });
  // the deck: the keys in their well, the trackpad under them
  const deck = paint(840, 580, (g, w, h) => {
    g.fillStyle = '#3f434a';
    g.fillRect(0, 0, w, h);
    grain(g, w, h, r, 0.04, 2500);
    g.fillStyle = '#17181b';
    g.fillRect(52, 44, w - 104, 268);
    const rows = [14, 14, 13, 12, 11];
    rows.forEach((n, row) => {
      const y = 52 + row * 50;
      const kw = (w - 120) / n;
      for (let k = 0; k < n; k++) {
        g.fillStyle = '#26282d';
        g.fillRect(60 + k * kw + 2, y + 2, kw - 4, 44);
        g.fillStyle = 'rgba(255,255,255,0.5)';
        g.fillRect(60 + k * kw + 9, y + 10, 7, 9);
      }
    });
    g.fillStyle = '#26282d';
    g.fillRect(60 + 3.2 * ((w - 120) / 11), 52 + 5 * 50 - 46, 4.6 * ((w - 120) / 11), 0);
    g.fillStyle = '#33373d';
    g.fillRect(w / 2 - 150, 350, 300, 190);
    g.strokeStyle = 'rgba(0,0,0,0.5)';
    g.lineWidth = 3;
    g.strokeRect(w / 2 - 150, 350, 300, 190);
  });
  b.add(rbox(W, 0.034, D, 0.014), shell, { at: [0, 0.017 + 0.006, 0] });
  b.add(new THREE.PlaneGeometry(W - 0.02, D - 0.02), std(0xffffff, { map: deck, roughness: 0.5, metalness: 0.4 }), { at: [0, 0.0405, 0], rot: [-Math.PI / 2, 0, 0] });
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.add(new THREE.CylinderGeometry(0.02, 0.02, 0.008, 10), dark, { at: [x * (W / 2 - 0.07), 0.004, z * (D / 2 - 0.06)] });
  // the trackpad, crossed out in red tape
  const tape = std(0xc8141e, { roughness: 0.55 });
  for (const s of [-1, 1]) b.add(rbox(0.36, 0.003, 0.04, 0.001), tape, { at: [0, 0.043 + (s > 0 ? 0.002 : 0), 0.155], rot: [0, s * 0.56, 0] });
  // the lid, open past upright: its screen lit blue, a camera's eye over it, stickers on its back
  const open = -0.3;
  const hinge = [0, 0.046, -D / 2 + 0.012];
  const up = (y, z) => [0, hinge[1] + y * Math.cos(open) - z * Math.sin(open), hinge[2] + y * Math.sin(open) + z * Math.cos(open)];
  const LH = 0.56;
  b.add(new THREE.CylinderGeometry(0.014, 0.014, W - 0.2, 10), dark, { at: hinge, rot: [0, 0, Math.PI / 2] });
  b.add(rbox(W, LH, 0.016, 0.007), shell, { at: up(LH / 2, 0), rot: [open, 0, 0] });
  b.add(new THREE.PlaneGeometry(W - 0.014, LH - 0.014), gloss(0x050506, { roughness: 0.2 }), { at: up(LH / 2, 0.0086), rot: [open, 0, 0] });
  b.add(new THREE.PlaneGeometry(W - 0.07, LH - 0.085), new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.3, emissive: 0xffffff, emissiveMap: bsodTexture(), emissiveIntensity: 0.95 }), { at: up(LH / 2 + 0.006, 0.0092), rot: [open, 0, 0] });
  b.add(new THREE.CircleGeometry(0.006, 10), std(0x20242c, { roughness: 0.2 }), { at: up(LH - 0.022, 0.0094), rot: [open, 0, 0] });
  const back = paint(420, 280, (g, w, h) => {
    g.fillStyle = '#3a3e45';
    g.fillRect(0, 0, w, h);
    grain(g, w, h, r, 0.04, 1200);
    const sticker = (x, y, rad, bg, text, ink, a) => {
      g.save();
      g.translate(x, y);
      g.rotate(a);
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(0, 0, rad + 5, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = bg;
      g.beginPath();
      g.arc(0, 0, rad, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = ink;
      g.font = `800 ${rad * 0.62}px Arial, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, 0, 2);
      g.restore();
    };
    sticker(120, 110, 50, '#0a5fd6', ':(', '#fff', -0.2);
    sticker(270, 170, 44, '#ffcf24', '404', '#1b1b1b', 0.15);
    sticker(310, 70, 30, '#e0193a', '!', '#fff', 0.3);
  });
  b.add(new THREE.PlaneGeometry(W - 0.03, LH - 0.03), metal(0xffffff, 0.45, { map: back, metalness: 0.6 }), { at: up(LH / 2, -0.0086), rot: [open, Math.PI, 0] });
  // and the mouse it's had ever since, its lead run round to the side
  const body = gloss(0x141416, { roughness: 0.3 });
  const mx = 0.6;
  const mz = 0.14;
  b.add(new THREE.SphereGeometry(0.06, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), body, { at: [mx, 0.004, mz], scale: [0.95, 0.72, 1.6] });
  b.add(new THREE.CylinderGeometry(0.057, 0.057, 0.006, 18), dark, { at: [mx, 0.003, mz], scale: [1, 1, 1.6] });
  b.add(rbox(0.003, 0.004, 0.07, 0.001), dark, { at: [mx, 0.041, mz - 0.045], rot: [-0.28, 0, 0] });
  b.add(new THREE.CylinderGeometry(0.011, 0.011, 0.009, 10), std(0x5a5d66, { roughness: 0.4 }), { at: [mx, 0.04, mz - 0.045], rot: [0, 0, Math.PI / 2] });
  b.add(tube([[mx, 0.012, mz - 0.095], [mx - 0.01, 0.01, mz - 0.2], [mx - 0.08, 0.01, mz - 0.3], [mx - 0.16, 0.014, mz - 0.26], [W / 2, 0.02, mz - 0.22]], 0.005, { radial: 5 }), dark);
  return b.build();
}

export function briefcase() {
  const b = builder();
  const r = rng(97);
  const W = 0.74;
  const H = 0.5;
  const D = 0.19;
  // the hide: grained, darker toward the edges, stitched all round
  const hide = paint(512, 352, (g, w, h) => {
    g.fillStyle = '#6a3d1c';
    g.fillRect(0, 0, w, h);
    for (let k = 0; k < 5000; k++) {
      g.fillStyle = `rgba(${r() < 0.55 ? '30,14,4' : '170,110,60'},${0.05 + r() * 0.1})`;
      g.beginPath();
      g.arc(r() * w, r() * h, 0.6 + r() * 1.8, 0, Math.PI * 2);
      g.fill();
    }
    const shade = g.createRadialGradient(w / 2, h / 2, h * 0.25, w / 2, h / 2, w * 0.62);
    shade.addColorStop(0, 'rgba(0,0,0,0)');
    shade.addColorStop(1, 'rgba(20,8,0,0.5)');
    g.fillStyle = shade;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(232,200,150,0.85)';
    g.lineWidth = 2.4;
    g.setLineDash([9, 6]);
    g.strokeRect(16, 16, w - 32, h - 32);
  });
  const leather = std(0xffffff, { map: hide, roughness: 0.6 });
  const dark = std(0x2a170b, { roughness: 0.55 });
  const gold = brass();
  const cy = H / 2 + 0.012;
  // the case: two halves with the join between them, feet under it
  for (const s of [-1, 1]) b.add(rbox(W, H, D / 2 - 0.004, 0.028, 2), leather, { at: [0, cy, (s * D) / 4] });
  b.add(rbox(W - 0.012, H - 0.012, 0.012, 0.004), dark, { at: [0, cy, 0] });
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.add(new THREE.SphereGeometry(0.014, 8, 6), gold, { at: [x * (W / 2 - 0.08), 0.008, z * (D / 2 - 0.045)] });
  // brass on its corners
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) b.add(new THREE.SphereGeometry(0.04, 6, 5, 0, Math.PI / 2, 0, Math.PI / 2), gold, { at: [x * (W / 2 - 0.036), cy + y * (H / 2 - 0.036), z * (D / 2 - 0.036)], rot: [y > 0 ? 0 : Math.PI, (x > 0 ? (z > 0 ? 0 : Math.PI / 2) : z > 0 ? -Math.PI / 2 : Math.PI) + (y > 0 ? 0 : x * z > 0 ? Math.PI / 2 : -Math.PI / 2), 0] });
  // two latches and the lock between them, on the top
  for (const s of [-1, 1]) {
    b.add(rbox(0.075, 0.012, 0.07, 0.004), gold, { at: [s * 0.22, cy + H / 2 + 0.004, 0] });
    b.add(rbox(0.04, 0.02, 0.03, 0.006), gold, { at: [s * 0.22, cy + H / 2 + 0.012, 0.02] });
  }
  b.add(rbox(0.11, 0.01, 0.05, 0.003), gold, { at: [0, cy + H / 2 + 0.003, 0.03] });
  for (let k = 0; k < 3; k++) b.add(new THREE.CylinderGeometry(0.011, 0.011, 0.024, 10), metal(0x2a2a2a, 0.4), { at: [-0.028 + k * 0.028, cy + H / 2 + 0.008, 0.03], rot: [0, 0, Math.PI / 2] });
  // the handle: a leather grip between two brass mounts
  const grip = new THREE.Shape();
  grip.moveTo(-0.13, 0);
  grip.quadraticCurveTo(-0.13, 0.095, -0.06, 0.1);
  grip.lineTo(0.06, 0.1);
  grip.quadraticCurveTo(0.13, 0.095, 0.13, 0);
  grip.lineTo(0.1, 0);
  grip.quadraticCurveTo(0.1, 0.066, 0.05, 0.068);
  grip.lineTo(-0.05, 0.068);
  grip.quadraticCurveTo(-0.1, 0.066, -0.1, 0);
  b.add(extrude(grip, 0.026, 0.008, { curve: 8 }), dark, { at: [0, cy + H / 2 + 0.012, -0.02] });
  for (const s of [-1, 1]) b.add(rbox(0.05, 0.02, 0.05, 0.005), gold, { at: [s * 0.115, cy + H / 2 + 0.008, -0.02] });
  // the applications: a stack beside it, the top ones slid off
  const sheet = paint(256, 340, (g, w, h) => {
    g.fillStyle = '#fdfcf8';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#1e1e1e';
    g.font = '700 21px Georgia, serif';
    g.fillText('APPLICATION', 22, 42);
    g.font = '600 13px Georgia, serif';
    g.fillText('№ 20 of 20', 22, 62);
    g.fillRect(22, 74, w - 44, 2);
    g.fillStyle = '#6f6f6f';
    for (let k = 0; k < 15; k++) g.fillRect(22, 96 + k * 15, (w - 44) * (0.55 + r() * 0.45), 4);
    g.fillRect(22, h - 36, 90, 2);
  });
  const paper = std(0xffffff, { map: sheet, roughness: 0.85 });
  const stack = std(0xf2efe6, { roughness: 0.9 });
  const px = -0.02;
  const pz = 0.36;
  b.add(rbox(0.3, 0.03, 0.4, 0.003), stack, { at: [px, 0.015, pz], rot: [0, 1.5, 0] });
  for (let k = 0; k < 4; k++) b.add(new THREE.PlaneGeometry(0.3, 0.4), paper, { at: [px + k * 0.035 - 0.02, 0.0312 + k * 0.0012, pz + (k % 2) * 0.02], rot: [-Math.PI / 2, 0, 1.5 + (k - 1.5) * 0.14] });
  return b.build();
}
