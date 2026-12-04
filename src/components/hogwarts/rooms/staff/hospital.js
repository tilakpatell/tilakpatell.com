// The hospital wing (the staff’s design, part two), off the first floor’s
// west landing: a long white ward, iron beds down both sides under tall
// windows, each with its locker and a screen to draw round it; at the far end
// the matron’s office door and her cabinet of bottles in rows, labelled; a
// bed made up as if somebody were expected. What only it has: the screens,
// the cabinet of remedies and the box of chocolate on the end locker (the
// matron prescribes it after a fright). Madam Pomfrey is here all day.
//
//   default: commonRoom’s { id, name, build, spec }    BEDS: [[x, z, side]]

import * as THREE from 'three';
import { commonRoom } from '../common/shared';
import { createJars } from '../parts/shelves';
import { boxRoom, limewash, plinth, teacher } from './shell';

const W = 6;
const L = 12;
const H = 6.4;
export const BEDS = [-8, -4, 0, 4, 8].flatMap((z) => [[-W + 1.3, z, -1], [W - 1.3, z, 1]]);

// an iron hospital bed: a frame, a white mattress and turned-down sheet, a pillow, the rails at head and foot
function ironBed(kit, { at, side }) {
  const [x, , z] = at;
  const head = x - side * 0.95;
  const white = kit.paint('#f2efe8', { rough: 0.95, scan: 'adobe', metres: 0.35, strength: 0.4 });
  kit.box('iron', x, 0.35, z, 1.9, 0.06, 0.95);
  kit.box(white, x, 0.41, z, 1.86, 0.16, 0.9);
  kit.box(kit.paint('#dfe6ee', { rough: 0.9, scan: 'adobe', metres: 0.3, strength: 0.4 }), x + side * 0.25, 0.57, z, 1.3, 0.03, 0.92);
  kit.box(white, head + side * 0.18, 0.57, z, 0.3, 0.12, 0.6);
  for (const end of [head, x + side * 0.95]) {
    const tall = end === head ? 1.05 : 0.8;
    for (const dz of [-0.45, 0.45]) kit.cyl('iron', end, 0, z + dz, 0.02, 0.02, tall, { seg: 6 });
    kit.cyl('iron', end, tall, z - 0.45, 0.015, 0.015, 0.9, { seg: 6, rx: Math.PI / 2 });
    for (let i = 1; i < 4; i++) kit.cyl('iron', end, 0.35 + i * (tall - 0.35) / 4, z - 0.45, 0.008, 0.008, 0.9, { seg: 4, rx: Math.PI / 2 });
  }
  // the locker by the head, a jug of water on it
  kit.box('oak', head - side * 0.05, 0, z + 0.75, 0.45, 0.75, 0.4);
  kit.cyl(kit.paint('#c8d8e0', { rough: 0.1 }), head - side * 0.05, 0.75, z + 0.75, 0.05, 0.06, 0.16, { seg: 10 });
}

// a folding screen of three white cloth leaves in a wooden frame, half drawn
function screen(kit, { at, ry }) {
  const cloth = kit.paint('#e8e4da', { rough: 0.95, side: THREE.DoubleSide, scan: 'adobe', metres: 0.3, strength: 0.45 });
  for (let i = 0; i < 3; i++) {
    const a = ry + (i - 1) * 0.5;
    const [x, z] = [at[0] + Math.cos(ry) * (i - 1) * 0.62, at[2] - Math.sin(ry) * (i - 1) * 0.62];
    kit.box(cloth, x, 0.25, z, 0.6, 1.45, 0.01, { ry: a });
    kit.box('oak', x, 1.7, z, 0.62, 0.04, 0.03, { ry: a });
    kit.box('oak', x, 0.2, z, 0.62, 0.04, 0.03, { ry: a });
  }
}

