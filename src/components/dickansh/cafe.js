// The net centre's fittings: a row of plywood cabins under a tin awning, a
// fat beige monitor in each with its keys, its mouse and its tower, the
// cables nobody ever tidied, a plastic chair and two stools, the counter
// with its ledger and its rate card, a ceiling fan, a tube light, a water
// cooler with its steel tumblers, and the slippers left on the mat by the
// door. Where each stands is ./stations.js's (a walker goes round them).
//
// crt(b, { x, top, front, wide }) → a monitor's case round a screen `wide`
//   across whose glass is at z = front (the screen itself is the caller's)
// buildCafe({ b, keep }) → { group, ready, update(dt, t), screens }: its
//   plywood, iron, plaster and plastic go on the bench `b` (./craft.js)

import * as THREE from 'three';
import { budget } from '../../lib/device';
import { box, cyl, lathe, rbox, rod, stood, tint, tube, turned, weld } from './craft';
import { HAND, SANS, cards, write } from './cards';
import { WORDS } from './signs';
import { NET, partitions } from './stations';
import { standModel } from './terrace';
import { stickOn } from './sticker';
import { rng } from './textures';

const BEIGE = 0xc9bfa6;
const AGED = 0xbdb08e; // the same plastic after ten summers
const PLY = 0x9a7446;
const DESK = NET.desk.top;
const RATES = [
  ['Browsing, 1 hour', '₹20'],
  ['Browsing, ½ hour', '₹10'],
  ['Printout, a page', '₹5'],
  ['Scanning', '₹10'],
  ['CD writing', '₹30'],
  ['Webcam chat, 1 hour', '₹30'],
];
const LEDGER = [
  ['1', '10:05', '11:05', '20'],
  ['3', '10:20', '10:50', '10'],
  ['2', '11:10', '12:40', '30'],
  ['1', '11:30', '', ''],
  ['3', '12:15', '', ''],
];

// a monitor: the bezel round the glass, the case narrowing to its back, a
// chin with its button, on a foot it turns on
export function crt(b, { x, top, front, wide, hex = BEIGE }) {
  const s = wide / 1.2;
  const tall = wide * 0.75;
  const y = top + 0.39 * s + tall / 2; // the glass's middle
  const rim = 0.13 * s;
  const proud = 0.035; // the bezel stands this far in front of the glass
  // the bezel: four bars, the lower one deeper (the chin)
  b.add('paint', hex, rbox(wide + rim * 2, rim, 0.14, x, y + tall / 2 + rim / 2, front - 0.07 + proud, 0.03, 1), rbox(wide + rim * 2, rim * 1.7, 0.14, x, y - tall / 2 - rim * 0.85, front - 0.07 + proud, 0.03, 1));
  for (const side of [-1, 1]) b.add('paint', hex, rbox(rim, tall + 0.02, 0.14, x + side * (wide / 2 + rim / 2), y, front - 0.07 + proud, 0.03, 1));
  // (the glass sits in a dark step)
  b.add('paint', 0x1a1a1c, box(wide + 0.04, tall + 0.04, 0.02, x, y, front - 0.02));
  // the case: a box whose back is smaller than its front
  const deep = 0.95 * s;
  const shell = box(wide + rim * 2, tall + rim * 2.7, deep, 0, 0, 0);
  const pos = shell.attributes.position;
  for (let i = 0; i < pos.count; i++) if (pos.getZ(i) < 0) pos.setXY(i, pos.getX(i) * 0.6, pos.getY(i) * 0.62 + 0.05 * s);
  shell.computeVertexNormals();
  b.add('paint', hex, shell.translate(x, y - rim * 0.35, front - 0.14 - deep / 2 + proud));
  // the louvres along its top
  for (let k = 0; k < 5; k++) b.add('paint:fine', 0x8f8a78, turned(box(wide * 0.6, 0.012, 0.03, 0, 0, 0), { rx: 0.2, at: [x, y + tall / 2 + rim * 0.9 - k * 0.012, front - 0.3 * s - k * 0.09 * s] }));
  // the chin: the button, the maker's badge
  b.add('paint', 0xa9a28c, cyl(0.03 * s, 0.03 * s, 0.02, 0, 0, 0, 10).rotateX(Math.PI / 2).translate(x + wide * 0.38, y - tall / 2 - rim * 0.85, front + proud));
  b.add('iron', 0xb9bdc0, box(0.2 * s, 0.04 * s, 0.01, x, y - tall / 2 - rim * 0.85, front + proud + 0.004));
  // the foot
  b.add('paint', 0xc4bba4, lathe([[0.36 * s, 0], [0.36 * s, 0.035], [0.2 * s, 0.07], [0.15 * s, 0.2 * s], [0.24 * s, 0.3 * s]], x, top, front - 0.14 - deep * 0.42, 16));
  // where its light is, for the lamps: { x, y, z } of the lit diode on the chin
  return { glass: { x, y, z: front + 0.007, w: wide, h: tall }, led: [x + wide * 0.3, y - tall / 2 - rim * 0.85, front + proud + 0.004] };
}

