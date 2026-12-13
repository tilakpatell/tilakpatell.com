// What stands behind the picture hall's seats and hangs over them: the
// operator's booth with its projector (a lamphouse, a spool box over and
// under the head, the lens the beam comes out of), the ticket window with
// its grille and its queue rail, the board of today's shows, a light at the
// end of each row, and for first day, first show: paper streamers from the
// marquee to bamboo poles at the rope, and marigolds along the pelmet and the
// stage. Each stands where ./hall.js's plan says a walker is turned back.
//
// buildFoyer({ b, lens, marquee, keep }) → { group, ready, update(t) }: its
//   timber, iron, plaster and brass go on the bench `b` (./craft.js)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bamboo, box, cyl, lathe, rbox, rod, stood, tint, tube, turned, weld } from './craft';
import { HAND, SANS, cards, fit, write } from './cards';
import { BOOTH, ROWS, SHOWS, TICKETS } from './hall';
import { WORDS, catenary } from './signs';
import { rng } from './textures';
import { grain, lumpy } from '../../lib/three/grain';

const ENAMEL = 0x4f6258; // a projector's hammered green
const TIMES = [
  ['MORNING SHOW', '11:00'],
  ['MATINEE', '2:30'],
  ['FIRST SHOW', '6:30'],
  ['SECOND SHOW', '9:45'],
];
const RATES = [
  ['BALCONY', '₹50'],
  ['CHAIR', '₹30'],
  ['BENCH', '₹15'],
  ['FLOOR', '₹10'],
];
const PAPER = [0xff3b4e, 0xffd24a, 0x35c46a, 0x3aa0ff, 0xff7a1e, 0xf6f1e6, 0xe2578c];

// the hall's painted cards: the shows' board, the ticket window's name and its rates, the booth's notice
function hallCards(keep) {
  return cards(
    [
      {
        name: 'shows',
        w: 608,
        h: 480,
        paint(g, w, h) {
          g.fillStyle = '#10261c';
          g.fillRect(0, 0, w, h);
          g.strokeStyle = '#e8b44c';
          g.lineWidth = 6;
          g.strokeRect(10, 10, w - 20, h - 20);
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillStyle = '#ffd84a';
          write(g, { te: 'నేటి ఆటలు', en: 'TODAY’S SHOWS' }, w / 2, 62, { size: 60, max: w - 80, family: 'Cinzel, Georgia, serif' });
          g.fillStyle = '#e8b44c';
          g.fillRect(60, 106, w - 120, 3);
          TIMES.forEach(([name, time], i) => {
            const y = 158 + i * 62;
            g.textAlign = 'left';
            g.fillStyle = '#f4efe0';
            fit(g, name, 330, 36, 700, SANS);
            g.fillText(name, 54, y);
            g.textAlign = 'right';
            g.fillStyle = '#ffd84a';
            g.font = `700 44px ${SANS}`;
            g.fillText(time, w - 54, y);
          });
          g.textAlign = 'center';
          g.fillStyle = '#ff8a5a';
          write(g, WORDS.film, w / 2, 424, { size: 44, max: w - 90, family: 'Cinzel, Georgia, serif' });
        },
      },
      {
        name: 'tickets',
        w: 400,
        h: 128,
        paint(g, w, h) {
          g.fillStyle = '#143a8f';
          g.fillRect(0, 0, w, h);
          g.strokeStyle = '#ffd24a';
          g.lineWidth = 5;
          g.strokeRect(7, 7, w - 14, h - 14);
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillStyle = '#ffd84a';
          write(g, { te: 'టికెట్లు', en: 'TICKETS' }, w / 2, h / 2 + 2, { size: 76, max: w - 50, family: 'Cinzel, Georgia, serif' });
        },
      },
      {
        name: 'rates',
        w: 400,
        h: 344,
        paint(g, w, h) {
          g.fillStyle = '#f2e6c4';
          g.fillRect(0, 0, w, h);
          g.strokeStyle = '#7a1a1a';
          g.lineWidth = 5;
          g.strokeRect(8, 8, w - 16, h - 16);
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillStyle = '#7a1a1a';
          g.font = `700 40px ${SANS}`;
          g.fillText('RATES', w / 2, 46);
          RATES.forEach(([name, price], i) => {
            const y = 108 + i * 56;
            g.textAlign = 'left';
            g.fillStyle = '#2a1806';
            g.font = `700 34px ${SANS}`;
            g.fillText(name, 36, y);
            g.textAlign = 'right';
            g.fillStyle = '#a3101f';
            g.fillText(price, w - 36, y);
          });
        },
      },
      {
        name: 'booth',
        w: 400,
        h: 150,
        paint(g, w, h) {
          g.fillStyle = '#efe6cf';
          g.fillRect(0, 0, w, h);
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillStyle = '#a3101f';
          g.font = `700 44px ${SANS}`;
          g.fillText('PROJECTION', w / 2, 50);
          g.fillStyle = '#2a1806';
          g.font = `400 30px ${HAND}`;
          g.fillText('operator only · no smoking', w / 2, 108, w - 30);
        },
      },
    ],
    { width: 1024, keep },
  );
}

