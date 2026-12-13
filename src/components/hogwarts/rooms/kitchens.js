// The kitchens (the design’s §4.4): a high vaulted room right under the Great
// Hall, in through the painting of a fruit bowl (you tickle the pear). Four
// long tables stand exactly where the house tables stand overhead, so what
// is set on them here is sent up through the ceiling to the hall above: a
// thing a reader of the books would look for. Copper pans on every wall, a
// great brick hearth with its fire and its pots, the house-elves at work
// (small figures on the shared skeleton), and one of them with a pie for you.

import * as THREE from 'three';
import { TABLES } from './plan/greatHall';
import { bench, fireplace, table } from './parts/furniture';
import { commonRoom } from './common/shared';
import { figure } from '../cast/figures';
import { createCastBudget } from '../cast/budget';
import { LINES, NAMES } from '../rules/lines';
import { PROFILES, course } from './parts/stone';
import { chandelier, picture } from './common/dress';
import { cresset } from './hallShell';
import { hangWall } from './paintings/hung';
import { traitOf } from '../rules/houses';

const W = 10; // m from the middle to the long walls (the hall’s width over it)
const L = 15;
const H = 7;
const ELVES = [
  { at: [-4.4, -8], yaw: 0, base: 'idle' },
  { at: [0, -11], yaw: Math.PI, base: 'talk' },
  { at: [4.4, -6], yaw: -1.4, base: 'idle' },
  { at: [-8, 2], yaw: 1.6, base: 'talk' },
  { at: [2.2, 6.5], yaw: Math.PI, base: 'idle' },
];

