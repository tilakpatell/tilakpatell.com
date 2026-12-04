// The Transfiguration classroom (the staff’s design, part two): a long
// stone room on the fourth floor’s east side, the desks in straight rows as
// she likes them, a matchstick laid square on every desk, the professor’s
// desk on a low step at the front with the board behind it; and what only
// this room has: the cabinet of things caught halfway (a teapot with a tail,
// a cushion with ears, a goblet on legs), the row of brass cages along the
// west wall with what was a slipper last week in one of them, and the door
// at the back to her office. Something to find: a snuffbox on the cabinet
// that is still, if you look closely, a beetle.
//
//   default: commonRoom’s { id, name, build, spec }    DESKS: [[x, z]] the pupils’ places

import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { bench, table } from '../parts/furniture';
import { commonRoom, flat, paintChalk } from '../common/shared';
import { instanced } from '../kit';
import { picture } from '../common/dress';
import { boxRoom, teacher } from './shell';
import { classDoor } from './lessonDoor';

const W = 7;
const L = 9.5;
const H = 6.2;
const DAIS = { z0: -L, z1: -L + 3.2, y: 0.2 };
export const DESKS = [-1.2, 1.6, 4.4].flatMap((z) => [-3.4, 3.4].map((x) => [x, z]));
const CAGES = [-6, -3.6, -1.2];
const CABINET = [-W + 0.5, 4.6];

const floorAt = (x, z) => (z < DAIS.z1 ? DAIS.y : 0);

// a teapot, a goblet and a cushion, each part of the way into something else
function halfway(kit) {
  const china = kit.paint('#e8e0d0', { rough: 0.35 });
  const fur = kit.paint('#8a6a4a', { rough: 1 });
  const [cx, cz] = [CABINET[0] - 0.12, CABINET[1]];
  const shelf = (i) => 0.9 + i * 0.6; // (each shelf’s top)
  // the teapot: its body, spout, lid, and a striped tail out of its back curling over the shelf’s edge
  kit.add(china, new THREE.LatheGeometry([[0.001, 0], [0.09, 0.01], [0.12, 0.08], [0.1, 0.16], [0.05, 0.19], [0.001, 0.2]].map(([r, y]) => new THREE.Vector2(r, y)), 14), { at: [cx + 0.15, shelf(0), cz - 0.6] });
  kit.add(china, new THREE.CylinderGeometry(0.015, 0.025, 0.14, 8).rotateZ(-0.9), { at: [cx + 0.28, shelf(0) + 0.1, cz - 0.6] });
  const tail = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0, 0], [-0.1, 0.05, 0], [-0.16, -0.06, 0.04], [-0.12, -0.2, 0.08]].map((p) => new THREE.Vector3(...p))), 16, 0.018, 6);
  kit.add(fur, tail, { at: [cx + 0.05, shelf(0) + 0.08, cz - 0.6], ry: Math.PI / 2 });
  // the goblet, stood on four thin legs where its foot was
  kit.add('pewter', new THREE.LatheGeometry([[0.001, 0.12], [0.03, 0.13], [0.012, 0.16], [0.06, 0.24], [0.065, 0.32], [0.06, 0.32], [0.001, 0.25]].map(([r, y]) => new THREE.Vector2(r, y)), 12), { at: [cx + 0.15, shelf(1), cz] });
  for (const a of [0.4, 2, 3.6, 5.2]) kit.add(fur, new THREE.CylinderGeometry(0.008, 0.006, 0.13, 5).rotateZ(0.2).rotateY(a), { at: [cx + 0.15 + Math.sin(a) * 0.03, shelf(1) + 0.065, cz + Math.cos(a) * 0.03] });
  // the cushion with a cat’s ears and a ruff of fur along one edge
  kit.add(kit.paint('#5a2a5a', { rough: 0.95 }), new THREE.BoxGeometry(0.32, 0.1, 0.32).translate(0, 0.05, 0), { at: [cx + 0.18, shelf(2), cz + 0.55] });
  for (const s of [-1, 1]) kit.add(fur, new THREE.ConeGeometry(0.04, 0.09, 4).translate(0, 0.045, 0), { at: [cx + 0.18 + s * 0.09, shelf(2) + 0.1, cz + 0.45] });
  // the snuffbox that is still a beetle at one corner
  kit.box('brass', cx + 0.1, shelf(1), cz + 0.5, 0.1, 0.04, 0.07);
  kit.add(kit.paint('#1a2a1a', { rough: 0.3, metal: 0.3 }), new THREE.SphereGeometry(0.03, 8, 6).scale(1, 0.5, 1.3), { at: [cx + 0.1, shelf(1) + 0.04, cz + 0.55] });
}

