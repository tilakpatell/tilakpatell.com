// The towel area as a roadside stall: bamboo for the washing lines' poles,
// a plank bench under a striped tarpaulin on four canes, a price tag pegged
// by every towel and a slate of the day's prices, a cane basket, a tailor's
// treadle machine with its stool (hems done while you wait), and the street
// lamp the whole of it is lit by. Where each stands is ./stations.js's.
//
// buildStall({ b, weave, keep }) → { group, ready, lampAt, tagAt(x, y, z, k) }:
//   its bamboo, timber, iron and brass go on the bench `b` (./craft.js);
//   tagAt() pegs a price to a line (before `finish()` is called)

import * as THREE from 'three';
import { budget } from '../../lib/device';
import { anisoFor } from './filtering';
import { bamboo, box, cyl, lathe, rbox, rod, sheet, stood, tube, turned, weld } from './craft';
import { HAND, SANS, cards, write } from './cards';
import { WORDS } from './signs';
import { STALL, awningPoles } from './stations';
import { standModel } from './terrace';
import { rng } from './textures';

const CANE = 0xb89a56;
const PRICES = ['₹40', '₹60', '₹80', '₹120'];

function stallCards(keep) {
  const tag = (price, i) => ({
    name: `tag${i}`,
    w: 96,
    h: 128,
    paint(g, w, h) {
      g.fillStyle = i % 2 ? '#fff3b0' : '#f6f1e6';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#b3122e';
      g.lineWidth = 4;
      g.strokeRect(5, 5, w - 10, h - 10);
      // (the hole its string goes through)
      g.fillStyle = '#3a2408';
      g.beginPath();
      g.arc(w / 2, 18, 5, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#b3122e';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `700 ${price.length > 3 ? 38 : 46}px ${HAND}`;
      g.fillText(price, w / 2, 76);
    },
  });
  return cards(
    [
      {
        name: 'slate',
        w: 480,
        h: 280,
        paint(g, w, h) {
          g.fillStyle = '#20231f';
          g.fillRect(0, 0, w, h);
          g.strokeStyle = '#8a5a34';
          g.lineWidth = 14;
          g.strokeRect(7, 7, w - 14, h - 14);
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillStyle = '#f4efe0';
          write(g, WORDS.towels, w / 2, 62, { size: 50, max: w - 70, family: HAND });
          g.font = `400 34px ${HAND}`;
          g.fillStyle = '#ffe27a';
          g.fillText('₹40 onwards · fixed price', w / 2, 130, w - 60);
          g.fillStyle = '#f4efe0';
          g.fillText('hemming ₹10 · while you wait', w / 2, 184, w - 60);
          g.fillStyle = '#ff9a8a';
          g.font = `400 28px ${HAND}`;
          g.fillText('the red one is not for sale', w / 2, 236, w - 60);
        },
      },
      ...PRICES.map(tag),
      {
        // a tailor's tape, its inches
        name: 'tape',
        w: 512,
        h: 24,
        paint(g, w, h) {
          g.fillStyle = '#ffd84a';
          g.fillRect(0, 0, w, h);
          g.fillStyle = '#1b1b1b';
          g.font = `700 13px ${SANS}`;
          g.textBaseline = 'middle';
          for (let k = 0; k < 32; k++) {
            g.fillRect(k * 16, 0, k % 4 ? 1 : 2, k % 4 ? 8 : 14);
            if (k % 4 === 0) g.fillText(String(k / 4 + 1), k * 16 + 4, 17);
          }
        },
      },
    ],
    { width: 1024, keep },
  );
}

// the tarpaulin's stripes: blue and white, a hand wide each, weathered
function stripes() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const r = rng(61);
  g.fillStyle = '#e9e6dc';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#2a5fa8';
  g.fillRect(0, 0, 64, 128);
  for (let k = 0; k < 900; k++) {
    g.fillStyle = `rgba(${r() < 0.5 ? '40,30,20' : '255,255,255'},${0.03 + r() * 0.08})`;
    g.fillRect(r() * 128, r() * 128, 1 + r() * 2, 4 + r() * 18);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = anisoFor('any');
  return t;
}

export function buildStall({ b, weave = null, keep }) {
  const group = new THREE.Group();
  const r = rng(173);
  const sheetOf = stallCards(keep);
  const quads = [];

  // the lines' poles: bamboo, a short cross-piece lashed at the top of each
  for (const [x, z, y] of STALL.lines)
    for (const s of [-1, 1]) {
      b.add('wood', CANE, bamboo([s * x, 0, z], [s * x + s * 0.06, y + 0.4, z], 0.075));
      b.add('wood', 0xa98a48, bamboo([s * x, y + 0.08, z - 0.32], [s * x, y + 0.1, z + 0.32], 0.04, 0.3));
      b.add('paint', 0xd8cdb4, new THREE.TorusGeometry(0.085, 0.016, 5, 10).rotateX(Math.PI / 2).translate(s * x + s * 0.01, y + 0.02, z));
      // (and a guy rope to a peg in the floor)
      b.add('paint', 0xd8cdb4, rod([s * x, y + 0.2, z], [s * (x + 0.9), 0, z - 0.5], 0.01, 4));
    }

  // the bench: planks on trestles, a shelf under for the stock still in its paper
  const B = STALL.bench;
  stood(b, B, () => {
    for (let k = 0; k < 4; k++) b.add('wood', k % 2 ? 0x7a4a26 : 0x6a3a1c, box(B.w, 0.06, B.d / 4 - 0.012, 0, B.top - 0.03, (k - 1.5) * (B.d / 4)));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) b.add('wood', 0x4a2812, rod([sx * (B.w / 2 - 0.12), 0, sz * (B.d / 2 - 0.02)], [sx * (B.w / 2 - 0.16), B.top - 0.06, sz * (B.d / 2 - 0.16)], 0.045, 6));
      b.add('wood', 0x4a2812, box(0.07, 0.08, B.d - 0.3, sx * (B.w / 2 - 0.15), B.top - 0.14, 0), box(0.06, 0.07, B.d - 0.14, sx * (B.w / 2 - 0.13), 0.3, 0));
    }
    b.add('wood', 0x5a3418, box(B.w - 0.3, 0.035, B.d - 0.36, 0, 0.34, 0));
    // (bundles tied in brown paper and string)
    for (let k = 0; k < 4; k++) {
      const [px, pw] = [-1.05 + k * 0.72 + (r() - 0.5) * 0.1, 0.5 + r() * 0.12];
      b.add('paint', k % 2 ? 0xb8925a : 0xa98450, rbox(pw, 0.2 + r() * 0.08, 0.62, px, 0.47, (r() - 0.5) * 0.06, 0.035, 1));
      b.add('paint', 0xf1ece0, box(pw + 0.012, 0.01, 0.012, px, 0.585, 0), box(0.012, 0.01, 0.64, px, 0.585, 0));
    }
  });

  // the awning: four canes, a frame of thinner ones, the tarpaulin sagging
  // between them, and a flap along its front
  const A = STALL.awning;
  const high = (z) => A.back + ((A.front - A.back) * (z - A.z0)) / (A.z1 - A.z0);
  for (const p of awningPoles()) b.add('wood', CANE, bamboo([p.x, 0, p.z], [p.x, high(p.z) + 0.18, p.z], 0.065));
  for (const z of [A.z0, A.z1]) b.add('wood', 0xa98a48, bamboo([A.x0 - 0.25, high(z) + 0.03, z], [A.x1 + 0.25, high(z) + 0.05, z], 0.045));
  for (const x of [A.x0, A.x1]) b.add('wood', 0xa98a48, bamboo([x, high(A.z0 - 0.2) + 0.08, A.z0 - 0.2], [x, high(A.z1 + 0.2) + 0.08, A.z1 + 0.2], 0.04));
  const tarp = [];
  const over = 0.3; // the cloth past the canes, each side
  tarp.push(
    sheet(
      16,
      8,
      (u, v) => {
        const x = A.x0 - over + u * (A.x1 - A.x0 + 2 * over);
        const z = A.z0 - over + v * (A.z1 - A.z0 + 2 * over);
        // (hung from its edges: lowest in the middle, where the rain sits)
        const sag = 0.2 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v) + 0.015 * Math.sin(u * 23) * Math.sin(v * 11);
        return [x, high(z) + 0.12 - sag, z, 0.8 + 0.2 * Math.sin(Math.PI * v)];
      },
      { uv: [7, 2] },
    ),
  );
  tarp.push(
    sheet(
      28,
      2,
      (u, v) => {
        const x = A.x0 - over + u * (A.x1 - A.x0 + 2 * over);
        // (scalloped: longer between each pair of ties)
        const drop = 0.2 + 0.1 * Math.abs(Math.sin(u * 7 * Math.PI));
        return [x, high(A.z1 + over) + 0.12 - v * drop, A.z1 + over + 0.02 * Math.sin(u * 40) * v, 0.9 - 0.25 * v];
      },
      { uv: [7, 0.3] },
    ),
  );
  const striped = keep(stripes());
  const tarpMesh = new THREE.Mesh(keep(weld(tarp)), keep(new THREE.MeshStandardMaterial({ map: striped, vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, normalMap: weave, normalScale: new THREE.Vector2(0.3, 0.3) })));
  group.add(tarpMesh);
  // the slate, hung from the awning's front cane on two strings
  const slateAt = [(A.x0 + A.x1) / 2, high(A.z1) - 0.5, A.z1 + 0.06];
  quads.push(sheetOf.quad('slate', 1.3).translate(...slateAt));
  b.add('wood', 0x3e2614, box(1.34, 0.8, 0.03, slateAt[0], slateAt[1], slateAt[2] - 0.02));
  for (const s of [-1, 1]) b.add('paint', 0xd8cdb4, rod([slateAt[0] + s * 0.55, slateAt[1] + 0.38, slateAt[2] - 0.02], [slateAt[0] + s * 0.55, high(A.z1) + 0.04, A.z1], 0.008, 4));

  // the basket: cane, woven round its ribs, a rim bound on
  const K = STALL.basket;
  b.add('wood', 0x9a6a34, lathe([[0.46, 0], [0.48, 0.04], [0.56, 0.4], [0.62, 0.7], [0.58, 0.7], [0.52, 0.4], [0.44, 0.06], [0, 0.06]], K.x, 0, K.z, 20));
  for (let k = 0; k < 7; k++) b.add('wood', k % 2 ? 0x8a5c2c : 0xab7a40, new THREE.TorusGeometry(0.49 + k * 0.02, 0.022, 5, 22).rotateX(Math.PI / 2).translate(K.x, 0.1 + k * 0.09, K.z));
  b.add('wood', 0x7a5026, new THREE.TorusGeometry(0.62, 0.035, 6, 24).rotateX(Math.PI / 2).translate(K.x, 0.71, K.z));

  // the tailor's corner: a treadle machine on its iron stand, and the stool
  const M = STALL.machine;
  // (above the low tier, a scan of one, CC Attribution: scripts/dickansh-terrace-models.mjs;
  // its long side along the table's)
  const real = budget().tier !== 'low';
  const machine = real ? standModel('/models/dickansh/terrace/sewing.glb', { height: 1.2, at: [M.x, 0, M.z], turn: Math.PI / 2, keep }).then((o) => o && group.add(o)) : null;
  if (!real) {
    stood(b, M, () => {
      b.add('wood', 0x6a3a1c, rbox(M.w, 0.045, M.d, 0, M.top - 0.022, 0, 0.012, 1));
      for (const s of [-1, 1]) {
        // (each side of the stand: two legs splayed, a brace between)
        b.add('iron', 0x1c1c1e, rod([s * 0.42, 0, -0.2], [s * 0.4, M.top - 0.05, -0.08], 0.018, 6), rod([s * 0.42, 0, 0.2], [s * 0.4, M.top - 0.05, 0.08], 0.018, 6), rod([s * 0.41, 0.3, -0.15], [s * 0.41, 0.3, 0.15], 0.014, 6), box(0.05, 0.02, 0.5, s * 0.42, 0.01, 0));
      }
      // the treadle, its rod up to the wheel, and the wheel
      b.add('iron', 0x1c1c1e, turned(box(0.5, 0.015, 0.3, 0, 0, 0), { rx: -0.16, at: [-0.02, 0.12, 0.04] }), rod([-0.41, 0.1, 0], [0.41, 0.1, 0], 0.012, 6));
      b.add('iron', 0x1c1c1e, new THREE.TorusGeometry(0.2, 0.016, 6, 22).rotateY(Math.PI / 2).translate(0.33, 0.42, 0), rod([0.33, 0.22, 0], [0.33, 0.62, 0], 0.008, 4), rod([0.33, 0.42, -0.2], [0.33, 0.42, 0.2], 0.008, 4), rod([0.31, 0.14, 0.1], [0.33, 0.36, 0.06], 0.008, 4));
      // the machine: its bed, the pillar, the arm, the head and its needle, the hand wheel
      b.add('paint', 0x0e0e10, rbox(0.56, 0.05, 0.22, -0.02, M.top + 0.025, 0, 0.02, 1), rbox(0.11, 0.26, 0.14, 0.2, M.top + 0.18, 0, 0.035, 1), rbox(0.5, 0.1, 0.11, -0.01, M.top + 0.3, 0, 0.04, 1), rbox(0.09, 0.2, 0.1, -0.24, M.top + 0.22, 0, 0.025, 1));
      b.add('iron', 0xcfd3d6, cyl(0.006, 0.006, 0.09, -0.24, M.top + 0.04, 0, 4), cyl(0.03, 0.03, 0.05, -0.02, M.top + 0.35, 0, 8));
      b.add('iron', 0xb9bdc0, new THREE.TorusGeometry(0.075, 0.014, 6, 16).rotateY(Math.PI / 2).translate(0.29, M.top + 0.3, 0));
      b.add('brass', 0xffffff, box(0.3, 0.012, 0.004, -0.02, M.top + 0.3, 0.057));
      // a reel of thread, chalk, and the scissors
      b.add('paint', 0xb3122e, cyl(0.022, 0.022, 0.05, -0.02, M.top + 0.4, 0, 8));
      b.add('paint', 0x3a7fd0, box(0.06, 0.012, 0.035, -0.36, M.top + 0.006, 0.16));
      b.add('iron', 0xcfd3d6, rod([0.3, M.top + 0.008, 0.12], [0.44, M.top + 0.008, 0.2], 0.006, 4), rod([0.3, M.top + 0.008, 0.2], [0.44, M.top + 0.008, 0.12], 0.006, 4));
    });
    // (the tape, over the table's edge)
    {
      const pts = [[-0.3, M.top + 0.004, 0.2], [0.1, M.top + 0.004, 0.24], [0.14, M.top - 0.02, 0.262], [0.15, M.top - 0.4, 0.264]];
      const tape = sheetOf.quad('tape', 1, 0.03);
      const pos = tape.attributes.position;
      // (a plane's four corners moved to the strip's: its two ends, a tape's width apart)
      for (let i = 0; i < pos.count; i++) {
        const end = pos.getX(i) > 0 ? pts[1] : pts[0];
        pos.setXYZ(i, end[0], end[1], end[2] + (pos.getY(i) > 0 ? -0.015 : 0.015));
      }
      quads.push(tape.translate(M.x, 0, M.z));
      const hang = sheetOf.quad('tape', 0.03, 0.4);
      quads.push(hang.translate(M.x + pts[3][0] - 0.03, M.top - 0.2, M.z + pts[3][2]));
    }
  }
  // (above the low tier, a turned wooden stool's scan: scripts/dickansh-terrace-models.mjs)
  const S = STALL.stool;
  const stool = !real ? null : standModel('/models/dickansh/terrace/roundstool.glb', { height: 0.52, at: [S.x, 0, S.z], turn: 0.5, keep }).then((o) => o && group.add(o));
  if (!stool) {
    b.add('wood', 0x6a4424, cyl(0.2, 0.2, 0.045, S.x, 0.47, S.z, 14));
    b.add('paint', 0xb3122e, lathe([[0.19, 0], [0.2, 0.03], [0.14, 0.06], [0, 0.065]], S.x, 0.515, S.z, 14));
    for (let k = 0; k < 4; k++) b.add('wood', 0x4a2e16, rod([S.x + Math.cos(k * 1.571 + 0.78) * 0.2, 0, S.z + Math.sin(k * 1.571 + 0.78) * 0.2], [S.x + Math.cos(k * 1.571 + 0.78) * 0.13, 0.47, S.z + Math.sin(k * 1.571 + 0.78) * 0.13], 0.022, 6));
    b.add('wood', 0x4a2e16, new THREE.TorusGeometry(0.16, 0.012, 5, 14).rotateX(Math.PI / 2).translate(S.x, 0.2, S.z));
  }

  // the street lamp: a painted pole, an arm out over the stall, the lantern
  // at its end (sodium: everything under it goes the colour of marigolds)
  const L = STALL.lamp;
  const to = Math.atan2(-L.z, -L.x); // its arm reaches toward the middle
  const [dx, dz] = [Math.cos(to), Math.sin(to)];
  b.add('iron', 0x4a5a52, cyl(0.07, 0.11, L.tall, L.x, 0, L.z, 10), cyl(0.16, 0.18, 0.5, L.x, 0, L.z, 10));
  b.add('iron', 0x4a5a52, tube([new THREE.Vector3(L.x, L.tall - 0.2, L.z), new THREE.Vector3(L.x + dx * 0.5, L.tall + 0.35, L.z + dz * 0.5), new THREE.Vector3(L.x + dx * L.reach * 0.7, L.tall + 0.5, L.z + dz * L.reach * 0.7), new THREE.Vector3(L.x + dx * L.reach, L.tall + 0.3, L.z + dz * L.reach)], 0.04, 6));
  const lampAt = [L.x + dx * L.reach, L.tall + 0.16, L.z + dz * L.reach];
  b.add('iron', 0x39473f, turned(lathe([[0.06, 0.2], [0.2, 0.14], [0.28, 0.04], [0.26, 0], [0.0, 0.0]], 0, 0, 0, 12), { at: [lampAt[0], lampAt[1], lampAt[2]] }));
  const glass = new THREE.Mesh(keep(new THREE.SphereGeometry(0.19, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1, 0.6, 1).translate(lampAt[0], lampAt[1] + 0.03, lampAt[2])), keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.7, 0.45), toneMapped: false })));
  group.add(glass);

  const paper = keep(new THREE.MeshStandardMaterial({ map: sheetOf.texture, roughness: 0.85, side: THREE.DoubleSide }));
  return {
    group,
    ready: Promise.all([sheetOf.ready, stool, machine]),
    lampAt,
    // a price on a string, pegged to the line at (x, y, z), turned a little
    tagAt(x, y, z, k) {
      const turn = (r() - 0.5) * 0.9;
      quads.push(turned(sheetOf.quad(`tag${k % PRICES.length}`, 0.2).translate(0, -0.3, 0), { ry: turn, rz: (r() - 0.5) * 0.2, at: [x, y, z] }));
      b.add('paint', 0xd8cdb4, rod([x, y - 0.18, z], [x, y, z], 0.005, 3));
    },
    finish() {
      group.add(new THREE.Mesh(keep(weld(quads)), paper));
    },
  };
}
