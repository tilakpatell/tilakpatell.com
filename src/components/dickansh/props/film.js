// The pictures: a reel of film on its cradle with a tail run off it, a
// clapperboard chalked for a take, and the television whose screen was
// (they said) cracked.

import * as THREE from 'three';
import { rng } from '../textures';
import { V, brass, builder, extrude, gloss, grain, paint, rbox, ribbon, std, steel, tube } from './kit';

export function reel() {
  const b = builder();
  const alloy = steel();
  const gold = brass();
  const Y = 0.6; // the axle
  const R = 0.42;
  // a flange: a disc cut with five windows and a ring of small holes, a lip round its edge
  const disc = new THREE.Shape();
  disc.absarc(0, 0, R, 0, Math.PI * 2);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + Math.PI / 2;
    const win = new THREE.Path();
    win.absarc(Math.cos(a) * 0.245, Math.sin(a) * 0.245, 0.092, 0, Math.PI * 2, true);
    disc.holes.push(win);
    const small = new THREE.Path();
    const s = a + Math.PI / 5;
    small.absarc(Math.cos(s) * 0.33, Math.sin(s) * 0.33, 0.03, 0, Math.PI * 2, true);
    disc.holes.push(small);
  }
  const bore = new THREE.Path();
  bore.absarc(0, 0, 0.028, 0, Math.PI * 2, true);
  disc.holes.push(bore);
  for (const z of [-0.075, 0.075]) {
    b.add(extrude(disc, 0.01, 0.004, { curve: 7, segments: 1 }), alloy, { at: [0, Y, z] });
    b.add(new THREE.TorusGeometry(R, 0.011, 5, 40), alloy, { at: [0, Y, z] });
  }
  // the film wound on it: its edge shows as rings, turn on turn
  const wound = paint(256, 256, (g, w) => {
    g.fillStyle = '#120c09';
    g.fillRect(0, 0, w, w);
    for (let rad = 126; rad > 30; rad -= 2) {
      g.strokeStyle = `rgba(${rad % 4 ? '52,36,26' : '6,4,3'},0.7)`;
      g.lineWidth = 1;
      g.beginPath();
      g.arc(w / 2, w / 2, rad, 0, Math.PI * 2);
      g.stroke();
    }
  });
  b.add(new THREE.CylinderGeometry(0.34, 0.34, 0.136, 44), gloss(0xffffff, { map: wound, roughness: 0.4 }), { at: [0, Y, 0], rot: [Math.PI / 2, 0, 0] });
  // the hub, with its three drive holes
  b.add(new THREE.CylinderGeometry(0.075, 0.075, 0.176, 20), alloy, { at: [0, Y, 0], rot: [Math.PI / 2, 0, 0] });
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    b.add(new THREE.CylinderGeometry(0.014, 0.014, 0.18, 8), std(0x0c0c0c), { at: [Math.cos(a) * 0.045, Y + Math.sin(a) * 0.045, 0], rot: [Math.PI / 2, 0, 0] });
  }
  // the tail: off the bottom of the reel, down to the velvet and along it in a curl
  const frames = paint(512, 64, (g, w, h) => {
    g.fillStyle = '#17100c';
    g.fillRect(0, 0, w, h);
    for (let k = 0; k < 8; k++) {
      const x = k * 64;
      const sep = g.createLinearGradient(x, 0, x + 64, h);
      sep.addColorStop(0, ['#6a4a2a', '#2a3a5a', '#5a2a2a', '#3a4a2a'][k % 4]);
      sep.addColorStop(1, '#1c1410');
      g.fillStyle = sep;
      g.fillRect(x + 4, 13, 56, 38);
      g.fillStyle = '#e9e2d2';
      for (let s = 0; s < 4; s++) {
        g.fillRect(x + 4 + s * 16, 3, 8, 6);
        g.fillRect(x + 4 + s * 16, h - 9, 8, 6);
      }
    }
  });
  frames.wrapS = THREE.RepeatWrapping;
  const strip = gloss(0xffffff, { map: frames, roughness: 0.3, side: THREE.DoubleSide });
  b.add(ribbon([[0.2, Y - 0.27, 0.0], [0.36, Y - 0.34, 0.01], [0.5, 0.16, 0.04], [0.47, 0.03, 0.1], [0.3, 0.012, 0.19], [0.08, 0.02, 0.26], [-0.14, 0.012, 0.25], [-0.3, 0.05, 0.19], [-0.33, 0.12, 0.17], [-0.26, 0.15, 0.17], [-0.21, 0.1, 0.18]], 0.11, V(0, 0, 1), 5), strip);
  // the cradle: a dark wood foot, two brass arms, the axle through them
  b.add(rbox(0.5, 0.045, 0.3, 0.012), std(0x2a1710, { roughness: 0.55 }), { at: [0, 0.0225, 0] });
  for (const z of [-0.115, 0.115]) {
    b.add(rbox(0.035, Y, 0.016, 0.005), gold, { at: [0, Y / 2 + 0.03, z] });
    b.add(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 14), gold, { at: [0, Y, z], rot: [Math.PI / 2, 0, 0] });
  }
  b.add(new THREE.CylinderGeometry(0.012, 0.012, 0.27, 8), gold, { at: [0, Y, 0], rot: [Math.PI / 2, 0, 0] });
  return b.build();
}