export default commonRoom({
  id: 'transfiguration',
  name: 'The Transfiguration classroom',
  bounds: { x0: -W + 0.5, x1: W - 0.5, z0: -L + 0.5, z1: L - 0.5 },
  floorAt,
  colliders: [
    ...DESKS.map(([x, z]) => ({ kind: 'box', at: [x, z + 0.3], w: 3.6, d: 1.3, turn: 0 })),
    { kind: 'box', at: [0, -L + 1.6], w: 2.8, d: 1.0, turn: 0 },
    { kind: 'box', at: [CABINET[0] + 0.1, CABINET[1]], w: 0.6, d: 2.2, turn: 0 },
    ...CAGES.map((z) => ({ kind: 'circle', at: [-W + 0.6, z], r: 0.45 })),
  ],
  spawn: { at: [0, 0, L - 1.2], yaw: 0 },
  places: [{ id: 'transfiguration', name: 'The Transfiguration classroom', at: [0, 0], r: 9 }],
  light: { hemi: [0xf0ece0, 0x3a342a, 1.1], points: [[0, 4.4, -5, 0xfff0d8, 7], [-3, 3.6, 3, 0xffe8c8, 5], [4, 3.6, 3, 0xe8f0ff, 4]] },
  poses: {
    class: { at: [0, 2.8, L - 1.2], look: [0, 1.2, -L + 1] },
    cabinet: { at: [-3.4, 1.6, 3], look: [-W + 0.5, 1.4, 4.8] },
    desk: { at: [1.6, 1.7, -2.6], look: [0, 1.3, -L + 1.4] },
  },
  make(kit, { renderer, group, rt, tell, toast, props, enter, lesson }) {
    const shell = boxRoom(kit, { W, L, H, wall: 'ashlar', floor: 'board', windows: [-5, 0, 5].map((z) => ({ z, w: 1.8, h: 3.4, sill: 1.3 })), renderer });
    // the step the front of the room stands on, and her desk on it
    kit.box('oak', 0, DAIS.y - 0.3, (DAIS.z0 + DAIS.z1) / 2, W * 2, 0.3, DAIS.z1 - DAIS.z0);
    table(kit, { at: [0, DAIS.y, -L + 1.6], ry: Math.PI / 2, len: 2.6, w: 0.9, top: 0.8, mat: 'darkoak' });
    // the rows, a matchstick laid square on every place
    const matches = [];
    for (const [x, z] of DESKS) {
      table(kit, { at: [x, 0, z], ry: Math.PI / 2, len: 3.4, w: 0.7, top: 0.76, mat: 'oak' });
      bench(kit, { at: [x, 0, z + 0.62], ry: Math.PI / 2, len: 3.4, mat: 'oak' });
      for (let i = 0; i < 3; i++) matches.push({ at: [x - 1.1 + i * 1.1, 0.765, z + 0.06], ry: Math.PI / 2, s: [1, 1, 1] });
    }
    const matchGeo = new THREE.BoxGeometry(0.006, 0.006, 0.05);
    const matchMat = new MeshStandardNodeMaterial({ color: '#c8a46a', roughness: 0.8 });
    const headGeo = new THREE.SphereGeometry(0.006, 6, 4).translate(0, 0, 0.026);
    const headMat = new MeshStandardNodeMaterial({ color: '#8a1a14', roughness: 0.6 });
    group.add(instanced(matchGeo, matchMat, matches), instanced(headGeo, headMat, matches));
    // the cabinet of halfway things, its shelves and its glass front
    // (open-fronted: its back, its two sides, its top and its plinth, the shelves between)
    kit.box('darkoak', CABINET[0] - 0.22, 0, CABINET[1], 0.05, 2.6, 2.0);
    for (const s of [-1, 1]) kit.box('darkoak', CABINET[0], 0, CABINET[1] + s * 0.98, 0.5, 2.6, 0.05);
    kit.box('darkoak', CABINET[0], 2.55, CABINET[1], 0.56, 0.08, 2.06);
    kit.box('darkoak', CABINET[0], 0, CABINET[1], 0.5, 0.86, 2.0);
    for (let i = 0; i < 3; i++) kit.box('oak', CABINET[0], 0.86 + i * 0.6, CABINET[1], 0.46, 0.04, 1.92);
    halfway(kit);
    // the cages: brass bars round a floor, a ring top, on a stand, and what is in them
    for (const [i, z] of CAGES.entries()) {
      const x = -W + 0.6;
      kit.box('darkoak', x, 0, z, 0.6, 0.9, 0.6);
      for (let b = 0; b < 14; b++) {
        const a = (b / 14) * Math.PI * 2;
        kit.cyl('brass', x + Math.sin(a) * 0.25, 0.9, z + Math.cos(a) * 0.25, 0.006, 0.006, 0.6, { seg: 4 });
      }
      kit.add('brass', new THREE.TorusGeometry(0.25, 0.012, 4, 20).rotateX(Math.PI / 2), { at: [x, 1.5, z] });
      kit.add('brass', new THREE.SphereGeometry(0.26, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), { at: [x, 1.5, z], scale: [1, 0.5, 1] });
      // (a white rabbit that was a slipper; a hedgehog that was a pincushion; a tortoise that was a teapot)
      const tone = ['#efe9e0', '#6a5a46', '#5a6a3a'][i];
      kit.add(kit.paint(tone, { rough: 1 }), new THREE.SphereGeometry(0.11, 10, 8).scale(1.2, 0.8, 1), { at: [x, 0.99, z] });
    }
    // the board: today’s change, in her hand
    const board = flat(typeof document !== 'undefined' ? paintChalk('Matchstick to needle', ['Look at the match until you know it', 'See the needle it will be', 'The word, then the wand', 'Silver, sharp, with an eye', 'A needle is not a nail']) : null, { renderer, w: 3.4, h: 2.2, at: [0, 2.3, -L + 0.06] });
    // the door to her office, at the back of the dais on the west side
    kit.box('darkoak', -W + 0.06, DAIS.y, -L + 2.4, 0.12, 2.3, 1.1);
    kit.box('iron', -W + 0.14, DAIS.y + 1.05, -L + 2.75, 0.04, 0.06, 0.06);
    for (const [z, y] of [[-6, 3.6], [6, 3.8]]) picture(kit, { at: [-W + 0.07, y, z], ry: Math.PI / 2, w: 1.0, h: 1.2 });
    const prof = teacher({ rt, who: 'mcgonagall', at: [0.4, DAIS.y, -L + 0.9], yaw: 0, spot: 'transfiguration', props: { ...props, room: 'transfiguration' }, tell, toast, talk: [0.4, -L + 3.6], group });
    let beetle = false;
    let cage = 0;
    return {
      tapers: shell.tapers,
      flats: [board],
      lessons: { transfiguration: { at: [DESKS[0][0] + 1.1, 0, DESKS[0][1] + 0.6], yaw: 0 } },
      doors: [
        prof.door,
        classDoor({ id: 'transfiguration', subject: 'transfiguration', name: 'Transfiguration: matchstick to needle', at: [DESKS[0][0] + 1.1, DESKS[0][1] + 1.0], spot: [DESKS[0][0] + 1.1, 0, DESKS[0][1] + 0.6], yaw: 0, teacher: 'Professor McGonagall', lesson, toast, props }),
        { id: 'office', at: [-W + 1.0, -L + 2.4], r: 1.1, verb: 'Knock at', name: 'Professor McGonagall’s office', act: () => enter('mcgonagall-office') },
        {
          id: 'snuffbox',
          at: [CABINET[0] + 1.0, CABINET[1] + 0.5],
          r: 0.9,
          verb: 'Look at',
          name: 'The snuffbox',
          act: () => {
            toast(beetle ? 'It has six legs now. Somebody in the fifth year has a lot of explaining to do.' : 'A silver snuffbox. One corner of the lid is shiny, black and has feelers.');
            beetle = true;
          },
        },
        {
          id: 'cages',
          at: [-W + 1.5, -3.6],
          r: 1.0,
          verb: 'Look in',
          name: 'The cages',
          act: () => toast(['A white rabbit with a sole where its tummy should be. It was a slipper until Tuesday.', 'A hedgehog with pins in it. Its own, now, mostly.', 'A tortoise with a lid. It whistles when it’s cross.'][cage++ % 3]),
        },
      ],
      live: [
        prof.live,
        {
          dispose() {
            shell.windows?.dispose();
            matchGeo.dispose();
            matchMat.dispose();
            headGeo.dispose();
            headMat.dispose();
          },
        },
      ],
    };
  },
});