export function buildFoyer({ b, lens, marquee, keep }) {
  const group = new THREE.Group();
  const r = rng(211);
  const sheet = hallCards(keep);
  const quads = [];
  const card = (name, wide, at, turn = 0, tilt = 0) => quads.push(turned(sheet.quad(name, wide), { rx: tilt, ry: turn, at }));

  // the booth: a boarded platform, a half wall round the operator, the machine on its pedestal
  const P = 0.22; // the platform's top
  stood(b, BOOTH, () => {
    b.add('wood', 0x7a5232, box(2.6, P, 2.3, 0, P / 2, 0));
    b.add('wood', 0x5a3a20, box(2.6, 1.0, 0.07, 0, P + 0.5, 1.1), box(0.07, 1.0, 1.5, -1.265, P + 0.5, 0.36), box(0.07, 1.0, 1.5, 1.265, P + 0.5, 0.36));
    b.add('wood', 0x3e2614, box(2.7, 0.07, 0.13, 0, P + 1.03, 1.1), box(0.13, 0.07, 1.56, -1.265, P + 1.03, 0.36), box(0.13, 0.07, 1.56, 1.265, P + 1.03, 0.36));
    for (const [px, pz] of [[-1.265, 1.1], [1.265, 1.1], [-1.265, -0.38], [1.265, -0.38]]) b.add('wood', 0x3e2614, box(0.11, 1.12, 0.11, px, P + 0.56, pz));
    // the pedestal, bolted down
    const z0 = lens.z + 0.55 - BOOTH.z; // the machine's middle, in the booth's own metres
    b.add('iron', 0x2a2f2c, lathe([[0.36, 0], [0.36, 0.05], [0.2, 0.12], [0.13, 0.3], [0.11, 1.5], [0.16, 1.66], [0.22, 1.72], [0.22, 1.78]], 0, P, z0, 14));
    for (let k = 0; k < 4; k++) b.add('iron', 0x9aa0a0, cyl(0.025, 0.025, 0.03, Math.cos(k * 1.571 + 0.78) * 0.29, P + 0.05, z0 + Math.sin(k * 1.571 + 0.78) * 0.29, 6));
    // the head: the film's gate behind a door, and the lens out of its front
    const Y = lens.y;
    b.add('enamel', ENAMEL, rbox(0.5, 0.74, 0.62, 0, Y - 0.02, z0, 0.05));
    b.add('iron', 0x39473f, rbox(0.03, 0.56, 0.46, 0.262, Y - 0.02, z0, 0.012));
    b.add('paint', 0x0c0c0e, cyl(0.07, 0.07, 0.012, 0, 0, 0, 14).rotateZ(Math.PI / 2).translate(0.283, Y + 0.08, z0 - 0.06));
    b.add('iron', 0xc9cdd0, new THREE.SphereGeometry(0.022, 8, 6).translate(0.29, Y - 0.14, z0 + 0.16), new THREE.SphereGeometry(0.022, 8, 6).translate(0.29, Y - 0.2, z0 - 0.14));
    const along = (r0, r1, len, zc, seg = 18) => cyl(r1, r0, len, 0, 0, 0, seg).rotateX(Math.PI / 2).translate(0, Y, zc);
    const tip = lens.z - BOOTH.z;
    b.add('iron', 0x1a1c1e, along(0.1, 0.1, 0.3, tip + 0.02), along(0.13, 0.12, 0.09, tip));
    b.add('iron', 0xb9bdc0, along(0.105, 0.105, 0.03, tip + 0.13));
    // the lamphouse behind it, its flue, and the louvres its heat goes out by
    b.add('enamel', ENAMEL, rbox(0.56, 0.66, 0.78, 0, Y, z0 + 0.74, 0.07));
    b.add('iron', 0x2a2f2c, cyl(0.085, 0.1, 0.5, 0, Y + 0.33, z0 + 0.86, 12), cyl(0.13, 0.13, 0.03, 0, Y + 0.83, z0 + 0.86, 12));
    for (let k = 0; k < 5; k++) b.add('iron', 0x2a2f2c, box(0.02, 0.03, 0.5, 0.285, Y - 0.16 + k * 0.08, z0 + 0.74));
    // a spool box over the head and one under it, the film between them
    for (const [sy, sz] of [[Y + 0.72, z0 - 0.06], [Y - 0.7, z0 + 0.1]]) {
      const spool = (rad, wide, hex) => b.add('iron', hex, cyl(rad, rad, wide, 0, 0, 0, 24).rotateZ(Math.PI / 2).translate(wide / 2, sy, sz));
      spool(0.36, 0.13, 0x2c3331);
      spool(0.07, 0.17, 0xb9bdc0);
      b.add('iron', 0x8f9596, new THREE.TorusGeometry(0.35, 0.014, 6, 28).rotateY(Math.PI / 2).translate(0.068, sy, sz));
    }
    b.add('paint', 0x1a1210, box(0.035, 0.42, 0.012, 0.03, Y + 0.38, z0 - 0.2), box(0.035, 0.34, 0.012, 0.03, Y - 0.36, z0 - 0.12));
    // the operator's things: a stool, a stack of cans, a reel on the rewind bench
    b.add('wood', 0x6a4424, cyl(0.19, 0.19, 0.04, 0.82, P + 0.62, 0.2, 14));
    for (let k = 0; k < 3; k++) b.add('wood', 0x4a2e16, rod([0.82 + Math.cos(k * 2.09) * 0.17, P, 0.2 + Math.sin(k * 2.09) * 0.17], [0.82 + Math.cos(k * 2.09) * 0.1, P + 0.62, 0.2 + Math.sin(k * 2.09) * 0.1], 0.02, 6));
    for (let k = 0; k < 5; k++) b.add('iron', k % 2 ? 0xa9afb0 : 0x8d9394, cyl(0.2, 0.2, 0.05, -0.86 + (r() - 0.5) * 0.04, P + k * 0.052, 0.74 + (r() - 0.5) * 0.04, 20));
    b.add('wood', 0x6a4424, box(0.9, 0.05, 0.42, 0.72, P + 0.78, 0.82));
    for (const s of [-1, 1]) b.add('wood', 0x4a2e16, box(0.05, 0.78, 0.38, 0.72 + s * 0.4, P + 0.39, 0.82));
    b.add('iron', 0x2c3331, cyl(0.2, 0.2, 0.03, 0, 0, 0, 20).rotateX(Math.PI / 2).translate(0.5, P + 1.04, 0.82), rod([0.5, P + 0.8, 0.84], [0.5, P + 1.04, 0.84], 0.015, 6));
  });
  card('booth', 1.0, [BOOTH.x, P + 0.62, BOOTH.z + 1.14]);

  // the ticket window: a plastered kiosk, the dado painted, a grille over its
  // arch, a sill worn by elbows, a tin roof, and a rail to queue along
  stood(b, TICKETS, () => {
    const W = 1.7;
    const D = 1.4;
    const H = 2.55;
    b.add('cement', 0xe6d6ac, box(W, H - 0.95, D, 0, 0.95 + (H - 0.95) / 2, 0));
    b.add('cement', 0x7a1a1a, box(W + 0.03, 0.95, D + 0.03, 0, 0.475, 0));
    b.add('cement', 0xd9c89c, box(W + 0.14, 0.09, D + 0.14, 0, H + 0.02, 0));
    // the window: the dark inside, a lamp's worth of light in it, bars and the arch over them
    b.add('paint', 0x120c08, box(0.84, 0.82, 0.03, 0, 1.6, D / 2 + 0.004));
    for (let k = 0; k < 6; k++) b.add('iron', 0x1c1c1e, cyl(0.014, 0.014, 0.82, -0.35 + k * 0.14, 1.19, D / 2 + 0.03, 6));
    b.add('iron', 0x1c1c1e, box(0.9, 0.035, 0.035, 0, 1.6, D / 2 + 0.03), new THREE.TorusGeometry(0.42, 0.022, 6, 16, Math.PI).translate(0, 2.01, D / 2 + 0.03));
    b.add('wood', 0x6a4424, box(1.04, 0.06, 0.3, 0, 1.17, D / 2 + 0.12), box(0.06, 0.18, 0.2, -0.42, 1.06, D / 2 + 0.1), box(0.06, 0.18, 0.2, 0.42, 1.06, D / 2 + 0.1));
    // (the hole the money and the tickets cross by)
    b.add('paint', 0x050404, box(0.3, 0.09, 0.02, 0, 1.25, D / 2 + 0.022));
    // the roof: tin, tipped to the front, on two rafters
    const tin = box(W + 0.5, 0.03, D + 0.75, 0, 0, 0);
    b.add('iron', 0x5f6a6e, turned(tin, { rx: 0.2, at: [0, H + 0.26, 0.16] }));
    for (const s of [-1, 1]) b.add('wood', 0x4a2e16, turned(box(0.07, 0.09, D + 0.6, 0, 0, 0), { rx: 0.2, at: [s * 0.7, H + 0.2, 0.14] }));
    // the queue's rail
    for (const s of [-1, 1]) {
      b.add('iron', 0x8f9aa0, rod([s * 0.62, 1.0, D / 2 + 0.06], [s * 0.62, 1.0, D / 2 + 1.5], 0.025, 8), rod([s * 0.62, 0, D / 2 + 1.5], [s * 0.62, 1.0, D / 2 + 1.5], 0.025, 8), rod([s * 0.62, 0, D / 2 + 0.75], [s * 0.62, 1.0, D / 2 + 0.75], 0.025, 8));
    }
  });
  {
    const c = Math.cos(TICKETS.turn);
    const s = Math.sin(TICKETS.turn);
    const front = (x, y, out) => [TICKETS.x + x * c + (0.7 + out) * s, y, TICKETS.z - x * s + (0.7 + out) * c];
    card('tickets', 1.3, front(0, 2.3, 0.012), TICKETS.turn);
    card('rates', 0.5, front(-0.56, 0.52, 0.03), TICKETS.turn);
  }

  // the board of today's shows: framed, on two posts, a lamp shade over it
  stood(b, SHOWS, () => {
    b.add('wood', 0x3e2614, box(2.06, 1.66, 0.07, 0, 1.78, -0.03));
    for (const s of [-1, 1]) b.add('wood', 0x5a3a20, box(0.09, 2.75, 0.09, s * 0.98, 1.375, -0.06));
    b.add('wood', 0x3e2614, box(2.3, 0.06, 0.34, 0, 2.72, 0.04));
    b.add('brass', 0xffffff, cyl(0.09, 0.02, 0.1, 0, 2.6, 0.12, 10));
  });
  card('shows', 1.9, [SHOWS.x + Math.sin(SHOWS.turn) * 0.012, 1.78, SHOWS.z + Math.cos(SHOWS.turn) * 0.012], SHOWS.turn);

  const boards = new THREE.Mesh(keep(mergeGeometries(quads)), keep(new THREE.MeshStandardMaterial({ map: sheet.texture, roughness: 0.75, emissive: 0xffffff, emissiveMap: sheet.texture, emissiveIntensity: 0.3 })));
  quads.forEach((g) => g.dispose());
  group.add(boards);

  // a light at each end of each row, low on the last standard, and the lamps
  // in the ticket window and over the shows' board
  const glows = [];
  for (const z of ROWS) for (const s of [-1, 1]) glows.push(box(0.03, 0.07, 0.24, s * 4.9, 0.24, z + 0.06));
  {
    const c = Math.cos(TICKETS.turn);
    const s = Math.sin(TICKETS.turn);
    glows.push(new THREE.SphereGeometry(0.05, 8, 6).translate(TICKETS.x + 0.3 * c + 0.6 * s, 1.88, TICKETS.z - 0.3 * s + 0.6 * c));
    glows.push(new THREE.SphereGeometry(0.045, 8, 6).translate(SHOWS.x + Math.sin(SHOWS.turn) * 0.12, 2.57, SHOWS.z + Math.cos(SHOWS.turn) * 0.12));
  }
  const lit = new THREE.Mesh(keep(weld(glows)), keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.5, 0.5), toneMapped: false })));
  group.add(lit);

  // first day, first show: paper flags on strings from the marquee out to
  // bamboo poles at the rope, each flag hung at its own slant
  const paper = [];
  const top = marquee.y + marquee.h / 2 + 0.15;
  const POLES = [[9.95, 4.55, 6.9], [10.9, -0.9, 6.0]];
  for (const s of [-1, 1])
    for (const [px, pz, ph] of POLES) {
      b.add('wood', 0xb89a56, bamboo([s * px, 0, pz], [s * px, ph + 0.2, pz], 0.06));
      const line = catenary(new THREE.Vector3(s * (marquee.w / 2 + 0.1), top, marquee.z), new THREE.Vector3(s * px, ph, pz), 1.5, 36);
      paper.push(tint(tube(line, 0.008, 3, 2.5), 0xd8cdb4));
      const dir = line[36].clone().sub(line[0]).setY(0).normalize();
      for (let i = 1; i < 36; i++) {
        const flag = new THREE.BufferGeometry();
        const w = 0.15;
        const drop = 0.34 + r() * 0.08;
        const sway = (r() - 0.5) * 0.16;
        // (a triangle, its point down and a little out of the string's line)
        flag.setAttribute('position', new THREE.Float32BufferAttribute([-dir.x * w, 0, -dir.z * w, dir.x * w, 0, dir.z * w, -dir.z * sway, -drop, dir.x * sway], 3));
        flag.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 0.5, 0], 2));
        flag.computeVertexNormals();
        paper.push(tint(flag.translate(line[i].x, line[i].y - 0.01, line[i].z), PAPER[(i * 3 + Math.floor(r() * 3)) % PAPER.length]));
      }
    }
  const flags = new THREE.Mesh(keep(weld(paper)), keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, emissive: 0x201810 })));
  group.add(flags);

  // marigolds: swags under the pelmet, a run along the stage's lip, and a
  // string over the ticket window
  const runs = [];
  for (let k = 0; k < 7; k++) runs.push(catenary(new THREE.Vector3(-7.7 + k * 2.2, 7.74, marquee.z + 0.62), new THREE.Vector3(-7.7 + (k + 1) * 2.2, 7.74, marquee.z + 0.62), 0.5, 14));
  for (let k = 0; k < 8; k++) runs.push(catenary(new THREE.Vector3(-7.6 + k * 1.9, 0.44, marquee.z + 1.28), new THREE.Vector3(-7.6 + (k + 1) * 1.9, 0.44, marquee.z + 1.28), 0.22, 12));
  {
    const c = Math.cos(TICKETS.turn);
    const s = Math.sin(TICKETS.turn);
    const at = (x, y) => new THREE.Vector3(TICKETS.x + x * c + 0.76 * s, y, TICKETS.z - x * s + 0.76 * c);
    runs.push(catenary(at(-0.8, 2.52), at(0.8, 2.52), 0.3, 14));
  }
  const pts = runs.flat();
  const flowers = new THREE.InstancedMesh(keep(lumpy(0.085, { detail: 2, amount: 0.3, seed: 5 })), keep(grain(new THREE.MeshStandardMaterial({ roughness: 0.7, emissive: 0x401000 }), 'leaf', { repeat: 2 })), pts.length);
  const m4 = new THREE.Matrix4();
  const col = new THREE.Color();
  pts.forEach((p, i) => {
    flowers.setMatrixAt(i, m4.makeRotationFromEuler(new THREE.Euler(r() * 3, r() * 3, 0)).setPosition(p));
    flowers.setColorAt(i, col.set(i % 3 === 0 ? 0xffc21a : i % 7 === 0 ? 0xd0213a : 0xff8a10));
  });
  group.add(flowers);

  return { group, ready: sheet.ready };
}