export default commonRoom({
  id: 'kitchens',
  name: 'The kitchens',
  bounds: { x0: -W + 0.6, x1: W - 0.6, z0: -L + 0.6, z1: L - 0.6 },
  colliders: [
    ...TABLES.flatMap((t) => Array.from({ length: 14 }, (_, i) => ({ kind: 'circle', at: [t.x, -9 + i * 1.4], r: 1.05 }))),
    { kind: 'circle', at: [0, -L + 1.2], r: 1.8 },
    ...ELVES.map((e) => ({ kind: 'circle', at: e.at, r: 0.4 })),
  ],
  spawn: { at: [0, 0, L - 1.6], yaw: 0 },
  floo: [0, -L + 2.4],
  places: [{ id: 'kitchens', name: 'The kitchens', at: [0, 0], r: 10 }],
  light: { tone: 0.5, hemi: [0xffd8a8, 0x4a3018, 1.35], points: [[0, 1.6, -L + 2.4, 0xff8a3a, 16], [-6, 4, 0, 0xffc080, 7], [6, 4, 0, 0xffc080, 7], [0, 4, 8, 0xffc080, 6]] },
  poses: {
    tables: { at: [0, 1.4, L - 2], look: [0, 1.0, -L + 2] },
    hearth: { at: [2, 1.2, -6], look: [0, 1.5, -L] },
  },
  make(kit, { group, rt, tell, props }) {
    // the vault: brick-warm stone, a barrel roof, flags underfoot
    kit.box('stonewarm', -W - 0.5, 0, 0, 1, H, L * 2 + 2);
    kit.box('stonewarm', W + 0.5, 0, 0, 1, H, L * 2 + 2);
    kit.box('stonewarm', 0, 0, -L - 0.5, W * 2, H + 2, 1);
    kit.box('stonewarm', 0, 0, L + 0.5, W * 2, H + 2, 1);
    kit.box('flags', 0, -0.3, 0, W * 2, 0.3, L * 2);
    // (the barrel in runs along its curve, each laid on the chord between two
    // points of it and a little long, so the curve is whole; ribs across it)
    const arc = (a) => [Math.cos(a) * W, H + Math.sin(a) * 2.6];
    const N = 18;
    for (let i = 0; i < N; i++) {
      const [x0, y0] = arc(Math.PI - (i / N) * Math.PI);
      const [x1, y1] = arc(Math.PI - ((i + 1) / N) * Math.PI);
      kit.box('stonewarm', (x0 + x1) / 2, (y0 + y1) / 2, 0, Math.hypot(x1 - x0, y1 - y0) + 0.12, 0.5, L * 2, { rz: Math.atan2(y1 - y0, x1 - x0) });
      for (const z of [-10, -3.4, 3.4, 10]) kit.box('stonedark', (x0 + x1) / 2, (y0 + y1) / 2 - 0.3, z, Math.hypot(x1 - x0, y1 - y0) + 0.14, 0.32, 0.5, { rz: Math.atan2(y1 - y0, x1 - x0) });
    }
    // the four tables, under the four in the hall
    for (const t of TABLES) {
      table(kit, { at: [t.x, 0, 0.5], ry: Math.PI / 2, len: 19, w: 1.1, top: 0.86, mat: 'board' });
      bench(kit, { at: [t.x - 0.95, 0, 0.5], ry: Math.PI / 2, len: 19, mat: 'board' });
      bench(kit, { at: [t.x + 0.95, 0, 0.5], ry: Math.PI / 2, len: 19, mat: 'board' });
    }
    // what’s on them, ready to go up: platters, jugs and pies down each one
    const copper = kit.paint('#b8733a', { rough: 0.35, metal: 0.85 });
    const crust = kit.paint('#c88a3e', { rough: 0.8 });
    for (const t of TABLES)
      for (let i = 0; i < 9; i++) {
        const z = -8 + i * 2;
        if (i % 3 === 0) kit.cyl(crust, t.x, 0.86, z, 0.22, 0.24, 0.1, { seg: 12 });
        else if (i % 3 === 1) kit.cyl(kit.paint('#d8d0c0', { rough: 0.5 }), t.x, 0.86, z, 0.3, 0.3, 0.03, { seg: 14 });
        else kit.cyl(copper, t.x, 0.86, z, 0.08, 0.1, 0.28, { seg: 8 });
      }
    // the hearth, wide enough to stand in, a pot hung in it
    const fireAt = fireplace(kit, { at: [0, 0, -L + 0.5], ry: 0, w: 4.4, h: 3.2, mat: 'stonewarm' });
    kit.cyl('iron', 0, 0.9, -L + 1.1, 0.5, 0.4, 0.7, { seg: 14 });
    // copper pans on every wall, big to small
    for (const side of [-1, 1])
      for (let i = 0; i < 12; i++) {
        const z = -12 + i * 2.2;
        const r = 0.18 + (i % 4) * 0.06;
        kit.cyl(copper, side * (W - 0.12), 2.2 + (i % 2) * 0.8, z, r, r, 0.08, { rz: Math.PI / 2, seg: 14 });
      }
    // the painting of the fruit bowl, on the inside of the door
    picture(kit, { at: [0, 1.8, L - 0.07], ry: Math.PI, w: 1.1, h: 0.9, subject: 's0', frame: 'oak' });
    // (over the copper, both long walls: still lifes of what the kitchens cook, feasts, the odd cook in oils)
    for (const sd of [-1, 1])
      hangWall(kit, { id: `kitchens:${sd}`, at: [sd * (W - 0.07), 0, 0], ry: -sd * (Math.PI / 2), u0: -L + 1.5, u1: L - 1.5, v0: 4.7, v1: H - 0.6, seed: 17 + sd, min: 0.7, max: 1.8, gap: 0.35, kinds: ['stilllife', 'stilllife', 'feast', 'portrait', 'landscape'], fine: false });
    kit.cyl(kit.paint('#7cb83a'), 0.12, 1.55, L - 0.1, 0.09, 0.07, 0.16, { seg: 8 });
    // fires in iron baskets down both walls, rings of candles over the tables, a string course where the vault springs
    const torches = [-9, -3, 3, 9].flatMap((z) => [-1, 1].map((sd) => ({ at: [sd * (W - 0.75), 3.6, z], side: sd })));
    for (const c of torches) cresset(kit, c);
    const tapers = [-7, 0.5, 8].flatMap((z) => chandelier(kit, { at: [0, 4.4, z], r: 1.3, n: 10, drop: H + 2.4 - 4.6 }));
    kit.add('freestone', course(PROFILES.string, L * 2), { at: [W, H - 0.3, -L], ry: -Math.PI / 2 });
    kit.add('freestone', course(PROFILES.string, L * 2), { at: [-W, H - 0.3, L], ry: Math.PI / 2 });
    // what a kitchen keeps: barrels in the corners, sacks of flour against the wall, a rack of ladles by the hearth
    for (const [x, z] of [[-W + 0.8, L - 1], [-W + 0.8, L - 2.1], [-W + 1.75, L - 0.9], [W - 0.8, L - 1], [W - 0.85, L - 2.2]]) {
      kit.cyl('board', x, 0, z, 0.42, 0.36, 0.5, { seg: 12 });
      kit.cyl('board', x, 0.5, z, 0.36, 0.42, 0.5, { seg: 12 });
      for (const y of [0.12, 0.5, 0.88]) kit.cyl('iron', x, y - 0.02, z, 0.435, 0.435, 0.04, { seg: 12, open: true });
    }
    const sack = kit.paint('#b9a887', { rough: 1 });
    for (const [x, z, k] of [[W - 0.7, -L + 2.2, 1], [W - 0.8, -L + 3.1, 0.85], [W - 1.5, -L + 2.5, 0.9], [-W + 0.7, -L + 2.4, 1]]) kit.add(sack, new THREE.SphereGeometry(0.42 * k, 10, 8), { at: [x, 0.36 * k, z], scale: [1, 0.9, 0.8] });
    kit.box('iron', 3.6, 2.5, -L + 0.12, 2.2, 0.04, 0.04);
    for (let i = 0; i < 7; i++) {
      kit.cyl('iron', 2.7 + i * 0.3, 1.9, -L + 0.14, 0.008, 0.008, 0.6, { seg: 4 });
      kit.add(copper, new THREE.SphereGeometry(0.06 + (i % 3) * 0.015, 8, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), { at: [2.7 + i * 0.3, 1.9, -L + 0.14] });
    }
    // the house-elves at work, small and busy; one with a pie for you
    const elves = ELVES.map((e, i) => {
      const f = figure('elf', { rt, speaker: { id: `kitchen-elf-${i}`, name: NAMES.elf }, seed: 11 + i });
      f.group.position.set(e.at[0], 0, e.at[1]);
      f.group.rotation.y = e.yaw;
      f.set({ base: null, speed: 0 });
      group.add(f.group);
      return f;
    });
    let pies = 0;
    // (the elves posed only on screen: cast/budget.js)
    const budget = createCastBudget({ tier: rt?.quality?.tier });
    return {
      torches: torches.map((c) => [c.at[0], c.at[1] - 0.02, c.at[2]]),
      tapers,
      fires: [{ at: fireAt, w: 2.4, h: 1.6, tongues: 6 }],
      live: [
        {
          step(dt, c) {
            budget.frame(c?.camera);
            for (const f of elves) f.tick(dt, budget);
          },
          dispose() {
            for (const f of elves) f.dispose();
          },
        },
      ],
      doors: [
        {
          id: 'pie',
          at: [4.4, -5],
          r: 1.4,
          verb: pies ? 'Take another pie from' : 'Take a pie from',
          name: 'A house-elf',
          act: () => {
            pies++;
            // (a Hufflepuff is known down here: greeted as one of the house next door, and sent off with more: rules/houses.js)
            const known = traitOf(props?.house).kitchens;
            tell('line', { who: 'elf', name: NAMES.elf, text: known ? (pies === 1 ? 'You’re from next door! Sit, sit. Pie, and a treacle tart for later, and some for your friends.' : 'Another? Of course. Take two, and the custard.') : pies === 1 ? LINES.elf.pie : LINES.elf.shy });
            tell('pie', { n: known ? pies * 2 : pies });
          },
        },
      ],
    };
  },
});

