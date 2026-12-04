// The trophy room (the staff’s design, part two), off the first floor’s
// east landing: a long panelled gallery of glass cases down both walls,
// cups and shields and medals in them catching the light, plaques with names
// in rows on the walls between; Filch polishes it on his rounds, and it
// shows. What only it has: the cases, the great cup on its plinth at the end
// (the House Cup’s place between years), and among the plaques one with a
// name rubbed almost away. Something to find: read that plaque.
//
//   default: commonRoom’s { id, name, build, spec }    CASES: [[x, z]]

import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { commonRoom } from '../common/shared';
import { instanced } from '../kit';
import { boxRoom } from './shell';

const W = 4.5;
const L = 11;
const H = 5.2;
export const CASES = [-7.5, -3.5, 0.5, 4.5].flatMap((z) => [[-W + 0.6, z], [W - 0.6, z]]);

// a cup on its foot: a lathe in gold or silver
const CUP = [[0.001, 0], [0.07, 0], [0.07, 0.02], [0.02, 0.04], [0.015, 0.12], [0.05, 0.15], [0.09, 0.24], [0.1, 0.3], [0.096, 0.3], [0.001, 0.2]];

export default commonRoom({
  id: 'trophy',
  name: 'The trophy room',
  bounds: { x0: -W + 1.4, x1: W - 1.4, z0: -L + 0.6, z1: L - 0.5 },
  colliders: [...CASES.map(([x, z]) => ({ kind: 'box', at: [x, z], w: 1.0, d: 3.0, turn: 0 })), { kind: 'circle', at: [0, -L + 1.5], r: 0.7 }],
  spawn: { at: [0, 0, L - 1.0], yaw: 0 },
  places: [{ id: 'trophy', name: 'The trophy room', at: [0, 0], r: 11 }],
  light: { hemi: [0xfff0d8, 0x3a2a1a, 0.9], points: [[0, 4.2, -6, 0xfff0d8, 6], [0, 4.2, 4, 0xfff0d8, 6], [0, 2.2, -L + 2, 0xffe0a0, 4]] },
  poses: { gallery: { at: [0, 1.7, L - 1.2], look: [0, 1.2, -L + 1] }, cup: { at: [0.8, 1.6, -L + 4.2], look: [0, 1.5, -L + 1.4] } },
  make(kit, { renderer, group, toast, tell }) {
    const shell = boxRoom(kit, { W, L, H, wall: 'stonewarm', floor: 'board', ceiling: 'oak', renderer, panel: 1.6, panelWalls: 'nsew' });
    const glassMat = new MeshStandardNodeMaterial({ color: '#dfe8ee', roughness: 0.05, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false });
    const glass = new THREE.Group();
    const cups = [];
    const silver = [];
    const shields = [];
    for (const [i, [x, z]] of CASES.entries()) {
      // the case: a base, a top, its corners, glass all round (one plane each side, instanced below)
      kit.box('darkoak', x, 0, z, 0.9, 0.8, 2.8);
      kit.box('darkoak', x, 2.3, z, 0.95, 0.1, 2.85);
      for (const dz of [-1.4, 1.4]) for (const dx of [-0.44, 0.44]) kit.box('brass', x + dx, 0.8, z + dz, 0.03, 1.5, 0.03);
      for (const dy of [1.25, 1.8]) kit.box('oak', x, 0.8 + dy - 0.8, z, 0.8, 0.02, 2.7);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.5), glassMat);
      face.position.set(x - Math.sign(x) * 0.45, 1.55, z);
      face.rotation.y = Math.PI / 2;
      glass.add(face);
      for (let k = 0; k < 4; k++) {
        const t = { at: [x, [0.81, 1.27, 1.82][k % 3], z - 1.0 + k * 0.65], ry: k, s: 0.8 + ((i + k) % 3) * 0.25 };
        ((i + k) % 2 ? cups : silver).push(t);
      }
      // shields and plaques on the wall over the case
      for (let k = 0; k < 3; k++) shields.push({ at: [Math.sign(x) * (W - 0.08), 3.0 + (k % 2) * 0.6, z - 1 + k], ry: -Math.sign(x) * Math.PI / 2, s: 1 });
    }
    const cupGeo = new THREE.LatheGeometry(CUP.map(([r, y]) => new THREE.Vector2(r, y)), 16);
    const gold = new MeshStandardNodeMaterial({ color: '#d4ac4f', roughness: 0.25, metalness: 1 });
    const pale = new MeshStandardNodeMaterial({ color: '#d8dce2', roughness: 0.2, metalness: 1 });
    const shieldGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.03, 6).rotateX(Math.PI / 2).scale(1, 1.2, 1);
    const shieldMat = new MeshStandardNodeMaterial({ color: '#b08a3e', roughness: 0.35, metalness: 0.9 });
    group.add(glass, instanced(cupGeo, gold, cups), instanced(cupGeo, pale, silver), instanced(shieldGeo, shieldMat, shields));
    // the great cup on its plinth at the end
    kit.box('masonry', 0, 0, -L + 1.5, 1.0, 1.1, 1.0);
    kit.box('freestone', 0, 1.05, -L + 1.5, 1.1, 0.06, 1.1);
    kit.add('gold', new THREE.LatheGeometry(CUP.map(([r, y]) => new THREE.Vector2(r * 3.2, y * 3.2)), 24), { at: [0, 1.1, -L + 1.5] });
    for (const s of [-1, 1]) kit.add('gold', new THREE.TorusGeometry(0.16, 0.025, 6, 16, Math.PI), { at: [s * 0.3, 1.8, -L + 1.5], rz: s * -Math.PI / 2 });
    let read = false;
    return {
      tapers: shell.tapers,
      doors: [
        {
          id: 'plaque',
          at: [-W + 1.6, 0.5],
          r: 0.8,
          verb: 'Read',
          name: 'A plaque',
          act: () => {
            toast(read ? 'Still unreadable. Whoever it was, the castle is keeping it to itself.' : 'Awarded for Special Services to the School. The name has been polished so often it has nearly gone: an R, perhaps, and a long gap.');
            if (!read) tell('found', { id: 'trophy-plaque' });
            read = true;
          },
        },
        { id: 'cup', at: [0, -L + 2.8], r: 0.9, verb: 'Look at', name: 'The great cup', act: () => toast('Your face in the gold, stretched long. It goes to the house with the most points at the end of the year.') },
      ],
      live: [
        {
          dispose() {
            shell.windows?.dispose();
            glass.traverse((o) => o.geometry?.dispose());
            for (const m of [glassMat, gold, pale, shieldMat]) m.dispose();
            cupGeo.dispose();
            shieldGeo.dispose();
          },
        },
      ],
    };
  },
});