// a tower: drive bays, a floppy slot, the button, a grille
function tower(b, { x, y, z, w = 0.55, h = 1.25, d = 1.15, hex = BEIGE }) {
  const f = z + d / 2;
  b.add('paint', hex, rbox(w, h, d, x, y + h / 2, z, 0.025, 1));
  b.add('paint', 0xe4dcc6, box(w * 0.86, h * 0.94, 0.012, x, y + h / 2, f + 0.004));
  for (let k = 0; k < 2; k++) {
    const by = y + h * (0.86 - k * 0.12);
    b.add('paint', k ? 0xd9d0b8 : 0xcfc6ae, box(w * 0.74, h * 0.085, 0.014, x, by, f + 0.012));
    b.add('paint:fine', 0x8f8a78, box(w * 0.74, 0.008, 0.016, x, by - h * 0.012, f + 0.013), box(0.05, 0.02, 0.018, x + w * 0.28, by - h * 0.028, f + 0.013));
  }
  b.add('paint', 0x2a2a2a, box(w * 0.42, 0.014, 0.016, x - w * 0.1, y + h * 0.6, f + 0.012));
  b.add('paint', 0x8f8a78, cyl(0.04, 0.04, 0.02, 0, 0, 0, 12).rotateX(Math.PI / 2).translate(x, y + h * 0.46, f + 0.008), box(0.03, 0.03, 0.02, x + w * 0.26, y + h * 0.46, f + 0.012));
  for (let k = 0; k < 6; k++) b.add('paint:fine', 0x6c6858, box(w * 0.6, 0.012, 0.014, x, y + h * (0.1 + k * 0.035), f + 0.012));
  return [[x - w * 0.22, y + h * 0.46, f + 0.016, 0x40ff60], [x - w * 0.12, y + h * 0.46, f + 0.016, 0xffa030]];
}

// a keyboard, its keys in rows, the long one at the bottom
function keyboard(b, { x, y, z, w = 1.25, d = 0.42, hex = 0xcfc6ae }) {
  b.add('paint:fine', hex, turned(rbox(w, 0.05, d, 0, 0, 0, 0.02, 1), { rx: 0.06, at: [x, y + 0.03, z] }));
  const COLS = 15;
  const ROWS = 5;
  const kw = (w * 0.92) / COLS;
  const kd = (d * 0.82) / ROWS;
  for (let j = 0; j < ROWS; j++)
    for (let i = 0; i < COLS; i++) {
      // (the space bar: one key where six would be)
      if (j === ROWS - 1 && i > 4 && i < 10) continue;
      const edge = i === 0 || i >= COLS - 2 || j === 0;
      const kx = x + (i - (COLS - 1) / 2) * kw;
      const kz = z + (j - (ROWS - 1) / 2) * kd;
      b.add('paint:fine', edge ? 0xa9a28c : 0xe9e2d0, box(kw * 0.84, 0.022, kd * 0.82, kx, y + 0.062 - (j - 2) * 0.004, kz));
    }
  b.add('paint:fine', 0xe9e2d0, box(kw * 4.9, 0.022, kd * 0.82, x - kw * 0.0 + kw * 0.5, y + 0.054, z + 2 * kd));
}

function mouse(b, { x, y, z, to }) {
  b.add('paint:fine', 0x2a4f8f, box(0.5, 0.008, 0.42, x, y + 0.004, z));
  const body = new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.085, 0.06, 0.13);
  b.add('paint:fine', 0xcfc6ae, body.translate(x, y + 0.008, z));
  b.add('paint:fine', 0x8f8a78, box(0.006, 0.01, 0.1, x, y + 0.062, z - 0.06));
  b.add('paint:fine', 0xbfb69e, tube([new THREE.Vector3(x, y + 0.02, z - 0.12), new THREE.Vector3(x - 0.05, y + 0.012, z - 0.3), new THREE.Vector3(x + 0.08, y + 0.012, z - 0.5), new THREE.Vector3(to[0], to[1], to[2])], 0.008, 4));
}

