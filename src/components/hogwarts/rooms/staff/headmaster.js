// The Headmaster’s office (the staff’s design, part two), behind the stone
// gargoyle on the seventh floor and up its turning stair: a round room, the
// stair’s head in the floor by the door, the great desk on a step at the far
// side under a tall window, and round the walls the portraits of the heads
// before, dozing in their frames. What only it has: the spindly tables of
// silver instruments that turn and tick and puff, the empty golden perch with
// one red-gold feather under it, and on a high shelf an old patched hat that
// remembers every head it has sat on. Dumbledore is here when his day has him
// here (rules/people.js): mornings, and after the evening on the tower.
//
//   default: commonRoom’s { id, name, build, spec }    INSTRUMENTS: [[x, z]]

import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { chair, table, throne } from '../parts/furniture';
import { commonRoom, roundWalls } from '../common/shared';
import { picture } from '../common/dress';
import { createBooks } from '../parts/shelves';
import { LINES, NAMES } from '../../rules/lines';
import { teacher } from './shell';

const R = 6.5;
const H = 6.0;
const DAIS = { z: -R + 2.6, y: 0.3 };
const STAIR = [0, R - 1.6];
export const INSTRUMENTS = [[-3.6, -0.6], [3.6, -0.6], [-3.2, 2.4], [3.2, 2.4]];

const floorAt = (x, z) => (z < DAIS.z ? DAIS.y : 0);

