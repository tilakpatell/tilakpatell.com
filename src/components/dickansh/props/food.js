// What was (not) eaten: a school lunch tray of snacks never opened, and a
// bowl of hot cereal with the box it came out of. The packets' labels are
// the museum's own: painted here, naming no real brand.

import * as THREE from 'three';
import { rng } from '../textures';
import { builder, cell, extrude, gloss, grain, lathe, metal, paint, rbox, roundRect, shaped, std, steel, swatch, tube } from './kit';

const label = (w, h, bg, draw) =>
  paint(w, h, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    draw(g, w, h);
  });

export function snacks() {
  const b = builder();
  const r = rng(53);
  // the tray: moulded plastic, a rim round it and a wall between its two wells
  const tray = std(0x1f7f86, { roughness: 0.45 });
  b.add(rbox(1.04, 0.022, 0.74, 0.01), tray, { at: [0, 0.011, 0] });
  const rim = roundRect(1.04, 0.74, 0.07);
  rim.holes.push(roundRect(0.96, 0.66, 0.045, true));
  b.add(extrude(rim, 0.03, 0.006, { curve: 6 }), tray, { at: [0, 0.034, 0], rot: [Math.PI / 2, 0, 0] });
  b.add(rbox(0.016, 0.026, 0.66, 0.006), tray, { at: [-0.1, 0.034, 0] });

  // a juice pouch, standing on its gusset: foil, sealed flat along the top
  const pouchArt = label(256, 384, '#1458b8', (g, w, h) => {
    const sun = g.createRadialGradient(w / 2, h * 0.5, 10, w / 2, h * 0.5, w * 0.62);
    sun.addColorStop(0, '#ffe45a');
    sun.addColorStop(0.45, '#ff8a1e');
    sun.addColorStop(1, 'rgba(255,90,30,0)');
    g.fillStyle = sun;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#e02038';
    for (const [x, y, s] of [[0.36, 0.55, 30], [0.6, 0.6, 26], [0.5, 0.48, 22]]) {
      g.beginPath();
      g.arc(w * x, h * y, s, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#fff';
    g.font = '800 44px Georgia, serif';
    g.fillText('FRUIT', w / 2, h * 0.2);
    g.fillText('PUNCH', w / 2, h * 0.32);
    g.font = '600 15px Georgia, serif';
    g.fillText('JUICE DRINK · 177 ML', w / 2, h * 0.86);
    g.fillStyle = '#c9d2dc';
    g.fillRect(0, 0, w, 20);
    g.fillRect(0, h - 14, w, 14);
  });
  const pouch = shaped(0.3, 0.42, 0.11, [6, 8, 2], (v, u) => {
    const seal = u.y > 0.9 ? 0.06 : 1;
    v.z *= seal * (0.25 + 0.75 * Math.sin(Math.PI * Math.min(1, u.x * 0.94 + 0.03)) * (1 - 0.72 * u.y));
    v.x *= 1 - 0.1 * Math.sin(Math.PI * u.y);
  });
  b.add(pouch, metal(0xffffff, 0.34, { map: pouchArt, metalness: 0.75 }), { at: [-0.3, 0.232, -0.08], rot: [0, 0.35, 0.03] });
  b.add(tube([[-0.25, 0.3, -0.045], [-0.22, 0.47, -0.02], [-0.2, 0.52, -0.01], [-0.16, 0.55, 0.0]], 0.008, { radial: 6 }), std(0xffe14a, { roughness: 0.4 }));

  // three yogurt tubes, fanned: crimped flat at each end
  // (their three wrappers side by side on one sheet)
  const TUBES = [['#7a3cff', '#4a16c8'], ['#ff3c8a', '#c40e58'], ['#23b6f0', '#0a6fa8']];
  const tubeArt = label(96 * 3, 384, '#fff', (g, sheet, h) => {
    const w = 96;
    TUBES.forEach(([bg, ink], i) => {
      g.save();
      g.translate(i * w, 0);
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,255,255,0.9)';
      for (let k = 0; k < 7; k++) g.fillRect(0, 40 + k * 46, w, 9);
      g.save();
      g.translate(w / 2, h / 2);
      g.rotate(-Math.PI / 2);
      g.fillStyle = '#fff';
      g.fillRect(-124, -30, 248, 60);
      g.fillStyle = ink;
      g.font = '800 40px Georgia, serif';
      g.fillText('YOGURT', 0, 2);
      g.restore();
      g.fillStyle = '#d9dde2';
      g.fillRect(0, 0, w, 18);
      g.fillRect(0, h - 18, w, 18);
      g.restore();
    });
  });
  const tubeMat = std(0xffffff, { map: tubeArt, roughness: 0.35 });
  TUBES.forEach((_, i) => {
    const t = shaped(0.075, 0.5, 0.05, [2, 10, 2], (v, u) => {
      const end = Math.min(1, Math.min(u.y, 1 - u.y) / 0.1);
      v.z *= 0.12 + 0.88 * end;
      v.x *= 1.25 - 0.25 * end;
    });
    b.add(cell(t, i, 0, 3, 1), tubeMat, { at: [0.1 + i * 0.105, 0.05, -0.1 + i * 0.012], rot: [Math.PI / 2, 0, -0.22 + i * 0.2] });
  });

  // two cheeses in red wax, a paper strip round each to pull
  const wax = gloss(0xc8141e, { roughness: 0.3 });
  const strip = std(0xf6f0e2, { roughness: 0.8 });
  for (const [x, z, a] of [[0.3, 0.22, 0.4], [0.12, 0.25, -0.6]]) {
    b.add(lathe([[0, 0], [0.085, 0], [0.108, 0.012], [0.115, 0.035], [0.108, 0.058], [0.085, 0.07], [0, 0.07]], 28), wax, { at: [x, 0.023, z] });
    b.add(rbox(0.235, 0.004, 0.022, 0.002), strip, { at: [x, 0.094, z], rot: [0, a, 0] });
    b.add(rbox(0.05, 0.004, 0.026, 0.002), strip, { at: [x + Math.cos(a) * 0.13, 0.086, z - Math.sin(a) * 0.13], rot: [0, a, -0.5] });
  }

  // chewy bars in a heap, their wrappers pinched at the ends
  const BARS = ['#e8322c', '#2eb04e', '#1470e0', '#f2b40a'];
  const barArt = label(256, 64 * 4, '#fff', (g, w, sheet) => {
    const h = 64;
    BARS.forEach((bg, i) => {
      g.save();
      // (a sheet's first row is its top; a texture's first row is its bottom)
      g.translate(0, sheet - (i + 1) * h);
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,255,255,0.92)';
      g.beginPath();
      g.ellipse(w / 2, h / 2, 78, 22, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = bg;
      g.font = 'italic 800 30px Georgia, serif';
      g.fillText('CHEWY', w / 2, h / 2 + 2);
      g.fillStyle = 'rgba(255,255,255,0.5)';
      for (let k = 0; k < 6; k++) {
        g.fillRect(4 + k * 4, 0, 2, h);
        g.fillRect(w - 6 - k * 4, 0, 2, h);
      }
      g.restore();
    });
  });
  const barMat = std(0xffffff, { map: barArt, roughness: 0.4 });
  BARS.forEach((_, i) => {
    const bar = shaped(0.33, 0.024, 0.095, [10, 1, 2], (v, u) => {
      const end = Math.min(1, Math.min(u.x, 1 - u.x) / 0.12);
      v.y *= 0.15 + 0.85 * end;
      v.z *= 1.12 - 0.12 * end;
    });
    b.add(cell(bar, 0, i, 1, 4), barMat, { at: [-0.34 + (i % 2) * 0.03, 0.04 + i * 0.022, 0.2 - i * 0.012], rot: [0.03 * i, 0.25 - i * 0.42, 0.02] });
  });

  // and three baby carrots, raw, rejected
  const carrot = std(0xf2761c, { roughness: 0.65 });
  for (const [x, z, a] of [[-0.02, 0.26, 0.3], [-0.05, 0.19, 1.2], [0.0, 0.14, -0.4]]) b.add(new THREE.CapsuleGeometry(0.02, 0.085, 4, 10), carrot, { at: [x, 0.045, z], rot: [0, a, Math.PI / 2], scale: [1 + r() * 0.2, 1, 0.92] });
  return b.build();
}

export function cereal() {
  const b = builder();
  const r = rng(61);
  // the bowl: glazed, thick-walled, on a foot; a blue line under its lip
  const glaze = gloss(0xf4f0e8, { roughness: 0.22 });
  b.add(lathe([[0, 0], [0.15, 0], [0.16, 0.012], [0.15, 0.03], [0.2, 0.06], [0.31, 0.13], [0.385, 0.215], [0.41, 0.27], [0.418, 0.282], [0.41, 0.29], [0.395, 0.28], [0.36, 0.21], [0.28, 0.12], [0.16, 0.065], [0, 0.058]], 36), glaze);
  b.add(new THREE.TorusGeometry(0.404, 0.005, 6, 44), gloss(0x2450b0), { at: [0, 0.245, 0], rot: [Math.PI / 2, 0, 0] });
  // milk to near the lip, and the cereal afloat in it
  b.add(new THREE.CircleGeometry(0.378, 40), gloss(0xfffaf0, { roughness: 0.15 }), { at: [0, 0.236, 0], rot: [-Math.PI / 2, 0, 0] });
  const colours = ['#f2a81e', '#e8482c', '#7cc43a', '#a25cf0', '#f6d23a'];
  const palette = paint(colours.length * 4, 4, (g) => colours.forEach((c, i) => ((g.fillStyle = c), g.fillRect(i * 4, 0, 4, 4))));
  palette.magFilter = palette.minFilter = THREE.NearestFilter;
  palette.generateMipmaps = false;
  const loops = std(0xffffff, { map: palette, roughness: 0.75 });
  for (let k = 0; k < 40; k++) {
    const rad = Math.sqrt(((k * 0.618) % 1) * 0.92 + 0.02) * 0.34;
    const a = k * 2.4;
    b.add(swatch(new THREE.TorusGeometry(0.033, 0.0135, 5, 10), ((k % colours.length) + 0.5) / colours.length), loops, { at: [Math.cos(a) * rad, 0.24 + r() * 0.012, Math.sin(a) * rad], rot: [Math.PI / 2 + (r() - 0.5) * 0.9, (r() - 0.5) * 0.9, k] });
  }
  // a spoon stood in it
  const silver = steel();
  const handle = new THREE.Shape();
  handle.moveTo(-0.008, 0);
  handle.lineTo(-0.007, 0.2);
  handle.quadraticCurveTo(-0.02, 0.3, -0.016, 0.34);
  handle.quadraticCurveTo(0, 0.37, 0.016, 0.34);
  handle.quadraticCurveTo(0.02, 0.3, 0.007, 0.2);
  handle.lineTo(0.008, 0);
  b.add(extrude(handle, 0.006, 0.002, { curve: 6 }), silver, { at: [0.2, 0.24, 0.05], rot: [0.1, -0.3, -0.72] });
  b.add(new THREE.SphereGeometry(0.05, 14, 10), silver, { at: [0.17, 0.236, 0.062], scale: [0.72, 0.22, 1], rot: [0, -0.3, -0.3] });

  // the box it came out of, behind
  const front = label(360, 520, '#f08a12', (g, w, h) => {
    const rays = g.createRadialGradient(w / 2, h * 0.6, 20, w / 2, h * 0.6, w * 0.9);
    rays.addColorStop(0, '#ffe07a');
    rays.addColorStop(1, 'rgba(240,138,18,0)');
    g.fillStyle = rays;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#b31220';
    g.fillRect(0, 0, w, 26);
    g.fillRect(0, h - 40, w, 40);
    g.lineJoin = 'round';
    g.font = '900 86px Georgia, serif';
    g.strokeStyle = '#6a1408';
    g.lineWidth = 12;
    for (const [t, y] of [['HOT', 0.19], ['LOOPS', 0.36]]) {
      g.strokeText(t, w / 2, h * y);
      g.fillStyle = '#fff6d8';
      g.fillText(t, w / 2, h * y);
    }
    // a bowl, steaming, as on every box
    g.fillStyle = '#fff';
    g.beginPath();
    g.ellipse(w / 2, h * 0.66, 118, 30, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#e9e2d2';
    g.beginPath();
    g.moveTo(w / 2 - 118, h * 0.66);
    g.quadraticCurveTo(w / 2, h * 0.94, w / 2 + 118, h * 0.66);
    g.fill();
    colours.forEach((c, i) => {
      for (let k = 0; k < 5; k++) {
        g.strokeStyle = c;
        g.lineWidth = 7;
        g.beginPath();
        g.ellipse(w / 2 - 84 + ((i * 5 + k) * 37) % 170, h * 0.66 - 12 + ((i + k * 3) % 5) * 6, 11, 6, k, 0, Math.PI * 2);
        g.stroke();
      }
    });
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.lineWidth = 6;
    g.lineCap = 'round';
    for (const dx of [-50, 0, 50]) {
      g.beginPath();
      g.moveTo(w / 2 + dx, h * 0.58);
      g.bezierCurveTo(w / 2 + dx - 22, h * 0.54, w / 2 + dx + 22, h * 0.5, w / 2 + dx, h * 0.46);
      g.stroke();
    }
    g.fillStyle = '#fff6d8';
    g.font = '700 19px Georgia, serif';
    g.fillText('SERVE HOT · NET WT 12 OZ', w / 2, h - 19);
    grain(g, w, h, r, 0.04);
  });
  const card = std(0xffffff, { map: front, roughness: 0.6 });
  const side = std(0xd9760c, { roughness: 0.65 });
  const box = { at: [-0.14, 0.27, -0.42], rot: [0, 0.32, 0] };
  b.add(rbox(0.36, 0.54, 0.115, 0.006), side, box);
  for (const s of [-1, 1]) b.add(new THREE.PlaneGeometry(0.352, 0.532), card, { at: [box.at[0] + s * Math.sin(0.32) * 0.0585, 0.27, box.at[2] + s * Math.cos(0.32) * 0.0585], rot: [0, 0.32 + (s < 0 ? Math.PI : 0), 0] });
  const out = b.build();
  out.userData.steam = true; // the room adds the steam
  return out;
}
