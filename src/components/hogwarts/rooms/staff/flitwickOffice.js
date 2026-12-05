// Professor Flitwick’s office, through the little door at the front of the
// Charms classroom: a tall, narrow room in the west wing, too high for its
// owner and furnished for both sizes of visitor; a desk with a stack of
// books on its chair for him to stand on and a set of library steps on
// wheels; the walls shelved to the ceiling; a glass-fronted cabinet of the
// things that misbehaved in lessons and were kept (a teapot that bites, an
// umbrella that rains, a clock that runs backward on Tuesdays); a shelf of
// small cups won long ago for duelling, polished; a music stand by the
// window with a score open on it. Something to find: the cabinet’s labels.
//
//   default: commonRoom’s { id, name, build, spec }

import * as THREE from 'three';
import { chair, fireplace, table, bookcase } from '../parts/furniture';
import { commonRoom } from '../common/shared';
import { createBooks } from '../parts/shelves';
import { picture, candlestick } from '../common/dress';
import { boxRoom, teacher } from './shell';

const W = 3.2;
const L = 3.8;
const H = 5.2;
const DESK = [0.4, -1.5];
const CABINET = [-W + 0.35, 1.2];

// what the cabinet’s labels say, in his small neat hand, one a look
export const LABELS = [
  'Teapot. Third years, a Tuesday. Bites when poured. Do not pour.',
  'Umbrella. Charmed to keep the rain off; now keeps it on. Indoors.',
  'Mantel clock. Runs backward on Tuesdays only. Nobody has worked out why. Least of all the boy who did it.',
  'One feather. Levitated in a first lesson, all the way to the ceiling, where it stayed for a month.',
];