export default commonRoom({
  id: 'headmaster',
  name: 'The Headmaster’s office',
  bounds: { x0: -R + 1.4, x1: R - 1.4, z0: -R + 1.4, z1: R - 1.0 },
  floorAt,
  colliders: [
    { kind: 'box', at: [0, DAIS.z - 1.0], w: 2.8, d: 1.2, turn: 0 },
    ...INSTRUMENTS.map(([x, z]) => ({ kind: 'circle', at: [x, z], r: 0.5 })),
    { kind: 'circle', at: [STAIR[0], STAIR[1] + 0.4], r: 0.7 },
  ],
  spawn: { at: [STAIR[0] - 1.1, 0, STAIR[1] - 0.6], yaw: 0 },
  places: [{ id: 'headmaster', name: 'The Headmaster’s office', at: [0, 0], r: R }],
  light: { hemi: [0xf0e8ff, 0x302a3a, 1.0], points: [[0, 4.4, 0, 0xfff0d8, 6], [0, 2.6, -R + 1.4, 0xd8e0ff, 4], [-3.6, 1.6, -0.6, 0xc8d8ff, 3]] },
  poses: {
    room: { at: [-1.0, 1.7, STAIR[1] - 0.8], look: [0, 1.4, -R + 1.2] },
    instruments: { at: [-1.6, 1.4, 1.4], look: [-3.6, 1.0, -0.6] },
    desk: { at: [1.8, 1.8, -0.8], look: [0, 1.2, DAIS.z - 1.2] },
  },
  make(kit, { group, rt, tell, toast, props }) {
    roundWalls(kit, { r: R, h: H, mat: 'masonry', gaps: [], segs: 28 });
    kit.cyl('flags', 0, -0.3, 0, R + 0.4, R + 0.4, 0.3, { seg: 36 });
    kit.cyl('roofoak', 0, H, 0, R + 0.4, R + 0.4, 0.3, { seg: 36 });
    // the dais at the far side, its step, the desk and the chair on it; a tall window behind
    kit.add('oak', new THREE.CylinderGeometry(R - 0.2, R - 0.2, DAIS.y, 36, 1, false, Math.PI / 2 + 0.75, Math.PI - 1.5), { at: [0, DAIS.y / 2, 0] });
    table(kit, { at: [0, DAIS.y, DAIS.z - 1.0], ry: Math.PI / 2, len: 2.6, w: 1.0, top: 0.82, mat: 'darkoak' });
    throne(kit, { at: [0, DAIS.y, DAIS.z - 1.9], ry: 0 });
    chair(kit, { at: [-0.6, 0, DAIS.z + 0.4], ry: Math.PI });
    chair(kit, { at: [0.6, 0, DAIS.z + 0.4], ry: Math.PI });
    kit.box(kit.glow('#b8c8ff', 0.6), 0, 2.0, -R + 0.32, 1.4, 3.2, 0.05);
    kit.box('freestone', 0, 1.8, -R + 0.38, 1.7, 0.2, 0.3);
    // the stair’s head in the floor: a round well with the top steps showing, a stone rail round it
    kit.cyl(kit.glow('#0a0808', 1), STAIR[0], -0.29, STAIR[1] + 0.4, 0.9, 0.9, 0.3, { seg: 20 });
    for (let i = 0; i < 6; i++) {
      const a = i * 0.7;
      kit.box('stone', STAIR[0] + Math.sin(a) * 0.45, -0.25 - i * 0.18, STAIR[1] + 0.4 + Math.cos(a) * 0.45, 0.8, 0.12, 0.35, { ry: a });
    }
    kit.add('freestone', new THREE.TorusGeometry(0.95, 0.06, 6, 24, Math.PI * 1.5).rotateX(Math.PI / 2), { at: [STAIR[0], 0.9, STAIR[1] + 0.4], ry: Math.PI * 0.75 });
    // the portraits of the heads before, dozing; books on the shelves between
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.26;
      if (Math.abs(Math.sin(a)) < 0.3) continue;
      picture(kit, { at: [Math.sin(a) * (R - 0.08), 3.2 + (i % 2) * 1.1, Math.cos(a) * (R - 0.08)], ry: a + Math.PI, w: 0.7, h: 0.9 });
    }
    const shelves = [];
    for (const side of [-1, 1]) {
      const a = side * 1.1 + Math.PI;
      const [x, z] = [Math.sin(a) * (R - 0.3), Math.cos(a) * (R - 0.3)];
      for (let s = 0; s < 4; s++) {
        kit.box('darkoak', x, 0.3 + s * 0.5, z, 1.6, 0.04, 0.35, { ry: a });
        shelves.push({ at: [x, 0.34 + s * 0.5, z], ry: a + Math.PI, w: 1.5, h: 0.42 });
      }
    }
    const books = createBooks(shelves, { seed: 29, fill: 0.9 });
    group.add(books.mesh);
    // the perch, gold, with no bird on it; one feather on the floor
    kit.cyl('gold', 2.6, 0, DAIS.z + 0.6, 0.03, 0.05, 1.5, { seg: 8 });
    kit.cyl('gold', 2.6, 1.5, DAIS.z + 0.6, 0.02, 0.02, 0.6, { seg: 8, rz: Math.PI / 2 });
    kit.add(kit.paint('#c8402a', { rough: 0.6 }), new THREE.PlaneGeometry(0.05, 0.3).rotateX(-Math.PI / 2).rotateY(0.5), { at: [2.7, 0.01, DAIS.z + 0.9] });
    // the old hat on its shelf over the desk
    kit.box('darkoak', -2.2, 2.4, -R + 1.3, 1.0, 0.05, 0.4, { ry: 0.5 });
    kit.add(kit.paint('#4a3a28', { rough: 1, scan: 'adobe', metres: 0.4, strength: 0.4 }), new THREE.LatheGeometry([[0.24, 0], [0.22, 0.02], [0.12, 0.04], [0.1, 0.16], [0.08, 0.3], [0.03, 0.38], [0.0, 0.4]].map(([r, y]) => new THREE.Vector2(r, y)), 14).rotateZ(0.25), { at: [-2.2, 2.45, -R + 1.3] });
    // the instruments: a spindly table each and a silver thing on it that turns (instanced: the live part spins them)
    const spinGeo = new THREE.TorusGeometry(0.16, 0.012, 6, 24);
    const silver = new MeshStandardNodeMaterial({ color: '#d8dce4', roughness: 0.18, metalness: 1 });
    const spinners = new THREE.Group();
    for (const [i, [x, z]] of INSTRUMENTS.entries()) {
      kit.cyl('darkoak', x, 0, z, 0.03, 0.05, 0.9, { seg: 8 });
      kit.cyl('darkoak', x, 0.9, z, 0.3, 0.3, 0.03, { seg: 14 });
      kit.add('pewter', new THREE.SphereGeometry(0.06, 10, 8), { at: [x, 1.05, z] });
      for (let k = 0; k < 3; k++) {
        const m = new THREE.Mesh(spinGeo, silver);
        m.position.set(x, 1.08, z);
        m.rotation.set(k * 1.1, i, k * 0.6);
        m.userData.spin = 0.4 + k * 0.35 + i * 0.1;
        spinners.add(m);
      }
    }
    group.add(spinners);
    const prof = teacher({ rt, who: 'dumbledore', at: [0, DAIS.y, DAIS.z - 1.7], yaw: 0, spot: 'headmaster', props: { ...props, room: 'headmaster' }, tell, toast, talk: [0, DAIS.z + 1.2], group });
    let looked = 0;
    return {
      doors: [
        prof.door,
        { id: 'hat', at: [-1.8, -R + 2.7], r: 0.9, verb: 'Speak to', name: 'The old hat', act: () => tell('line', { who: 'hat', name: NAMES.hat, text: LINES.hat.again }) },
        { id: 'instruments', at: [-2.8, 0.2], r: 0.9, verb: 'Look at', name: 'The silver instruments', act: () => toast(['It ticks, puffs a little smoke and points at you. Then at the door.', 'Three rings turning about each other, never touching. It hums the way a kettle thinks about boiling.', 'A tiny silver castle in a glass dome. A light comes on in one window. Yours.'][looked++ % 3]) },
        { id: 'perch', at: [2.2, DAIS.z + 1.6], r: 0.8, verb: 'Look at', name: 'The perch', act: () => toast('Empty. Under it, one feather the colour of a fire’s heart, still warm.') },
      ],
      live: [
        prof.live,
        {
          step(dt) {
            for (const m of spinners.children) m.rotation.y += m.userData.spin * dt;
          },
          dispose() {
            books.dispose();
            spinGeo.dispose();
            silver.dispose();
          },
        },
      ],
    };
  },
});