export default commonRoom({
  id: 'hospital',
  name: 'The hospital wing',
  bounds: { x0: -W + 0.5, x1: W - 0.5, z0: -L + 0.5, z1: L - 0.5 },
  colliders: [
    ...BEDS.map(([x, z]) => ({ kind: 'box', at: [x, z], w: 2.0, d: 1.0, turn: 0 })),
    { kind: 'box', at: [0, -L + 0.6], w: 3.0, d: 0.7, turn: 0 },
  ],
  spawn: { at: [0, 0, L - 1.2], yaw: 0 },
  places: [{ id: 'hospital', name: 'The hospital wing', at: [0, 0], r: 12 }],
  light: { hemi: [0xf4f0e8, 0x40403a, 1.0], points: [[0, 5, -6, 0xfff8ee, 5], [0, 5, 5, 0xf8f0e4, 5]] },
  poses: {
    ward: { at: [0, 2.2, L - 1.2], look: [0, 1.0, -L + 1] },
    cabinet: { at: [1.6, 1.6, -L + 4.5], look: [0, 1.4, -L + 0.3] },
  },
  make(kit, { renderer, group, rt, tell, toast, props }) {
    const shell = boxRoom(kit, { W, L, H, wall: limewash(kit, '#d8cfbc'), floor: 'flags', ceiling: limewash(kit, '#e0d8c6'), beams: false, windows: [-8, -4, 0, 4, 8].map((z) => ({ z: z - 2, w: 1.4, h: 3.6, sill: 1.4 })), renderer, panelWalls: 'ns', panel: 1.1 });
    plinth(kit, { W, L, walls: 'we' });
    for (const [x, z, side] of BEDS) ironBed(kit, { at: [x, 0, z], side });
    screen(kit, { at: [-W + 2.6, 0, -2.0], ry: Math.PI / 2 });
    screen(kit, { at: [W - 2.6, 0, 6.0], ry: -Math.PI / 2 });
    // the cabinet of remedies at the far end, glass-fronted, its bottles in rows
    kit.box('darkoak', 0, 0, -L + 0.4, 3.0, 2.4, 0.5);
    const shelves = [0.5, 1.0, 1.5, 2.0].map((y) => ({ at: [0, y, -L + 0.65], ry: 0, w: 2.7, h: 0.45 }));
    for (const s of shelves) kit.box('oak', 0, s.at[1] - 0.03, -L + 0.6, 2.8, 0.03, 0.4);
    const jars = createJars(shelves, { seed: 41 });
    group.add(jars.group);
    // her desk by the door to her office, the box of chocolate on the end locker
    kit.box('darkoak', -W + 0.06, 0, -L + 2.2, 0.12, 2.3, 1.1);
    kit.box(kit.paint('#5a2a14', { rough: 0.6 }), W - 1.35, 0.75, -8 + 0.75, 0.24, 0.05, 0.16);
    kit.box(kit.paint('#c9a24a', { rough: 0.4, metal: 0.6 }), W - 1.35, 0.8, -8 + 0.75, 0.24, 0.005, 0.16);
    const prof = teacher({ rt, who: 'pomfrey', at: [1.2, 0, -L + 2.0], yaw: 0.3, spot: 'hospital', props: { ...props, room: 'hospital' }, tell, toast, talk: [1.4, -L + 3.6], group });
    let eaten = 0;
    return {
      tapers: shell.tapers,
      doors: [
        prof.door,
        { id: 'chocolate', at: [W - 2.2, -8 + 1.4], r: 0.8, verb: 'Take', name: 'A square of chocolate', act: () => toast(eaten++ ? 'One square is a remedy. Two is a habit. She is looking at you.' : 'Dark, a little bitter, and warmer all the way down than chocolate should be. You feel better about everything.') },
        { id: 'cabinet', at: [0, -L + 1.6], r: 1.0, verb: 'Read', name: 'The cabinet’s labels', act: () => toast('Bone-knit. A warming draught. Essence of something blue. A bottle labelled only “Do NOT” in her hand, underlined twice.') },
      ],
      live: [
        prof.live,
        {
          dispose() {
            shell.windows?.dispose();
            jars.dispose();
          },
        },
      ],
    };
  },
});
