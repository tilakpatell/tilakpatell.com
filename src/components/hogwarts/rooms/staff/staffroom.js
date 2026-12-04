// The staff room (the staff’s design, part two), off the Entrance Hall’s
// west side: a long panelled room of mismatched armchairs, a long table
// with the teachers’ marking on it in drifts, the fire; what only it has:
// the pigeonholes for each teacher’s post, labelled; the old wardrobe for
// their cloaks; the kettle that is always on. Between lessons and after
// supper the staff are here on the Map (rules/people.js), and Binns drifts
// in of an evening to his chair.
//
//   default: commonRoom’s { id, name, build, spec }    HOLES: whose pigeonhole is whose

import * as THREE from 'three';
import { armchair, commonRoom, flat, lowTable } from '../common/shared';
import { chair, fireplace, table } from '../parts/furniture';
import { NAMES } from '../../rules/lines';
import { boxRoom, teacher } from './shell';

const W = 5;
const L = 8;
const H = 4.8;
export const HOLES = ['mcgonagall', 'flitwick', 'snape', 'sprout', 'lupin', 'sinistra', 'trelawney', 'binns', 'hooch', 'babbling', 'vector', 'burbage', 'pomfrey', 'pince', 'hagrid'];

function paintHoles() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#3a2618';
  g.fillRect(0, 0, c.width, c.height);
  const cols = 5;
  HOLES.forEach((who, i) => {
    const x = (i % cols) * (c.width / cols) + 8;
    const y = Math.floor(i / cols) * (c.height / 3) + 8;
    const w = c.width / cols - 16;
    const h = c.height / 3 - 16;
    g.fillStyle = '#1a100a';
    g.fillRect(x, y, w, h);
    // (letters in most of them, a parcel in one)
    for (let k = 0; k < ((i * 7) % 4); k++) {
      g.fillStyle = k % 2 ? '#e8dcc0' : '#d8c8a0';
      g.fillRect(x + 12 + k * 6, y + h - 60 - k * 4, w - 40, 40);
    }
    g.fillStyle = '#e8dcc0';
    g.fillRect(x + w / 2 - 70, y + h - 30, 140, 22);
    g.fillStyle = '#2a1a10';
    g.font = '15px Georgia, serif';
    g.textAlign = 'center';
    g.fillText((NAMES[who] ?? who).replace('Professor ', 'Prof. '), x + w / 2, y + h - 13);
  });
  return c;
}

export default commonRoom({
  id: 'staffroom',
  name: 'The staff room',
  bounds: { x0: -W + 0.5, x1: W - 0.5, z0: -L + 0.5, z1: L - 0.5 },
  colliders: [{ kind: 'box', at: [0, -1], w: 1.2, d: 5.0, turn: 0 }, { kind: 'box', at: [-W + 0.5, 4.6], w: 0.8, d: 1.6, turn: 0 }, { kind: 'circle', at: [2.6, -5.4], r: 0.6 }, { kind: 'circle', at: [3.6, -4.0], r: 0.6 }],
  spawn: { at: [0, 0, L - 1.0], yaw: 0 },
  places: [{ id: 'staffroom', name: 'The staff room', at: [0, 0], r: 8 }],
  light: { hemi: [0xffe8c8, 0x4a3a2a, 1.25], points: [[0, 3.4, -2, 0xfff0d8, 7], [W - 1, 1.0, -5, 0xff9a50, 6], [-2.5, 3.0, 3, 0xfff0d8, 5]] },
  poses: { room: { at: [-1.4, 1.7, L - 1.2], look: [0.6, 1.0, -L + 1] }, holes: { at: [0.5, 1.6, 2.4], look: [-W + 0.1, 1.6, 2.4] } },
  make(kit, { renderer, group, rt, tell, toast, props }) {
    const shell = boxRoom(kit, { W, L, H, wall: 'stonewarm', floor: 'board', renderer, panel: 1.5, panelWalls: 'nsw', windows: [{ z: 1.5, w: 1.4, h: 2.4, sill: 1.2 }] });
    // the long table and its marking, the chairs round it
    table(kit, { at: [0, 0, -1], ry: 0, len: 5, w: 1.0, top: 0.78, mat: 'darkoak' });
    for (let z = -3; z <= 1; z += 1) for (const s of [-1, 1]) chair(kit, { at: [s * 0.85, 0, z], ry: s * Math.PI / 2 + Math.PI });
    for (let k = 0; k < 14; k++) kit.box('parchment', ((k * 37) % 7) * 0.08 - 0.25, 0.78 + (k % 4) * 0.006, -3 + k * 0.32, 0.21, 0.005, 0.29, { ry: (k % 5) * 0.2 });
    // the fire and the armchairs by it, the kettle
    const fireAt = fireplace(kit, { at: [W - 0.35, 0, -5.4], ry: -Math.PI / 2, w: 1.8, h: 1.6 });
    armchair(kit, { at: [2.6, 0, -5.4], ry: -Math.PI / 2 + 0.3, cloth: '#4a3a5a' });
    armchair(kit, { at: [3.6, 0, -4.0], ry: Math.PI + 0.4, cloth: '#5a4a2a' });
    lowTable(kit, { at: [3.0, 0, -3.0], r: 0.4 });
    kit.add(kit.paint('#b8642a', { rough: 0.35, metal: 0.8 }), new THREE.SphereGeometry(0.1, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), { at: [W - 0.8, 0.95, -5.4] });
    // the wardrobe for their cloaks
    kit.box('darkoak', -W + 0.45, 0, 4.6, 0.7, 2.3, 1.5);
    kit.box('brass', -W + 0.82, 1.1, 4.5, 0.02, 0.1, 0.02);
    kit.box('brass', -W + 0.82, 1.1, 4.7, 0.02, 0.1, 0.02);
    // the pigeonholes on the west wall, a name over each
    kit.box('darkoak', -W + 0.2, 0.9, 2.4, 0.3, 1.8, 3.2);
    const holes = flat(typeof document !== 'undefined' ? paintHoles() : null, { renderer, w: 3.0, h: 1.5, at: [-W + 0.36, 1.8, 2.4], ry: Math.PI / 2 });
    // (Binns in his chair by the fire of an evening; the rest of the staff come and go on the Map)
    const prof = teacher({ rt, who: 'binns', at: [3.0, 0.4, -4.6], yaw: Math.PI, spot: 'staffroom', props: { ...props, room: 'staffroom' }, tell, toast, talk: [2.2, -3.2], group });
    return {
      tapers: shell.tapers,
      fires: [{ at: fireAt, w: 0.9, h: 0.7, tongues: 4 }],
      flats: [holes],
      doors: [
        prof.door,
        { id: 'holes', at: [-W + 1.3, 2.4], r: 1.0, verb: 'Look at', name: 'The pigeonholes', act: () => toast('A name over each. Most hold letters. Professor Trelawney’s holds a note that says “I knew you would look.”') },
        { id: 'kettle', at: [W - 1.6, -5.0], r: 0.7, verb: 'Feel', name: 'The kettle', act: () => toast('Warm. It is always warm. Nobody admits to filling it.') },
      ],
      live: [prof.live, { dispose: () => shell.windows?.dispose() }],
    };
  },
});
