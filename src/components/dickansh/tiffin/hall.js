// The Tiffin Room's hall dressed as a tiffin centre's is at service (./house.js
// builds the room; this fills its walls): on the wall between, either side of
// the pass, under the menu boards, the water purifier with its tap and a
// tumbler under it, a framed picture of the house's deity under a marigold
// garland with a brass lamp lit on its little shelf, a steel shelf of stacked
// plates and tumblers ready for the pass, the year's calendar from the
// rice merchant and the switchboard with its fan regulator; and on the cash
// counter the bills' spike. Everything on a wall, so the walk is as it was
// (./plan.js tiffinSolids), and all on the house's kit: still, so one draw a
// material, the painted faces a texture each.
//
// dressHall(k, { F, MID, t, steel, low }) → [textures to let go of]

import * as THREE from 'three';
import { paint } from '../herokit';
import { garland, lamp } from '../housekit';
import { TIFFIN } from './plan';

const TAU = Math.PI * 2;

// the deity's picture: a painted print in a gilt frame's mount, a figure under a halo, lotuses at its foot
function deity(g, w, h) {
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#1e3d7a');
  sky.addColorStop(1, '#5a86c8');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  const halo = g.createRadialGradient(w / 2, h * 0.32, 4, w / 2, h * 0.32, w * 0.36);
  halo.addColorStop(0, '#fff6c8');
  halo.addColorStop(0.5, 'rgba(255,214,90,0.8)');
  halo.addColorStop(1, 'rgba(255,214,90,0)');
  g.fillStyle = halo;
  g.fillRect(0, 0, w, h);
  // (the figure: a robe of red and gold, a crown, the hands raised in blessing)
  g.fillStyle = '#b8122a';
  g.beginPath();
  g.moveTo(w * 0.3, h * 0.88);
  g.quadraticCurveTo(w * 0.5, h * 0.36, w * 0.7, h * 0.88);
  g.fill();
  g.fillStyle = '#e8b13a';
  g.fillRect(w * 0.47, h * 0.45, w * 0.06, h * 0.43);
  g.fillStyle = '#3d5fa8';
  g.beginPath();
  g.arc(w / 2, h * 0.33, w * 0.09, 0, TAU);
  g.fill();
  g.fillStyle = '#ffd34a';
  g.beginPath();
  g.moveTo(w * 0.41, h * 0.27);
  g.lineTo(w * 0.5, h * 0.14);
  g.lineTo(w * 0.59, h * 0.27);
  g.fill();
  g.fillStyle = '#f2c9a0';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(w / 2 + s * w * 0.16, h * 0.52, w * 0.035, h * 0.05, 0, 0, TAU);
    g.fill();
  }
  // (lotuses along its foot)
  g.fillStyle = '#f39ab5';
  for (let i = 0; i < 5; i++) {
    g.beginPath();
    g.ellipse(w * (0.16 + i * 0.17), h * 0.93, w * 0.07, h * 0.035, 0, 0, TAU);
    g.fill();
  }
  // (the mount: cream, a gold line inside it)
  g.strokeStyle = '#f6ecd2';
  g.lineWidth = w * 0.06;
  g.strokeRect(0, 0, w, h);
  g.strokeStyle = '#c9952e';
  g.lineWidth = 3;
  g.strokeRect(w * 0.05, w * 0.05, w * 0.9, h - w * 0.1);
}

// the calendar: a merchant's, a picture of paddy fields over the month's grid, the shop's name in red
function calendar(g, w, h) {
  g.fillStyle = '#fbf7ec';
  g.fillRect(0, 0, w, h);
  const field = g.createLinearGradient(0, h * 0.06, 0, h * 0.46);
  field.addColorStop(0, '#9fd0f0');
  field.addColorStop(0.45, '#cfe8f4');
  field.addColorStop(0.46, '#6aa83a');
  field.addColorStop(1, '#3e7a22');
  g.fillStyle = field;
  g.fillRect(w * 0.06, h * 0.06, w * 0.88, h * 0.4);
  g.strokeStyle = 'rgba(30,70,15,0.5)';
  g.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    g.beginPath();
    g.moveTo(w * 0.06, h * (0.3 + i * 0.02));
    g.lineTo(w * 0.94, h * (0.27 + i * 0.024));
    g.stroke();
  }
  g.fillStyle = '#c4122b';
  g.font = `700 ${Math.round(w * 0.075)}px Georgia, serif`;
  g.textAlign = 'center';
  g.fillText('SRI LAKSHMI RICE TRADERS', w / 2, h * 0.53);
  g.fillStyle = '#1f6f5c';
  g.font = `700 ${Math.round(w * 0.09)}px Georgia, serif`;
  g.fillText('DECEMBER 2026', w / 2, h * 0.61);
  g.font = `600 ${Math.round(w * 0.05)}px Georgia, serif`;
  for (let r = 0; r < 5; r++)
    for (let c = 0; c < 7; c++) {
      const day = r * 7 + c - 1;
      if (day < 1 || day > 31) continue;
      g.fillStyle = c === 0 ? '#c4122b' : '#2a2a2a';
      g.fillText(String(day), w * (0.14 + c * 0.12), h * (0.7 + r * 0.06));
    }
  // (the hook's hole and the pin at the top)
  g.fillStyle = '#8a8a8a';
  g.beginPath();
  g.arc(w / 2, h * 0.025, w * 0.015, 0, TAU);
  g.fill();
}

