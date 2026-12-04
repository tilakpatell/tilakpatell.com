// Professor McGonagall’s office (the staff’s design, part two), through the
// door at the back of her classroom: a small square room, a fire, a desk
// with the essays in two exact piles, a high window, a tartan rug and a
// tartan tin of biscuits on the desk, offered to anyone who has earned one;
// a chessboard by the fire with a game half played; her certificates in
// frames. She is here in the hour before supper (rules/people.js).
//
//   default: commonRoom’s { id, name, build, spec }

import { chair, fireplace, table, bookcase } from '../parts/furniture';
import { commonRoom, flat } from '../common/shared';
import { createBooks } from '../parts/shelves';
import { picture, candlestick } from '../common/dress';
import { boxRoom, paintTartan, teacher } from './shell';

const W = 3.6;
const L = 4.2;
const H = 4.4;
const DESK = [0.6, -1.6];

export default commonRoom({
  id: 'mcgonagall-office',
  name: 'Professor McGonagall’s office',
  bounds: { x0: -W + 0.4, x1: W - 0.4, z0: -L + 0.4, z1: L - 0.4 },
  colliders: [
    { kind: 'box', at: DESK, w: 1.9, d: 0.9, turn: 0 },
    { kind: 'box', at: [-W + 0.5, 0.4], w: 0.6, d: 2.6, turn: 0 },
    { kind: 'circle', at: [W - 1.4, 2.2], r: 0.45 },
  ],
  spawn: { at: [-0.8, 0, L - 0.9], yaw: 0 },
  places: [{ id: 'mcgonagall-office', name: 'Professor McGonagall’s office', at: [0, 0], r: 4 }],
  light: { hemi: [0xffe8c8, 0x3a2a1e, 0.85], points: [[W - 1.0, 1.0, 0.4, 0xff9a50, 5], [0.6, 2.8, -1.4, 0xfff0d8, 4]] },
  poses: { desk: { at: [-1.4, 1.6, 2.2], look: [0.6, 1.0, -1.8] } },
  make(kit, { renderer, group, rt, tell, toast, props }) {
    const shell = boxRoom(kit, { W, L, H, wall: 'stonewarm', floor: 'board', windows: [{ z: -1.6, w: 1.0, h: 1.8, sill: 1.8 }], renderer, sconces: false });
    // the fire in the east wall’s other half
    const fireAt = fireplace(kit, { at: [W - 0.35, 0, 1.6], ry: -Math.PI / 2, w: 1.8, h: 1.7 });
    // the desk, her chair behind it, a chair before it for whoever is in trouble
    table(kit, { at: [DESK[0], 0, DESK[1]], ry: Math.PI / 2, len: 1.8, w: 0.85, top: 0.78, mat: 'darkoak' });
    chair(kit, { at: [DESK[0], 0, DESK[1] - 0.8], ry: 0, back: 1.3 });
    chair(kit, { at: [DESK[0] - 0.2, 0, DESK[1] + 0.9], ry: Math.PI });
    // the essays in two exact piles, the inkstand, a candle
    for (const [x, n] of [[-0.1, 9], [0.25, 4]]) for (let i = 0; i < n; i++) kit.box('parchment', DESK[0] + x, 0.78 + i * 0.008, DESK[1] + 0.05, 0.21, 0.007, 0.29);
    kit.box('iron', DESK[0] + 0.6, 0.78, DESK[1] - 0.15, 0.12, 0.05, 0.08);
    const lit = [candlestick(kit, { at: [DESK[0] - 0.65, 0.78, DESK[1] - 0.2], h: 0.2 })];
    // the tin of biscuits, tartan, its lid beside it
    kit.cyl(kit.paint('#7a1c22', { rough: 0.4, metal: 0.4 }), DESK[0] + 0.55, 0.78, DESK[1] + 0.2, 0.09, 0.09, 0.08, { seg: 16 });
    kit.cyl(kit.paint('#1f3a26', { rough: 0.4, metal: 0.4 }), DESK[0] + 0.78, 0.78, DESK[1] + 0.25, 0.095, 0.095, 0.012, { seg: 16 });
    for (let i = 0; i < 5; i++) kit.cyl(kit.paint('#b07a3a', { rough: 0.9 }), DESK[0] + 0.52 + (i % 2) * 0.05, 0.86 + i * 0.002, DESK[1] + 0.18 + (i - 2) * 0.02, 0.025, 0.025, 0.008, { seg: 10 });
    // the shelves along the west wall
    const shelves = bookcase(kit, { at: [-W + 0.25, 0, 0.4], ry: Math.PI / 2, w: 2.6, h: 2.9, shelves: 5 });
    const books = createBooks(shelves, { seed: 17, fill: 0.86 });
    group.add(books.mesh);
    // the chessboard by the fire, its game half played
    kit.cyl('darkoak', W - 1.4, 0, 2.2, 0.06, 0.18, 0.62, { seg: 10 });
    kit.box('darkoak', W - 1.4, 0.62, 2.2, 0.5, 0.03, 0.5);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2) kit.box(kit.paint('#e6dcc0', { rough: 0.5 }), W - 1.4 - 0.2 + i * 0.057, 0.651, 2.2 - 0.2 + j * 0.057, 0.056, 0.003, 0.056);
    for (let k = 0; k < 11; k++) kit.cyl(k % 2 ? 'darkoak' : kit.paint('#e6dcc0', { rough: 0.5 }), W - 1.4 - 0.2 + ((k * 3) % 8) * 0.057, 0.654, 2.2 - 0.2 + ((k * 5) % 8) * 0.057, 0.012, 0.018, 0.05, { seg: 8 });
    // her certificates on the north wall
    for (const x of [-1.6, -0.6]) picture(kit, { at: [x, 2.6, -L + 0.07], w: 0.5, h: 0.65 });
    const rug = flat(typeof document !== 'undefined' ? paintTartan(['#1f3a26', '#7a1c22', '#c9a24a', '#0e1a2a']) : null, { renderer, w: 2.4, h: 1.8, at: [-0.4, 0.01, 1.0], rx: -Math.PI / 2 });
    const prof = teacher({ rt, who: 'mcgonagall', at: [DESK[0] + 0.1, 0, DESK[1] - 1.0], yaw: 0, spot: 'mcgonagall-office', props: { ...props, room: 'mcgonagall-office' }, tell, toast, talk: [DESK[0] - 0.4, DESK[1] + 1.4], group });
    let biscuits = 0;
    return {
      tapers: [...shell.tapers, ...lit],
      fires: [{ at: fireAt, w: 0.9, h: 0.7, tongues: 4 }],
      flats: [rug],
      doors: [
        prof.door,
        {
          id: 'biscuits',
          at: [DESK[0] + 0.7, DESK[1] + 1.1],
          r: 0.7,
          verb: 'Take',
          name: 'A biscuit',
          act: () => toast(prof.here() ? (biscuits++ ? 'One, she said. She didn’t say it twice.' : 'She pushes the tin an inch toward you without looking up. Ginger, and hard enough to break a tooth on.') : biscuits++ ? 'You leave it. She counts them.' : 'The tin is shut, and she would know.'),
        },
      ],
      live: [
        prof.live,
        {
          dispose() {
            shell.windows?.dispose();
            books.dispose();
          },
        },
      ],
    };
  },
});