// the net centre's painted things: the rates, the ledger's page, the
// notices, each cabin's number, and what's on the other two monitors
function netCards(keep) {
  const paper = (g, w, h, colour = '#f4eedc') => {
    g.fillStyle = colour;
    g.fillRect(0, 0, w, h);
  };
  const number = (n) => ({
    name: `cabin${n}`,
    w: 96,
    h: 96,
    paint(g, w, h) {
      g.fillStyle = '#143a8f';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffd24a';
      g.beginPath();
      g.arc(w / 2, h / 2, 40, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#143a8f';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `700 58px ${SANS}`;
      g.fillText(String(n), w / 2, h / 2 + 3);
    },
  });
  const xp = (g, w, h, title, body) => {
    g.fillStyle = '#3a6ea5';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ece9d8';
    g.fillRect(8, 6, w - 16, h - 34);
    const bar = g.createLinearGradient(0, 6, 0, 26);
    bar.addColorStop(0, '#2f6fe0');
    bar.addColorStop(1, '#0831a8');
    g.fillStyle = bar;
    g.fillRect(8, 6, w - 16, 20);
    g.fillStyle = '#fff';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.font = `700 13px ${SANS}`;
    g.fillText(title, 14, 17);
    g.fillStyle = '#c8361c';
    g.fillRect(w - 28, 9, 16, 14);
    body();
    g.fillStyle = '#245edb';
    g.fillRect(0, h - 22, w, 22);
    g.fillStyle = '#2c8a30';
    g.fillRect(0, h - 22, 54, 22);
    g.fillStyle = '#fff';
    g.font = `700 12px ${SANS}`;
    g.fillText('start', 12, h - 10);
  };
  return cards(
    [
      {
        name: 'rates',
        w: 420,
        h: 500,
        paint(g, w, h) {
          paper(g, w, h, '#fff7d6');
          g.strokeStyle = '#143a8f';
          g.lineWidth = 6;
          g.strokeRect(8, 8, w - 16, h - 16);
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillStyle = '#143a8f';
          write(g, WORDS.net, w / 2, 52, { size: 46, max: w - 50 });
          g.fillStyle = '#c8361c';
          g.font = `700 30px ${SANS}`;
          g.fillText('RATE CARD', w / 2, 104);
          RATES.forEach(([what, price], i) => {
            const y = 160 + i * 50;
            g.textAlign = 'left';
            g.fillStyle = '#1b1b1b';
            g.font = `400 25px ${SANS}`;
            g.fillText(what, 30, y, 280);
            g.textAlign = 'right';
            g.font = `700 27px ${SANS}`;
            g.fillStyle = '#143a8f';
            g.fillText(price, w - 30, y);
          });
          g.textAlign = 'center';
          g.fillStyle = '#c8361c';
          g.font = `400 22px ${HAND}`;
          g.fillText('pay at the counter before you sit', w / 2, 468, w - 40);
        },
      },
      {
        name: 'ledger',
        w: 420,
        h: 300,
        paint(g, w, h) {
          paper(g, w, h, '#f6f1df');
          g.strokeStyle = '#9db5d6';
          g.lineWidth = 1;
          for (let y = 52; y < h; y += 34) {
            g.beginPath();
            g.moveTo(0, y);
            g.lineTo(w, y);
            g.stroke();
          }
          g.strokeStyle = '#d98a8a';
          for (const x of [70, 180, 290]) {
            g.beginPath();
            g.moveTo(x, 0);
            g.lineTo(x, h);
            g.stroke();
          }
          // (the spine, down the middle of the open book)
          g.fillStyle = 'rgba(60,40,20,0.18)';
          g.fillRect(w / 2 - 3, 0, 6, h);
          g.textBaseline = 'middle';
          g.textAlign = 'center';
          g.fillStyle = '#1b2a6a';
          g.font = `700 20px ${SANS}`;
          ['Cabin', 'In', 'Out', '₹'].forEach((t, i) => g.fillText(t, [35, 125, 235, 355][i], 30));
          g.font = `400 24px ${HAND}`;
          LEDGER.forEach((row, j) => row.forEach((t, i) => g.fillText(t, [35, 125, 235, 355][i], 70 + j * 34)));
        },
      },
      {
        name: 'notice',
        w: 300,
        h: 200,
        paint(g, w, h) {
          paper(g, w, h);
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillStyle = '#c8361c';
          g.font = `700 30px ${SANS}`;
          g.fillText('NOTICE', w / 2, 34);
          g.fillStyle = '#1b1b1b';
          g.font = `400 21px ${SANS}`;
          ['Leave footwear at the door.', 'No food at the computers.', 'Headphones: ask at the counter.', 'Power cut? Your time is kept.'].forEach((t, i) => g.fillText(t, w / 2, 78 + i * 32, w - 24));
        },
      },
      {
        name: 'pco',
        w: 300,
        h: 110,
        paint(g, w, h) {
          g.fillStyle = '#ffd400';
          g.fillRect(0, 0, w, h);
          g.fillStyle = '#111';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.font = `700 50px ${SANS}`;
          g.fillText('STD · ISD · PCO', w / 2, h / 2 + 2, w - 24);
        },
      },
      {
        name: 'mat',
        w: 300,
        h: 180,
        paint(g, w, h) {
          g.fillStyle = '#6b4a2a';
          g.fillRect(0, 0, w, h);
          const r = rng(5);
          for (let k = 0; k < 2400; k++) {
            g.fillStyle = `rgba(${r() < 0.5 ? '30,18,8' : '170,130,80'},${0.15 + r() * 0.3})`;
            g.fillRect(r() * w, r() * h, 2, 3);
          }
          g.strokeStyle = '#2a1a0c';
          g.lineWidth = 8;
          g.strokeRect(10, 10, w - 20, h - 20);
          g.fillStyle = '#1c1008';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.font = `700 44px ${SANS}`;
          g.fillText('WELCOME', w / 2, h / 2 + 2);
        },
      },
      number(1),
      number(2),
      number(3),
      {
        // a chat left open: someone's messenger, mid-sentence
        name: 'chat',
        w: 256,
        h: 192,
        paint(g, w, h) {
          xp(g, w, h, 'Messenger', () => {
            g.fillStyle = '#fff';
            g.fillRect(14, 32, w - 28, 96);
            g.fillRect(14, 134, w - 28, 26);
            g.font = `400 12px ${SANS}`;
            [['ravi_87:', 'ra, first day first show?', '#143a8f'], ['you:', 'tickets ayipoyayi anta', '#c8361c'], ['ravi_87:', 'black lo teeskundam', '#143a8f'], ['you:', 'towel techuko', '#c8361c']].forEach(([who, said, colour], i) => {
              g.fillStyle = colour;
              g.fillText(who, 20, 46 + i * 20);
              g.fillStyle = '#1b1b1b';
              g.fillText(said, 76, 46 + i * 20, w - 100);
            });
            g.fillStyle = '#777';
            g.fillText('thaggedhe le|', 20, 147);
          });
        },
      },
      {
        // and a game of patience nobody is winning
        name: 'cardgame',
        w: 256,
        h: 192,
        paint(g, w, h) {
          xp(g, w, h, 'Patience', () => {
            g.fillStyle = '#0a6b2a';
            g.fillRect(8, 26, w - 16, h - 54);
            const r = rng(9);
            for (let col = 0; col < 7; col++)
              for (let k = 0; k <= col; k++) {
                const [x, y] = [18 + col * 32, 62 + k * 9];
                const up = k === col;
                g.fillStyle = up ? '#fff' : '#2a4fb0';
                g.fillRect(x, y, 26, 34);
                g.strokeStyle = '#123';
                g.lineWidth = 1;
                g.strokeRect(x + 0.5, y + 0.5, 25, 33);
                if (up) {
                  g.fillStyle = r() < 0.5 ? '#c8361c' : '#111';
                  g.font = `700 13px ${SANS}`;
                  g.fillText('A23456789JQK'[Math.floor(r() * 12)], x + 4, y + 10);
                }
              }
            for (let k = 0; k < 4; k++) {
              g.strokeStyle = '#7fc79a';
              g.strokeRect(114 + k * 32 + 0.5, 30.5, 25, 27);
            }
            g.fillStyle = '#2a4fb0';
            g.fillRect(18, 30, 26, 28);
          });
        },
      },
    ],
    { width: 1024, keep },
  );
}

// a pair of slippers: soles and their straps
function slipper(b, x, z, turn, hex) {
  stood(b, { x, z, turn }, () => {
    for (const s of [-1, 1]) {
      const sole = cyl(1, 1, 0.022, 0, 0, 0, 12).scale(0.1, 1, 0.26);
      b.add('paint:fine', 0xf1ece0, sole.translate(s * 0.13, 0.004, s * 0.03));
      b.add('paint:fine', hex, rod([s * 0.13, 0.03, -0.14 + s * 0.03], [s * 0.13 - 0.08, 0.045, 0.02 + s * 0.03], 0.012, 5), rod([s * 0.13, 0.03, -0.14 + s * 0.03], [s * 0.13 + 0.08, 0.045, 0.02 + s * 0.03], 0.012, 5));
    }
  });
}

// the CC0 models that stand in for shapes built here, above the low tier
// (scripts/dickansh-terrace-models.mjs; the chair is the Tiffin House's)
const CHAIR = '/models/dickansh/tiffin/chair.glb';
const STOOL = '/models/dickansh/terrace/stool.glb';
const COOLER = '/models/dickansh/terrace/cooler.glb';

export function buildCafe({ b, keep }) {
  const group = new THREE.Group();
  const real = budget().tier !== 'low';
  const models = [];
  const stand = (url, opts) => models.push(standModel(url, { keep, ...opts }).then((o) => o && group.add(o)));
  const r = rng(97);
  const sheet = netCards(keep);
  const quads = [];
  const lit = []; // the monitors' own pictures: brighter than the room
  const leds = []; // [x, y, z, colour]
  const card = (name, wide, at, { turn = 0, tilt = 0, into = quads } = {}) => into.push(turned(sheet.quad(name, wide), { rx: tilt, ry: turn, at }));
  const walls = partitions();
  const [left, right] = [walls[0], walls[walls.length - 1]];
  const { desk, wall, side } = NET;
  const front = desk.z + desk.deep / 2;

  // the cabins: one long desk, a partition between each and the next, the
  // wall behind, every edge banded
  b.add('wood', PLY, box(right - left, 0.07, desk.deep, 0, DESK - 0.035, desk.z));
  b.add('wood', 0x5a3a20, box(right - left, 0.075, 0.03, 0, DESK - 0.035, front + 0.012));
  b.add('wood', 0x7a5c32, box(right - left + 0.16, wall.top, 0.08, 0, wall.top / 2, wall.z));
  for (const x of walls) {
    b.add('wood', 0x8a6a3c, box(0.08, side.top, side.deep, x, side.top / 2, side.z));
    b.add('wood', 0x5a3a20, box(0.09, side.top, 0.03, x, side.top / 2, side.z + side.deep / 2 + 0.012), box(0.09, 0.03, side.deep, x, side.top + 0.012, side.z));
  }
  // (a modesty board under the desk, set back, and the footrest rail)
  b.add('wood', 0x6f5330, box(right - left, 0.7, 0.04, 0, 0.75, desk.z - 0.45));
  b.add('iron', 0x6c7074, rod([left, 0.22, front - 0.25], [right, 0.22, front - 0.25], 0.02, 6));

  // the computer that's used: its monitor's case round the screen the page
  // lays its own over, the tower beside it, keys and a mouse
  const main = crt(b, { x: -0.35, top: DESK, front: -0.268 - 0.007, wide: 1.2 });
  leds.push([...main.led, 0x40ff60]);
  leds.push(...tower(b, { x: 1.25, y: DESK, z: -0.85 }));
  keep(stickOn(group, { at: [1.34, DESK + 0.43, -0.255] })); // (his face as a sticker on its front, once it's opened: ./sticker.js)
  keyboard(b, { x: -0.35, y: DESK, z: 0.0 });
  mouse(b, { x: 0.62, y: DESK, z: 0.02, to: [1.05, DESK + 0.02, -0.6] });
  // (a webcam on its clip, and the speakers nobody may turn up)
  b.add('paint', 0x2a2a2e, new THREE.SphereGeometry(0.06, 12, 8).translate(-0.35, main.glass.y + main.glass.h / 2 + 0.26, -0.3), box(0.1, 0.05, 0.1, -0.35, main.glass.y + main.glass.h / 2 + 0.185, -0.32));
  b.add('paint', AGED, rbox(0.16, 0.3, 0.16, -1.42, DESK + 0.15, -0.5, 0.02, 1));
  b.add('paint', 0x2a2a2e, cyl(0.055, 0.055, 0.01, 0, 0, 0, 12).rotateX(Math.PI / 2).translate(-1.42, DESK + 0.19, -0.418));

  // the other two cabins: a smaller monitor each, its tower under the desk
  const SHOWN = ['chat', 'cardgame'];
  NET.cabins.forEach((cabin, i) => {
    card(`cabin${i + 1}`, 0.3, [cabin.x - cabin.w / 2 + 0.3, wall.top - 0.3, wall.z + 0.045]);
    if (cabin.used) return;
    const k = i ? 1 : 0;
    const set = crt(b, { x: cabin.x - 0.2, top: DESK, front: -0.5, wide: 0.92, hex: AGED });
    card(SHOWN[k], set.glass.w, [set.glass.x, set.glass.y, set.glass.z], { into: lit });
    leds.push([...set.led, 0x40ff60]);
    leds.push(...tower(b, { x: cabin.x + 0.6, y: 0, z: desk.z + 0.05, w: 0.42, h: 0.95, d: 0.9, hex: AGED }));
    keyboard(b, { x: cabin.x - 0.2, y: DESK, z: -0.1, w: 1.0, d: 0.36 });
    mouse(b, { x: cabin.x + 0.62, y: DESK, z: -0.08, to: [cabin.x + 0.7, DESK + 0.02, -0.7] });
  });
  // the headphones on their nail, in the last cabin
  {
    const [hx, hy] = [right - 0.06, 2.05];
    b.add('paint', 0x1c1c1e, new THREE.TorusGeometry(0.16, 0.018, 6, 14, Math.PI).rotateY(Math.PI / 2).translate(hx, hy, -0.2));
    for (const s of [-1, 1]) b.add('paint', 0x2a2a2e, cyl(0.07, 0.07, 0.05, 0, 0, 0, 12).rotateZ(Math.PI / 2).translate(hx + 0.02, hy - 0.02, -0.2 + s * 0.16));
  }
  card('notice', 0.72, [NET.cabins[2].x + 0.25, wall.top - 0.38, wall.z + 0.045]);

  // the cables: each machine's down the back of the desk to a board of
  // sockets on the floor, and the slack of them in a heap
  for (const cabin of NET.cabins) {
    const sx = cabin.x + (cabin.used ? 0.6 : -0.5);
    b.add('paint', 0xf1ece0, rbox(0.62, 0.07, 0.16, sx, 0.035, desk.z - 0.1, 0.02, 1));
    leds.push([sx + 0.25, 0.075, desk.z - 0.1, 0xff4030]);
    for (let k = 0; k < 4; k++) {
      const from = new THREE.Vector3(cabin.x + (r() - 0.5) * cabin.w * 0.6, DESK - 0.06, desk.z - 0.42);
      const to = new THREE.Vector3(sx - 0.22 + k * 0.14, 0.08, desk.z - 0.1);
      const heap = Array.from({ length: 3 }, () => new THREE.Vector3(sx + (r() - 0.5) * 0.9, 0.02 + r() * 0.05, desk.z - 0.1 + (r() - 0.5) * 0.7));
      b.add('paint:fine', [0x1c1c1e, 0x2a2a2e, 0xbfb69e, 0x3a3a40][k], tube([from, new THREE.Vector3(from.x + (r() - 0.5) * 0.2, 0.5 + r() * 0.3, desk.z - 0.36), ...heap, to], 0.012, 4, 7));
    }
  }

  // the chair pulled up to it: moulded red plastic, slats in its back, arms
  // (a monobloc's scan above the low tier, its plastic dyed the same red;
  // its seat faces the desk)
  if (real) stand(CHAIR, { height: 0.9, at: [NET.chair.x, 0, NET.chair.z - 0.04], turn: Math.PI, tint: 0xd02030 });
  else stood(b, { x: NET.chair.x, z: NET.chair.z }, () => {
    const RED = 0xc81e2c;
    b.add('paint', RED, rbox(0.92, 0.07, 0.86, 0, 0.92, -0.04, 0.03, 1));
    for (let k = 0; k < 5; k++) b.add('paint', RED, turned(rbox(0.1, 0.78, 0.045, 0, 0.39, 0, 0.02, 1), { rx: 0.14, at: [(k - 2) * 0.17, 0.98, 0.36] }));
    b.add('paint', RED, turned(rbox(0.92, 0.16, 0.05, 0, 0.84, 0, 0.025, 1), { rx: 0.14, at: [0, 0.98, 0.365] }));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) b.add('paint', 0xa81622, rod([sx * 0.46, 0, -0.04 + sz * 0.44], [sx * 0.4, 0.9, -0.04 + sz * 0.36], 0.04, 8, 0.03));
      b.add('paint', RED, rbox(0.07, 0.04, 0.7, sx * 0.47, 1.24, 0.02, 0.018, 1), rod([sx * 0.46, 0.92, -0.3], [sx * 0.47, 1.23, -0.3], 0.026, 6));
    }
  });
  // a stool at each of the others (painted wood above the low tier, its
  // paint the colour each cabin's had)
  NET.stools.forEach((s, i) => {
    const hex = i ? 0x1f7a4a : 0x2a5fb0;
    if (real) {
      stand(STOOL, { height: 0.7, at: [s.x, 0, s.z], turn: i ? 0.4 : -0.3, tint: i ? 0x7fd0a0 : 0x8fb4ff });
      return;
    }
    b.add('paint', hex, cyl(0.24, 0.22, 0.05, s.x, 0.67, s.z, 16));
    for (let k = 0; k < 4; k++) b.add('paint', hex, rod([s.x + Math.cos(k * 1.571 + 0.78) * 0.26, 0, s.z + Math.sin(k * 1.571 + 0.78) * 0.26], [s.x + Math.cos(k * 1.571 + 0.78) * 0.17, 0.68, s.z + Math.sin(k * 1.571 + 0.78) * 0.17], 0.028, 6));
    b.add('paint', hex, new THREE.TorusGeometry(0.21, 0.014, 5, 16).rotateX(Math.PI / 2).translate(s.x, 0.28, s.z));
  });

  // the awning: corrugated tin on a frame, two posts at its front, the wall holding its back
  const A = NET.awning;
  const slope = Math.atan2(A.back - A.front, A.z1 - A.z0);
  const run = Math.hypot(A.back - A.front, A.z1 - A.z0);
  {
    // (a flat sheet: its ribs, running down the slope, are the scan's relief
    // and shading, ./scans.js, which 80 ridges in the mesh only doubled)
    const tin = new THREE.PlaneGeometry(A.x * 2 + 0.5, run + 0.3).rotateX(-Math.PI / 2);
    const uv = tin.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (A.x * 2 + 0.5), uv.getY(i) * run);
    b.add('tin', 0xffffff, turned(tin, { rx: slope, at: [0, (A.back + A.front) / 2 + 0.06, (A.z0 + A.z1) / 2] }));
  }
  for (const p of NET.posts) b.add('iron', 0x4a5258, cyl(0.05, 0.05, A.front, p.x, 0, p.z, 8));
  for (const x of [-A.x, 0, A.x]) b.add('wood', 0x4a2e16, turned(box(0.07, 0.1, run + 0.2, 0, 0, 0), { rx: slope, at: [x, (A.back + A.front) / 2 - 0.02, (A.z0 + A.z1) / 2] }));
  b.add('wood', 0x4a2e16, box(A.x * 2 + 0.2, 0.1, 0.07, 0, A.front - 0.02, A.z1 - 0.08));
  // the tube light under it, on the wall
  b.add('paint', 0xe4dcc6, box(1.5, 0.06, 0.1, 0, wall.top - 0.08, wall.z + 0.1));

  // the counter: a boxed desk, a lighter top, the rates on its front
  const C = NET.counter;
  stood(b, C, () => {
    b.add('wood', 0x6f4a26, box(C.w, C.top - 0.05, C.d, 0, (C.top - 0.05) / 2, 0));
    b.add('wood', 0xb08a56, box(C.w + 0.1, 0.05, C.d + 0.1, 0, C.top - 0.025, 0));
    b.add('wood', 0x4a2e16, box(C.w + 0.02, 0.1, C.d + 0.02, 0, 0.05, 0));
    // the ledger, open; a pen across it; the bell; the cash tin; the telephone
    b.add('paint', 0x2a3a6a, turned(rbox(0.6, 0.035, 0.44, 0, 0, 0, 0.012, 1), { ry: 0.12, at: [-0.2, C.top + 0.018, 0.02] }));
    b.add('paint', 0x1b2a6a, rod([-0.02, C.top + 0.05, 0.12], [0.2, C.top + 0.05, -0.02], 0.009, 5));
    b.add('brass', 0xffffff, lathe([[0.075, 0], [0.07, 0.03], [0.045, 0.055], [0.012, 0.062], [0.012, 0.08], [0.0, 0.08]], 0.38, C.top, 0.14, 12));
    b.add('iron', 0x2c6a3a, rbox(0.3, 0.12, 0.2, 0.62, C.top + 0.06, -0.08, 0.015, 1));
    b.add('paint', 0x1c1c1e, rbox(0.24, 0.07, 0.22, -0.66, C.top + 0.035, 0.0, 0.02, 1), turned(rbox(0.3, 0.05, 0.07, 0, 0, 0, 0.02, 1), { at: [-0.66, C.top + 0.1, 0.0] }));
  });
  {
    const [c, s] = [Math.cos(C.turn), Math.sin(C.turn)];
    const at = (x, y, z) => [C.x + x * c + z * s, y, C.z - x * s + z * c];
    card('rates', 0.66, at(-0.36, 0.58, C.d / 2 + 0.012), { turn: C.turn });
    card('pco', 0.7, at(0.42, 0.78, C.d / 2 + 0.012), { turn: C.turn });
    card('ledger', 0.56, at(-0.2, C.top + 0.04, 0.02), { turn: C.turn + 0.12, tilt: -Math.PI / 2 });
  }
  // the stool behind it
  if (real) stand(STOOL, { height: 0.68, at: [NET.clerk.x, 0, NET.clerk.z], turn: 0.9 });
  else b.add('wood', 0x6a4424, cyl(0.19, 0.19, 0.04, NET.clerk.x, 0.66, NET.clerk.z, 14));
  if (!real) for (let k = 0; k < 3; k++) b.add('wood', 0x4a2e16, rod([NET.clerk.x + Math.cos(k * 2.09) * 0.18, 0, NET.clerk.z + Math.sin(k * 2.09) * 0.18], [NET.clerk.x + Math.cos(k * 2.09) * 0.1, 0.66, NET.clerk.z + Math.sin(k * 2.09) * 0.1], 0.022, 6));

  // the water cooler: a blue can upside down on its stand, two taps, a tray,
  // and the tumblers on the crate beside it
  // (above the low tier, a scan of one, CC Attribution: scripts/dickansh-terrace-models.mjs)
  const W = NET.cooler;
  if (real) stand(COOLER, { height: 1.6, at: [W.x, 0, W.z], turn: 0 });
  else {
    b.add('paint', 0xf1ece0, rbox(0.42, 1.05, 0.42, W.x, 0.525, W.z, 0.04, 1));
    b.add('paint', 0x3a7fd0, lathe([[0.06, 0], [0.07, 0.08], [0.2, 0.16], [0.21, 0.5], [0.2, 0.56], [0.0, 0.57]], W.x, 1.05, W.z, 16));
    b.add('paint', 0xd0d4d8, box(0.3, 0.02, 0.12, W.x, 0.62, W.z + 0.26));
    for (const [dx, hex] of [[-0.08, 0x2a5fb0], [0.08, 0xc81e2c]]) b.add('paint', hex, box(0.05, 0.07, 0.07, W.x + dx, 0.82, W.z + 0.24));
  }
  b.add('paint', 0x2a5fb0, rbox(0.4, 0.34, 0.4, W.x + 0.56, 0.17, W.z + 0.05, 0.03, 1));
  for (let k = 0; k < 3; k++) b.add('iron', 0xcfd3d6, cyl(0.045, 0.036, 0.1, W.x + 0.46 + k * 0.11, 0.34, W.z + 0.02 + (k % 2) * 0.1, 10));

  // the mat by the door, and whose slippers are on it
  card('mat', 1.5, [NET.mat.x, 0.012, NET.mat.z], { tilt: -Math.PI / 2 });
  [[-0.5, 0.25, 0.2, 0x2a5fb0], [0.3, 0.3, -0.3, 0xc81e2c], [0.9, 0.05, 0.5, 0x1f7a4a], [-1.05, -0.1, -0.15, 0x2a5fb0]].forEach(([dx, dz, turn, hex]) => slipper(b, NET.mat.x + dx, NET.mat.z + dz + 0.75, turn, hex));

  const paperMat = keep(new THREE.MeshStandardMaterial({ map: sheet.texture, roughness: 0.85 }));
  group.add(new THREE.Mesh(keep(weld(quads)), paperMat));
  const glassMat = keep(new THREE.MeshBasicMaterial({ map: sheet.texture, toneMapped: false }));
  group.add(new THREE.Mesh(keep(weld(lit)), glassMat));

  // the little lights: each diode, the tube, the bulb under the awning
  const BULB = [1.9, A.front - 0.45, 1.0];
  b.add('paint', 0x1c1c1e, rod([BULB[0], BULB[1] + 0.07, BULB[2]], [BULB[0], A.front + 0.12, BULB[2]], 0.008, 4), cyl(0.03, 0.03, 0.07, BULB[0], BULB[1] + 0.05, BULB[2], 8));
  const lamps = leds.map(([x, y, z, hex]) => tint(box(0.03, 0.03, 0.012, x, y, z), hex, () => 2.2));
  lamps.push(tint(box(1.4, 0.035, 0.035, 0, wall.top - 0.13, wall.z + 0.13), 0xeaf2ff, () => 1.6), tint(new THREE.SphereGeometry(0.07, 10, 8).translate(...BULB), 0xffc070, () => 2.6));
  group.add(new THREE.Mesh(keep(weld(lamps)), keep(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }))));

  // the fan under the awning: three blades on a rod, never quite stopped
  const fan = new THREE.Group();
  const FAN = { x: -0.2, z: 0.25 };
  const hang = (A.back + A.front) / 2 - 0.1;
  const blades = [cyl(0.11, 0.13, 0.1, 0, -0.05, 0, 14), cyl(0.02, 0.02, 0.36, 0, 0.05, 0, 6)];
  for (let k = 0; k < 3; k++) blades.push(turned(rbox(0.72, 0.012, 0.15, 0.47, 0, 0, 0.006, 1), { rx: 0.14, ry: (k * Math.PI * 2) / 3 }));
  const fanMesh = new THREE.Mesh(keep(weld(blades.map((g) => tint(g, 0xe9e2d0)))), keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 })));
  fan.add(fanMesh);
  fan.position.set(FAN.x, hang - 0.42, FAN.z);
  group.add(fan);

  return {
    group,
    ready: Promise.all([sheet.ready, ...models]),
    bulb: BULB,
    glass: glassMat,
    update(dt) {
      fan.rotation.y -= dt * 7;
    },
  };
}