// the switchboard's face: a white plate, a row of rockers, the regulator's dial and its numbers
function switches(g, w, h) {
  g.fillStyle = '#f4f2ec';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#d6d2c8';
  g.lineWidth = 4;
  g.strokeRect(2, 2, w - 4, h - 4);
  for (let i = 0; i < 5; i++) {
    const x = w * (0.07 + i * 0.12);
    g.fillStyle = '#e6e2d8';
    g.fillRect(x, h * 0.22, w * 0.09, h * 0.56);
    g.fillStyle = i % 2 ? '#c4122b' : '#2a2a2a';
    g.fillRect(x + w * 0.035, h * 0.3, w * 0.02, h * 0.08);
  }
  g.fillStyle = '#e6e2d8';
  g.beginPath();
  g.arc(w * 0.82, h / 2, h * 0.32, 0, TAU);
  g.fill();
  g.fillStyle = '#555';
  g.font = `700 ${Math.round(h * 0.13)}px sans-serif`;
  g.textAlign = 'center';
  for (let i = 1; i <= 5; i++) {
    const a = Math.PI * (0.8 + i * 0.28);
    g.fillText(String(i), w * 0.82 + Math.cos(a) * h * 0.4, h / 2 + Math.sin(a) * h * 0.4 + h * 0.04);
  }
}

