// The Arithmancy classroom (the staff’s design, part two), at the top of the
// small tower at the west wing’s end: a round room lined with slate boards
// covered in squares of numbers, and in the middle what only it has: a great
// counting frame of brass rods and coloured beads taller than a person, and a
// floor laid as a number square, nine flags each with its figure cut in. What
// there is to do: walk the square and add up a row. Professor Vector
// teaches here.
//
//   default: commonRoom’s { id, name, build, spec }    SQUARE: the floor’s figures, every row and column summing to 15

import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { commonRoom, roundWalls, flat, paintChalk } from '../common/shared';
import { instanced } from '../kit';
import { teacher } from './shell';

const R = 4.6;
const H = 4.8;
export const SQUARE = [
  [2, 7, 6],
  [9, 5, 1],
  [4, 3, 8],
];

// a flag of the floor with its figure cut in
function paintFlag(n) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#8a8478';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 600; i++) {
    g.fillStyle = `rgba(${50 + Math.random() * 80},${50 + Math.random() * 70},${40 + Math.random() * 60},0.15)`;
    g.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  g.strokeStyle = '#4a4438';
  g.lineWidth = 4;
  g.strokeRect(2, 2, 124, 124);
  g.fillStyle = '#3a3428';
  g.font = 'bold 72px Georgia, serif';
  g.textAlign = 'center';
  g.fillText(String(n), 64, 90);
  return c;
}

export default commonRoom({
  id: 'arithmancy',
  name: 'The Arithmancy classroom',
  bounds: { x0: -R + 1.1, x1: R - 1.1, z0: -R + 1.1, z1: R - 0.8 },
  colliders: [{ kind: 'box', at: [0, -2.4], w: 2.0, d: 0.5, turn: 0 }],
  spawn: { at: [0, 0, R - 1.0], yaw: 0 },
  places: [{ id: 'arithmancy', name: 'The Arithmancy classroom', at: [0, 0], r: R }],
  light: { hemi: [0xe8ecf4, 0x34363a, 1.05], points: [[0, 3.4, 0, 0xf4f0e8, 6]] },
  poses: { frame: { at: [0.6, 1.5, 1.6], look: [0, 1.2, -2.4] } },
  make(kit, { renderer, group, rt, tell, toast, props }) {
    roundWalls(kit, { r: R, h: H, mat: 'ashlar', gaps: [], segs: 20 });
    kit.cyl('flags', 0, -0.3, 0, R + 0.4, R + 0.4, 0.3, { seg: 24 });
    kit.cyl('roofoak', 0, H, 0, R + 0.4, R + 0.4, 0.3, { seg: 24 });
    // the counting frame: two posts, eight brass rods, beads in three colours (instanced)
    for (const x of [-1.0, 1.0]) kit.box('darkoak', x, 0, -2.4, 0.12, 2.4, 0.3);
    kit.box('darkoak', 0, 2.35, -2.4, 2.2, 0.12, 0.3);
    const beads = [];
    const colours = [];
    for (let r = 0; r < 8; r++) {
      const y = 0.45 + r * 0.24;
      kit.cyl('brass', 0, y, -2.4, 0.01, 0.01, 1.9, { seg: 6, rz: Math.PI / 2 });
      for (let b = 0; b < 10; b++) {
        beads.push({ at: [-0.85 + b * 0.075 + ((r * 3) % 5) * 0.09 * (b > 5 ? 1 : 0), y, -2.4], rz: Math.PI / 2, s: 1 });
        colours.push(['#a63a2a', '#d8c08a', '#2a5a8a'][(r + (b > 5 ? 1 : 0)) % 3]);
      }
    }
    const beadGeo = new THREE.SphereGeometry(0.04, 10, 8).scale(1, 0.75, 1);
    const beadMat = new MeshStandardNodeMaterial({ color: 0xffffff, roughness: 0.35 });
    group.add(instanced(beadGeo, beadMat, beads, { colours }));
    // the number square in the floor, a flag a figure
    const flags = [];
    SQUARE.forEach((row, i) =>
      row.forEach((n, j) => {
        if (typeof document === 'undefined') return;
        flags.push(flat(paintFlag(n), { renderer, w: 0.86, h: 0.86, at: [(j - 1) * 0.9, 0.005, 0.6 + (i - 1) * 0.9], rx: -Math.PI / 2 }));
      }),
    );
    // the boards round the wall, squares of figures on them
    const boards = [];
    for (const [a, title, lines] of [
      [Math.PI - 0.9, 'Squares', ['2 7 6', '9 5 1', '4 3 8', 'Every way: fifteen']],
      [Math.PI + 0.9, 'Your name', ['Its letters, as numbers', 'Added, then added again', 'Until one figure is left', 'That figure is you']],
    ])
      boards.push(flat(typeof document !== 'undefined' ? paintChalk(title, lines) : null, { renderer, w: 1.8, h: 1.2, at: [Math.sin(a) * (R - 0.33), 2.1, Math.cos(a) * (R - 0.33)], ry: a + Math.PI }));
    const prof = teacher({ rt, who: 'vector', at: [1.7, 0, -1.6], yaw: -0.5, spot: 'arithmancy', props: { ...props, room: 'arithmancy' }, tell, toast, talk: [1.2, -0.4], group });
    let walked = 0;
    return {
      flats: [...flags, ...boards],
      doors: [
        prof.door,
        {
          id: 'square',
          at: [0, 0.6],
          r: 1.1,
          verb: 'Add up',
          name: 'The square in the floor',
          act: () => toast(['Two, seven, six: fifteen. Nine, five, one: fifteen. You check a diagonal. Fifteen.', 'Four, five, six down the middle the other way. Fifteen. The floor seems pleased with itself.'][walked++ % 2]),
        },
      ],
      live: [prof.live, { dispose: () => (beadGeo.dispose(), beadMat.dispose()) }],
    };
  },
});