export function clapper(ex) {
  const b = builder();
  const r = rng(71);
  const W = 0.74;
  const H = 0.52;
  const lean = -0.14;
  const chalk = (g, text, x, y, size, max) => {
    g.font = `italic 600 ${size}px Georgia, serif`;
    let t = text;
    while (g.measureText(t).width > max && t.length > 3) t = `${t.slice(0, -2)}…`;
    g.fillStyle = 'rgba(244,240,228,0.92)';
    g.fillText(t, x, y);
  };
  // the slate: ruled in white paint, filled in with chalk
  const slate = paint(740, 520, (g, w, h) => {
    g.fillStyle = '#131313';
    g.fillRect(0, 0, w, h);
    for (let k = 0; k < 500; k++) {
      g.fillStyle = `rgba(255,255,255,${r() * 0.035})`;
      g.fillRect(r() * w, r() * h, 20 + r() * 80, 1 + r() * 2);
    }
    g.strokeStyle = '#f2efe6';
    g.lineWidth = 5;
    g.strokeRect(18, 18, w - 36, h - 36);
    const rule = (x0, y0, x1, y1) => {
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
      g.stroke();
    };
    rule(18, 150, w - 18, 150);
    rule(18, 290, w - 18, 290);
    rule(18, 405, w - 18, 405);
    rule(w / 3, 150, w / 3, 290);
    rule((w * 2) / 3, 150, (w * 2) / 3, 290);
    rule(w / 2, 405, w / 2, h - 18);
    g.fillStyle = '#f2efe6';
    g.font = '700 22px Arial, sans-serif';
    g.textBaseline = 'top';
    g.fillText('PROD.', 34, 32);
    g.fillText('ROLL', 34, 164);
    g.fillText('SCENE', w / 3 + 16, 164);
    g.fillText('TAKE', (w * 2) / 3 + 16, 164);
    g.fillText('DIRECTOR', 34, 304);
    g.fillText('CAMERA', 34, 419);
    g.fillText('DATE', w / 2 + 16, 419);
    g.textBaseline = 'middle';
    chalk(g, String(ex?.title ?? 'Untitled'), 130, 92, 62, w - 170);
    chalk(g, '7', 100, 238, 76, 120);
    chalk(g, '12', w / 3 + 76, 238, 76, 140);
    chalk(g, '1', (w * 2) / 3 + 92, 238, 76, 120);
    chalk(g, 'The Museum', 190, 356, 50, w - 230);
    chalk(g, 'A', 150, 466, 46, 150);
    chalk(g, 'Today', w / 2 + 110, 466, 46, 220);
  });
  const stripes = paint(512, 64, (g, w, h) => {
    g.fillStyle = '#f4f1e8';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#121212';
    for (let x = -h; x < w + h; x += 92) {
      g.beginPath();
      g.moveTo(x, h);
      g.lineTo(x + 46, h);
      g.lineTo(x + 46 + h * 0.8, 0);
      g.lineTo(x + h * 0.8, 0);
      g.fill();
    }
    grain(g, w, h, r, 0.05, 300);
  });
  const black = std(0x141414, { roughness: 0.55 });
  const stick = std(0xffffff, { map: stripes, roughness: 0.5 });
  const gold = brass();
  // everything leans back on a leg behind
  const tilt = (x, y, z) => [x, y * Math.cos(lean) - z * Math.sin(lean), y * Math.sin(lean) + z * Math.cos(lean)];
  b.add(rbox(W, H, 0.034, 0.008), black, { at: tilt(0, H / 2 + 0.01, 0), rot: [lean, 0, 0] });
  b.add(new THREE.PlaneGeometry(W - 0.02, H - 0.02), std(0xffffff, { map: slate, roughness: 0.75 }), { at: tilt(0, H / 2 + 0.01, 0.0176), rot: [lean, 0, 0] });
  // the two sticks: the lower fixed along the top of the slate, the upper raised on its hinge
  b.add(rbox(W + 0.02, 0.085, 0.046, 0.006), stick, { at: tilt(0, H + 0.055, 0), rot: [lean, 0, 0] });
  const open = 0.42;
  const hx = -W / 2 - 0.01;
  const hy = H + 0.1;
  const L = W + 0.02;
  b.add(rbox(L, 0.085, 0.046, 0.006), stick, { at: tilt(hx + Math.cos(open) * (L / 2) - Math.sin(open) * 0.0425, hy + Math.sin(open) * (L / 2) + Math.cos(open) * 0.0425, 0), rot: [lean, 0, open] });
  b.add(rbox(0.1, 0.16, 0.054, 0.006), gold, { at: tilt(hx + 0.045, H + 0.08, 0), rot: [lean, 0, 0] });
  b.add(new THREE.CylinderGeometry(0.016, 0.016, 0.066, 10), steel(), { at: tilt(hx + 0.03, hy, 0), rot: [Math.PI / 2 + lean, 0, 0] });
  b.add(new THREE.CylinderGeometry(0.01, 0.01, 0.46, 8), gold, { at: [0, 0.2, -0.16], rot: [0.5, 0, 0] });
  return b.build();
}