export default commonRoom({
  id: 'flitwick-office',
  name: 'Professor Flitwick’s office',
  bounds: { x0: -W + 0.5, x1: W - 0.5, z0: -L + 0.5, z1: L - 0.4 },
  colliders: [
    { kind: 'box', at: DESK, w: 1.7, d: 0.8, turn: 0 },
    { kind: 'box', at: CABINET, w: 0.6, d: 1.4, turn: 0 },
    { kind: 'box', at: [W - 0.3, -0.6], w: 0.5, d: 2.6, turn: 0 },
    { kind: 'circle', at: [1.8, 2.4], r: 0.35 },
  ],
  spawn: { at: [-0.6, 0, L - 0.8], yaw: 0 },
  places: [{ id: 'flitwick-office', name: 'Professor Flitwick’s office', at: [0, 0], r: 3.5 }],
  // (a light room: the window’s day, the fire’s warmth low, a lamp on the desk)
  light: { hemi: [0xfff0dc, 0x3a3026, 1.0], points: [[DESK[0], 1.6, DESK[1] + 0.2, 0xffe2b8, 4], [-W + 1.0, 0.9, -1.6, 0xffa860, 4], [1.8, 2.6, 2.2, 0xe8eeff, 3]] },
  poses: {
    desk: { at: [-0.9, 1.5, 2.2], look: [0.5, 1.0, -1.6] },
    cabinet: { at: [0.6, 1.4, 1.8], look: [CABINET[0], 1.2, CABINET[1]] },
  },
  make(kit, { renderer, group, rt, tell, toast, props }) {
    const shell = boxRoom(kit, { W, L, H, wall: 'ashlar', floor: 'board', windows: [{ z: 2.2, w: 1.0, h: 2.2, sill: 1.1 }], renderer, sconces: false });
    // the fire in the west wall’s far half
    const fireAt = fireplace(kit, { at: [-W + 0.35, 0, -1.6], ry: Math.PI / 2, w: 1.4, h: 1.3 });
    // the desk; his chair with the books stacked on it; a chair of ordinary height before it
    table(kit, { at: [DESK[0], 0, DESK[1]], ry: Math.PI / 2, len: 1.5, w: 0.75, top: 0.76, mat: 'darkoak' });
    chair(kit, { at: [DESK[0], 0, DESK[1] - 0.7], ry: 0, back: 1.1 });
    const spines = ['#6a1e1a', '#1e3a5a', '#3a4a22', '#5a3a1a', '#2a2a3a'];
    for (let i = 0; i < 5; i++) kit.box(kit.paint(spines[i], { rough: 0.7 }), DESK[0] + (i % 2) * 0.02 - 0.01, 0.48 + i * 0.075, DESK[1] - 0.7, 0.36 - i * 0.02, 0.07, 0.26 - (i % 3) * 0.02, { ry: (i % 3) * 0.08 - 0.06 });
    chair(kit, { at: [DESK[0] - 0.1, 0, DESK[1] + 0.85], ry: Math.PI });
    // on the desk: essays marked in green ink, a quill, an inkstand, a small brass bell
    for (let i = 0; i < 6; i++) kit.box('parchment', DESK[0] - 0.25, 0.76 + i * 0.008, DESK[1] + 0.05, 0.21, 0.007, 0.29, { ry: i * 0.04 });
    kit.box('iron', DESK[0] + 0.45, 0.76, DESK[1] - 0.12, 0.12, 0.05, 0.08);
    kit.add('brass', new THREE.LatheGeometry([[0.001, 0], [0.04, 0], [0.042, 0.01], [0.03, 0.05], [0.012, 0.07], [0.008, 0.1], [0.012, 0.11], [0.001, 0.115]].map(([r, y]) => new THREE.Vector2(r, y)), 14), { at: [DESK[0] + 0.5, 0.76, DESK[1] + 0.22] });
    const lit = [candlestick(kit, { at: [DESK[0] - 0.55, 0.76, DESK[1] - 0.2], h: 0.2 })];
    // the library steps on their wheels, by the shelves
    for (let s = 0; s < 4; s++) kit.box('oak', W - 0.85, 0, -2.6 + s * 0.22, 0.5, 0.25 * (4 - s), 0.22);
    // the shelves along the east wall to the ceiling
    const shelves = bookcase(kit, { at: [W - 0.25, 0, -0.6], ry: -Math.PI / 2, w: 2.6, h: H - 0.6, shelves: 8 });
    const books = createBooks(shelves, { seed: 23, fill: 0.9 });
    group.add(books.mesh);
    // the cabinet of kept things, glass-fronted, against the west wall
    const [cx, cz] = CABINET;
    kit.box('darkoak', cx, 0, cz, 0.5, 0.8, 1.3);
    kit.box('darkoak', cx, 1.8, cz, 0.52, 0.08, 1.34);
    for (const y of [0.8, 1.3]) kit.box('darkoak', cx, y, cz, 0.46, 0.03, 1.26);
    for (const z of [cz - 0.64, cz + 0.64]) kit.box('darkoak', cx + 0.23, 0.8, z, 0.05, 1.0, 0.05);
    const glass = kit.glow('#cfe0ea', 0.12, { transparent: true, opacity: 0.18 });
    kit.box(glass, cx + 0.25, 0.83, cz, 0.005, 0.95, 1.24);
    // (the teapot, the umbrella, the clock, the feather: each big enough to tell from arm's length through the glass)
    const china = kit.paint('#ece6da', { rough: 0.25 });
    const lathe = (pts, seg) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
    // the teapot: a round body with a blue band, its lid and knob, a spout and a handle (bottom shelf)
    const tp = [cx + 0.02, 0.83, cz - 0.38];
    kit.add(china, lathe([[0.001, 0], [0.07, 0.0], [0.11, 0.05], [0.12, 0.1], [0.1, 0.16], [0.06, 0.18], [0.001, 0.18]], 16), { at: tp });
    kit.cyl(kit.paint('#2a4a8a', { rough: 0.3 }), tp[0], tp[1] + 0.085, tp[2], 0.122, 0.122, 0.025, { seg: 16 });
    kit.add(china, new THREE.SphereGeometry(0.02, 8, 6), { at: [tp[0], tp[1] + 0.2, tp[2]] });
    kit.cyl(china, tp[0], tp[1] + 0.06, tp[2] - 0.11, 0.012, 0.022, 0.13, { seg: 8, rx: -0.9 });
    kit.add(china, new THREE.TorusGeometry(0.045, 0.012, 6, 12, Math.PI * 1.3).rotateZ(-0.65), { at: [tp[0], tp[1] + 0.1, tp[2] + 0.11], ry: Math.PI / 2 });
    // the umbrella, furled, leaning in its corner, its crook handle up
    const um = [cx - 0.02, 0.83, cz + 0.42];
    kit.cyl(kit.cloth('#1e2a4a', { sheen: 0.4 }), um[0], um[1] + 0.04, um[2], 0.045, 0.008, 0.32, { seg: 10, rx: 0.18 });
    kit.cyl('darkoak', um[0], um[1], um[2], 0.006, 0.006, 0.42, { seg: 5, rx: 0.18 });
    kit.add('darkoak', new THREE.TorusGeometry(0.03, 0.007, 5, 10, Math.PI), { at: [um[0], um[1] + 0.43, um[2] - 0.05], ry: Math.PI / 2 });
    // the mantel clock: an oak case with a white face looking out, its hands at a time that isn't now (top shelf)
    const ck = [cx + 0.02, 1.33, cz - 0.32];
    kit.box('darkoak', ck[0], ck[1], ck[2], 0.12, 0.24, 0.2);
    kit.add('darkoak', new THREE.CylinderGeometry(0.1, 0.1, 0.12, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(Math.PI / 2), { at: [ck[0], ck[1] + 0.24, ck[2]] });
    kit.cyl(kit.paint('#f2ead8', { rough: 0.5 }), ck[0] + 0.061, ck[1] + 0.16, ck[2], 0.075, 0.075, 0.005, { seg: 18, rz: Math.PI / 2 });
    kit.box('iron', ck[0] + 0.066, ck[1] + 0.16, ck[2] + 0.02, 0.004, 0.012, 0.05, { rx: 0.6 });
    kit.box('iron', ck[0] + 0.067, ck[1] + 0.17, ck[2], 0.004, 0.06, 0.008, { rx: -0.3 });
    kit.box('brass', ck[0], ck[1] - 0.005, ck[2], 0.14, 0.02, 0.22);
    // the feather, long and white, on a little brass stand
    const ft = [cx + 0.02, 1.33, cz + 0.32];
    kit.cyl('brass', ft[0], ft[1], ft[2], 0.035, 0.04, 0.02, { seg: 10 });
    kit.cyl('brass', ft[0], ft[1] + 0.02, ft[2], 0.004, 0.004, 0.08, { seg: 5 });
    const vane = new THREE.Shape();
    vane.moveTo(0, 0);
    vane.quadraticCurveTo(0.035, 0.1, 0.022, 0.26);
    vane.quadraticCurveTo(0.008, 0.33, 0, 0.34);
    vane.quadraticCurveTo(-0.022, 0.24, -0.026, 0.12);
    vane.quadraticCurveTo(-0.02, 0.04, 0, 0);
    const plume = kit.paint('#f6f4ee', { rough: 0.8, side: THREE.DoubleSide });
    kit.add(plume, new THREE.ShapeGeometry(vane, 6), { at: [ft[0], ft[1] + 0.08, ft[2]], ry: Math.PI / 2, rz: 0.25 });
    // the duelling cups on a shelf over the door, polished
    kit.box('darkoak', 0.6, 2.6, L - 0.18, 1.6, 0.04, 0.3);
    for (let i = 0; i < 5; i++) kit.add(i % 2 ? 'gold' : 'pewter', new THREE.LatheGeometry([[0.001, 0], [0.05, 0], [0.05, 0.01], [0.012, 0.03], [0.012, 0.08], [0.06, 0.12], [0.07, 0.2], [0.065, 0.2], [0.001, 0.13]].map(([r, y]) => new THREE.Vector2(r * (1 - (i % 3) * 0.12), y * (1 - (i % 3) * 0.12))), 14), { at: [-0.1 + i * 0.34, 2.64, L - 0.18] });
    // the music stand by the window, a score open on it
    kit.cyl('brass', 1.8, 0, 2.4, 0.01, 0.01, 1.1, { seg: 6 });
    for (let k = 0; k < 3; k++) kit.cyl('brass', 1.8 + Math.sin(k * 2.1) * 0.14, 0, 2.4 + Math.cos(k * 2.1) * 0.14, 0.006, 0.006, 0.2, { seg: 4, rx: Math.cos(k * 2.1) * 0.9, rz: -Math.sin(k * 2.1) * 0.9 });
    kit.box('brass', 1.8, 1.08, 2.4, 0.5, 0.32, 0.01, { rx: -0.35 });
    kit.box('parchment', 1.8, 1.1, 2.39, 0.44, 0.28, 0.004, { rx: -0.35 });
    // pictures: a choir in rows, a castle by a lake
    picture(kit, { at: [-0.8, 2.6, -L + 0.07], w: 0.9, h: 0.7 });
    picture(kit, { at: [1.0, 2.8, -L + 0.07], w: 0.6, h: 0.8 });
    const prof = teacher({ rt, who: 'flitwick', at: [DESK[0], 0.84, DESK[1] - 0.7], yaw: 0, spot: 'flitwick-office', props: { ...props, room: 'flitwick-office' }, tell, toast, talk: [DESK[0] - 0.4, DESK[1] + 1.5], group });
    let label = 0;
    return {
      tapers: [...shell.tapers, ...lit],
      fires: [{ at: fireAt, w: 0.7, h: 0.6, tongues: 3 }],
      doors: [prof.door, { id: 'cabinet', at: [cx + 1.0, cz], r: 0.8, verb: 'Read', name: 'The cabinet’s labels', act: () => toast(LABELS[label++ % LABELS.length]) }],
      live: [prof.live, { dispose: () => (shell.windows?.dispose(), books.dispose()) }],
    };
  },
});
