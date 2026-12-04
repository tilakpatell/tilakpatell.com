// The Muggle Studies classroom (the staff’s design, part two), off the
// second floor’s east landing: a bright square room, desks in a horseshoe
// round a table of things from the other side of the wall, each on a little
// card: a telephone with a dial, a plug and a socket on a board, a toaster, a
// wireless, a bicycle leaning against the wall with its bell. What there is
// to do: pick up the telephone, ring the bell. Professor Burbage teaches here.
//
//   default: commonRoom’s { id, name, build, spec }    THINGS: what is on the table, and what it does

import * as THREE from 'three';
import { bench, table } from '../parts/furniture';
import { commonRoom, flat, paintChalk } from '../common/shared';
import { boxRoom, limewash, teacher } from './shell';

const W = 6;
const L = 6.5;
const H = 5;
const SHOW = [0, -1.2];

export const THINGS = {
  telephone: 'You lift it. A hum, then a voice very far off: “Hello? Is that the plumber?” You put it down, gently.',
  bell: 'Ring ring. It is the most cheerful sound in the castle and nobody here knows why.',
  toaster: 'You push the lever down. Nothing happens, and then, two minutes later, everything happens at once.',
};

export default commonRoom({
  id: 'muggles',
  name: 'The Muggle Studies classroom',
  bounds: { x0: -W + 0.5, x1: W - 0.5, z0: -L + 0.5, z1: L - 0.5 },
  colliders: [
    { kind: 'box', at: SHOW, w: 2.6, d: 1.2, turn: 0 },
    ...[[-4, 0, Math.PI / 2], [4, 0, Math.PI / 2], [0, 3.2, 0]].map(([x, z, t]) => ({ kind: 'box', at: [x, z], w: t ? 1.0 : 4.0, d: t ? 4.0 : 1.0, turn: 0 })),
    { kind: 'box', at: [-W + 0.4, -3.6], w: 0.5, d: 1.8, turn: 0 },
  ],
  spawn: { at: [0, 0, L - 1.0], yaw: 0 },
  places: [{ id: 'muggles', name: 'The Muggle Studies classroom', at: [0, 0], r: 6 }],
  light: { hemi: [0xfff8e8, 0x4a4030, 1.25], points: [[0, 3.8, 0, 0xfff4e0, 6], [3, 3, -3, 0xffffff, 4]] },
  poses: { table: { at: [1.6, 1.7, 2.0], look: [0, 0.9, -1.4] }, bicycle: { at: [-2.2, 1.4, -1.0], look: [-W + 0.4, 0.6, -3.6] } },
  make(kit, { renderer, group, rt, tell, toast, props }) {
    const shell = boxRoom(kit, { W, L, H, wall: limewash(kit), floor: 'board', windows: [-3, 2].map((z) => ({ z, w: 1.6, h: 2.6, sill: 1.1 })), renderer, panel: 1.0 });
    // the horseshoe of desks round the show table
    table(kit, { at: [-4, 0, 0], ry: 0, len: 4, w: 0.8, top: 0.76, mat: 'oak' });
    table(kit, { at: [4, 0, 0], ry: 0, len: 4, w: 0.8, top: 0.76, mat: 'oak' });
    table(kit, { at: [0, 0, 3.2], ry: Math.PI / 2, len: 4, w: 0.8, top: 0.76, mat: 'oak' });
    bench(kit, { at: [-4.7, 0, 0], ry: 0, len: 4, mat: 'oak' });
    bench(kit, { at: [4.7, 0, 0], ry: 0, len: 4, mat: 'oak' });
    bench(kit, { at: [0, 0, 3.9], ry: Math.PI / 2, len: 4, mat: 'oak' });
    table(kit, { at: [SHOW[0], 0, SHOW[1]], ry: Math.PI / 2, len: 2.4, w: 1.0, top: 0.8, mat: 'darkoak' });
    const y = 0.8;
    // the telephone: a squat black body, its dial, its handset across the top on a curly cord
    const black = kit.paint('#151515', { rough: 0.25 });
    kit.box(black, -0.8, y, SHOW[1], 0.2, 0.1, 0.22);
    kit.cyl(kit.paint('#d8d0c0', { rough: 0.4 }), -0.8, y + 0.1, SHOW[1] + 0.06, 0.06, 0.06, 0.01, { seg: 16, rx: -0.5 });
    kit.add(black, new THREE.CapsuleGeometry(0.025, 0.18, 4, 8).rotateZ(Math.PI / 2), { at: [-0.8, y + 0.15, SHOW[1] - 0.04] });
    kit.add(black, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 30 }, (_, i) => new THREE.Vector3(-0.7 + i * 0.008, y + 0.04 + Math.sin(i * 1.2) * 0.012, SHOW[1] - 0.12 + Math.cos(i * 1.2) * 0.012))), 60, 0.004, 4), {});
    // the plug and the socket on a board
    kit.box('board', -0.2, y, SHOW[1], 0.3, 0.02, 0.22);
    kit.box(kit.paint('#f0ece2', { rough: 0.3 }), -0.2, y + 0.02, SHOW[1] - 0.04, 0.1, 0.03, 0.1);
    kit.box(kit.paint('#f0ece2', { rough: 0.3 }), -0.14, y + 0.02, SHOW[1] + 0.06, 0.06, 0.04, 0.05);
    for (const dx of [-0.02, 0, 0.02]) kit.box('brass', -0.14 + dx, y + 0.06, SHOW[1] + 0.06, 0.005, 0.02, 0.005);
    // the toaster, chrome, two slots
    kit.box(kit.paint('#c8ccd0', { rough: 0.15, metal: 1 }), 0.35, y, SHOW[1], 0.26, 0.18, 0.14);
    for (const dx of [-0.05, 0.05]) kit.box(black, 0.35 + dx, y + 0.18, SHOW[1], 0.03, 0.005, 0.11);
    // the wireless: a wooden cabinet, its speaker cloth, two knobs
    kit.box('oak', 0.85, y, SHOW[1], 0.34, 0.26, 0.18);
    kit.box(kit.paint('#8a7a5a', { rough: 1 }), 0.85, y + 0.08, SHOW[1] + 0.091, 0.24, 0.14, 0.005);
    for (const dx of [-0.08, 0.08]) kit.cyl(black, 0.85 + dx, y + 0.035, SHOW[1] + 0.095, 0.015, 0.015, 0.02, { seg: 10, rx: Math.PI / 2 });
    // the bicycle against the west wall: two wheels, a frame, the bars and the bell
    const bx = -W + 0.4;
    for (const dz of [-0.55, 0.55]) {
      kit.add('iron', new THREE.TorusGeometry(0.33, 0.02, 6, 28).rotateY(Math.PI / 2), { at: [bx, 0.35, -3.6 + dz] });
      for (let s = 0; s < 8; s++) kit.cyl('pewter', bx, 0.35, -3.6 + dz, 0.003, 0.003, 0.64, { seg: 3, rx: (s / 8) * Math.PI, ry: Math.PI / 2 });
    }
    const red = kit.paint('#8a1c1c', { rough: 0.35, metal: 0.4 });
    kit.cyl(red, bx, 0.35, -4.15, 0.018, 0.018, 0.8, { seg: 6, rx: -1.0 });
    kit.cyl(red, bx, 0.35, -3.05, 0.018, 0.018, 0.75, { seg: 6, rx: 0.95 });
    kit.cyl(red, bx, 0.98, -3.6, 0.018, 0.018, 0.6, { seg: 6, rx: Math.PI / 2 });
    kit.cyl('pewter', bx, 1.05, -3.1, 0.012, 0.012, 0.5, { seg: 6, rz: Math.PI / 2 });
    kit.add('brass', new THREE.SphereGeometry(0.03, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), { at: [bx + 0.12, 1.06, -3.1] });
    kit.box(black, bx, 1.0, -3.95, 0.14, 0.05, 0.24);
    const board = flat(typeof document !== 'undefined' ? paintChalk('Electricity', ['It lives in the walls', 'It comes out of the holes', 'Do not put a fork in it', 'They manage without wands', 'They manage remarkably well']) : null, { renderer, w: 3.2, h: 2.1, at: [0, 2.0, -L + 0.06] });
    const prof = teacher({ rt, who: 'burbage', at: [1.6, 0, -L + 1.8], yaw: -0.3, spot: 'muggles', props: { ...props, room: 'muggles' }, tell, toast, talk: [1.6, -L + 3.2], group });
    return {
      tapers: shell.tapers,
      flats: [board],
      doors: [
        prof.door,
        { id: 'telephone', at: [-0.8, SHOW[1] + 1.1], r: 0.6, verb: 'Pick up', name: 'The telephone', act: () => toast(THINGS.telephone) },
        { id: 'toaster', at: [0.35, SHOW[1] + 1.1], r: 0.6, verb: 'Try', name: 'The toaster', act: () => toast(THINGS.toaster) },
        { id: 'bell', at: [-W + 1.3, -3.2], r: 0.8, verb: 'Ring', name: 'The bicycle’s bell', act: () => toast(THINGS.bell) },
      ],
      live: [prof.live, { dispose: () => shell.windows?.dispose() }],
    };
  },
});