export function tv() {
  const b = builder();
  const r = rng(83);
  const W = 0.98;
  const H = 0.57;
  const Y = 0.4; // the screen's middle
  const shell = gloss(0x0e0e10, { roughness: 0.3 });
  const matte = std(0x1a1a1d, { roughness: 0.7 });
  // the picture: a channel still on behind it, and the crack over it, spreading from where it "hit"
  const picture = paint(768, 432, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#27407a');
    sky.addColorStop(0.6, '#16264c');
    sky.addColorStop(1, '#0a0f1c');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.05)';
    for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
    const hit = [w * 0.64, h * 0.4];
    // (the panel bleeds colour where it's broken)
    const bleed = g.createRadialGradient(hit[0], hit[1], 0, hit[0], hit[1], 180);
    bleed.addColorStop(0, 'rgba(255,255,255,0.75)');
    bleed.addColorStop(0.2, 'rgba(120,255,220,0.35)');
    bleed.addColorStop(0.5, 'rgba(255,60,200,0.16)');
    bleed.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = bleed;
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,0.8)';
    g.fillRect(hit[0] + 70, 0, 26, h);
    g.fillStyle = 'rgba(80,255,160,0.5)';
    g.fillRect(hit[0] + 96, 0, 4, h);
    g.strokeStyle = 'rgba(240,244,255,0.92)';
    g.lineCap = 'round';
    for (let a = 0; a < 17; a++) {
      let [x, y] = hit;
      const ang = (a / 17) * Math.PI * 2 + 0.2;
      let lw = 3;
      for (let seg = 0; seg < 7; seg++) {
        g.lineWidth = lw;
        g.beginPath();
        g.moveTo(x, y);
        x += Math.cos(ang + Math.sin(seg * 3 + a) * 0.4) * (26 + seg * 13);
        y += Math.sin(ang + Math.cos(seg * 2 + a) * 0.4) * (26 + seg * 13);
        g.lineTo(x, y);
        g.stroke();
        lw = Math.max(0.7, lw - 0.4);
        if (r() < 0.35) {
          g.lineWidth = 0.8;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + (r() - 0.5) * 70, y + (r() - 0.5) * 70);
          g.stroke();
        }
      }
    }
    g.lineWidth = 1.3;
    for (const rad of [18, 44, 82, 130]) {
      g.beginPath();
      for (let a = 0; a <= 17; a++) {
        const t = (a / 17) * Math.PI * 2 + 0.2;
        const k = rad * (0.9 + r() * 0.2);
        if (a) g.lineTo(hit[0] + Math.cos(t) * k, hit[1] + Math.sin(t) * k);
        else g.moveTo(hit[0] + Math.cos(t) * k, hit[1] + Math.sin(t) * k);
      }
      g.stroke();
    }
  });
  b.add(rbox(W, H, 0.04, 0.012), shell, { at: [0, Y, 0] });
  b.add(rbox(W * 0.62, H * 0.6, 0.05, 0.02), matte, { at: [0, Y - 0.02, -0.035] });
  b.add(new THREE.PlaneGeometry(W - 0.03, H - 0.035), new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.25, emissive: 0xffffff, emissiveMap: picture, emissiveIntensity: 0.95 }), { at: [0, Y + 0.004, 0.0205] });
  // the standby light, a neck and a foot of dark glass, the lead away behind
  b.add(new THREE.SphereGeometry(0.006, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3020, toneMapped: false }), { at: [W / 2 - 0.05, Y - H / 2 + 0.01, 0.021] });
  b.add(rbox(0.09, 0.14, 0.035, 0.008), matte, { at: [0, 0.075, -0.03] });
  b.add(rbox(0.44, 0.014, 0.22, 0.006), shell, { at: [0, 0.007, -0.02] });
  b.add(tube([[0.12, Y - 0.1, -0.06], [0.16, 0.12, -0.14], [0.2, 0.012, -0.2], [0.36, 0.012, -0.24], [0.5, 0.012, -0.16]], 0.007, { radial: 5 }), matte);
  // the remote, left in front of it
  const keys = paint(64, 224, (g, w, h) => {
    g.fillStyle = '#1b1b1e';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#d0342c';
    g.beginPath();
    g.arc(15, 16, 7, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#8a8d94';
    for (let y = 0; y < 6; y++) for (let x = 0; x < 3; x++) g.fillRect(9 + x * 17, 78 + y * 22, 12, 12);
    g.beginPath();
    g.arc(w / 2, 48, 18, 0, Math.PI * 2);
    g.fill();
  });
  b.add(rbox(0.052, 0.016, 0.18, 0.007), matte, { at: [0.26, 0.008, 0.3], rot: [0, 0.5, 0] });
  b.add(new THREE.PlaneGeometry(0.046, 0.172), std(0xffffff, { map: keys, roughness: 0.6 }), { at: [0.26, 0.0165, 0.3], rot: [-Math.PI / 2, 0, 0.5] });
  return b.build();
}