export function dressHall(k, { F, MID, t, steel, low = false }) {
  const own = [];
  const face = MID - t - 0.02; // (the hall's face of the wall between: its tiles' and its paint's lining, 2 cm proud of the plaster)
  const at = (x, y, z) => [face - x, F + y, z];
  // a painted face on the wall, w × h, its picture drawn by `draw`, standing `off` out from it
  const painted = (name, draw, px, [w, h], y, z, off = 0.012) => {
    const tex = paint(px, Math.round((px * h) / w), draw);
    own.push(tex);
    const m = k.mat(`tf-hall-${name}`, { map: tex, roughness: 0.75 });
    const plane = new THREE.PlaneGeometry(w, h);
    own.push(plane);
    k.addGeo(plane, m, { p: at(off, y, z), r: [0, -Math.PI / 2, 0] });
    return m;
  };
  const white = k.mat('tf-hall-white', { color: 0xf2f0ea, roughness: 0.35 });
  const blue = k.mat('tf-hall-blue', { color: 0x1d5fae, roughness: 0.3 });
  const black = k.mat('tf-hall-black', { color: 0x1c1c1e, roughness: 0.5 });
  const gilt = k.mat('tf-hall-gilt', { color: 0xc9952e, metalness: 1, roughness: 0.4 });
  const box = (m, x0, x1, y0, y1, z0, z1) => k.add('box', m, { p: at((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), s: [x1 - x0, y1 - y0, z1 - z0] });
  const seg = low ? 12 : 16; // (small and seen from across the hall: sixteen sides round)
  const lathe = (pts) => {
    const g = new THREE.LatheGeometry(
      pts.map(([r, y]) => new THREE.Vector2(r, y)),
      seg,
    );
    own.push(g);
    return g;
  };
  const [p0, p1] = TIFFIN.pass;
  const tumbler = lathe([[0, 0], [0.028, 0], [0.031, 0.004], [0.035, 0.1], [0.037, 0.104], [0.034, 0.104], [0.032, 0.1], [0.028, 0.006], [0, 0.006]]);

  // ── right of the pass: the water purifier, its tap, a tumbler on the drip tray ──
  {
    const z = p0 - 2.0;
    box(white, 0, 0.16, 1.32, 1.8, z - 0.16, z + 0.16);
    box(blue, 0.16, 0.168, 1.62, 1.76, z - 0.12, z + 0.12); // (its panel)
    k.add('sphere', k.glow('tf-hall-led', 0x5aff8a, 1.4), { p: at(0.17, 1.66, z + 0.08), s: 0.008 });
    k.add('cyl', steel, { p: at(0.13, 1.28, z), s: [0.014, 0.08, 0.014] }); // (the tap)
    k.add('cyl', steel, { p: at(0.13, 1.24, z), r: [0, 0, Math.PI / 2], s: [0.012, 0.05, 0.012] });
    box(steel, 0.02, 0.22, 1.02, 1.03, z - 0.12, z + 0.12); // (the drip tray, on its bracket)
    k.addGeo(tumbler, steel, { p: at(0.12, 1.03, z) });
  }

  // ── right of the pass, nearer it: the deity's picture, its garland, the lamp on its shelf ──
  {
    const z = p0 - 0.95;
    const [w, h] = [0.46, 0.58];
    box(gilt, 0, 0.03, 1.56, 1.56 + h + 0.06, z - w / 2 - 0.03, z + w / 2 + 0.03); // (the frame)
    painted('deity', deity, 512, [w, h], 1.59 + h / 2, z, 0.032);
    // (a fresh marigold garland draped from the frame's top corners: one string, one draw)
    const top = F + 1.62 + h;
    garland(k, new THREE.Vector3(face - 0.05, top, z - w / 2), new THREE.Vector3(face - 0.05, top, z + w / 2), 0.28);
    // (its shelf, and the brass lamp lit on it)
    box(steel, 0, 0.14, 1.46, 1.475, z - 0.16, z + 0.16);
    const [lx, , lz] = at(0.08, 0, z);
    lamp(k, lx, lz, 0.18, F + 1.475);
  }

  // ── left of the pass: the steel shelf of plates, stacked, and tumblers in a row ──
  {
    const z0 = p1 + 0.3;
    const z1 = p1 + 1.35;
    box(steel, 0, 0.3, 1.3, 1.32, z0, z1);
    for (const z of [z0 + 0.12, z1 - 0.12]) box(steel, 0, 0.24, 1.14, 1.3, z - 0.01, z + 0.01); // (its brackets)
    const plate = lathe([[0, 0], [0.11, 0], [0.13, 0.012], [0.136, 0.016], [0.13, 0.016], [0.11, 0.004], [0, 0.004]]);
    for (const [dz, n] of [
      [0.2, 11],
      [0.48, 8],
    ])
      for (let i = 0; i < n; i++) k.addGeo(plate, steel, { p: at(0.15, 1.32 + i * 0.0105, z0 + dz) });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) k.addGeo(tumbler, steel, { p: at(0.08 + j * 0.09, 1.32, z0 + 0.72 + i * 0.085) });
  }

  // ── left of the pass, past the shelf: the calendar on its nail, the switchboard under it ──
  {
    const z = p1 + 1.95;
    painted('calendar', calendar, 512, [0.36, 0.52], 1.86, z, 0.006);
    box(white, 0, 0.022, 1.26, 1.4, z - 0.17, z + 0.17); // (the switchboard's box)
    painted('switches', switches, 512, [0.32, 0.12], 1.33, z, 0.024);
    box(black, 0.022, 0.04, 1.31, 1.35, z + 0.11, z + 0.13); // (the regulator's knob)
  }

  // ── on the cash counter: the bills' spike, a few bills on it ──
  {
    const [x0, , z0] = TIFFIN.counter;
    const top = F + 1.06;
    k.addGeo(lathe([[0, 0], [0.045, 0], [0.045, 0.01], [0.006, 0.014], [0.004, 0.17], [0, 0.18]]), steel, { p: [x0 + 2.0, top, z0 + 0.42] });
    const slip = k.mat('tf-hall-slip', { color: 0xf8f4e4, roughness: 0.9, side: THREE.DoubleSide });
    for (let i = 0; i < 5; i++) k.add('box', slip, { p: [x0 + 2.0, top + 0.03 + i * 0.016, z0 + 0.42], r: [0, i * 0.9, (i % 2 ? 1 : -1) * 0.06], s: [0.08, 0.002, 0.11] });
  }

  return own;
}
