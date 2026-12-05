// The caretaker’s office (the staff’s design, part two), behind a door off
// the trophy room: a small windowless room smelling of fish and lamp oil, an
// oil lamp hung from the ceiling, filing cabinets wall to wall with a drawer
// for every pupil who was ever in trouble, the desk with its forms, and what
// only it has: the chains and manacles on the wall, polished and never
// used, and the cabinet of things taken off pupils (a box of fizzing
// sweets, a toy that bites) behind a sign that says CONFISCATED. Mrs Norris’s
// basket by the stove. Filch is here by day (rules/people.js).
//
//   default: commonRoom’s { id, name, build, spec }

import { chain, chair, table } from '../parts/furniture';
import { commonRoom } from '../common/shared';
import { candlestick } from '../common/dress';
import { boxRoom, teacher } from './shell';

const W = 3.2;
const L = 3.6;
const H = 3.4;

export default commonRoom({
  id: 'filch-office',
  name: 'Mr Filch’s office',
  bounds: { x0: -W + 0.4, x1: W - 0.4, z0: -L + 0.4, z1: L - 0.4 },
  colliders: [{ kind: 'box', at: [0.4, -1.2], w: 1.6, d: 0.8, turn: 0 }, { kind: 'box', at: [-W + 0.4, 0], w: 0.7, d: 5.0, turn: 0 }, { kind: 'box', at: [W - 0.4, 1.4], w: 0.7, d: 1.6, turn: 0 }],
  spawn: { at: [0, 0, L - 0.8], yaw: 0 },
  places: [{ id: 'filch-office', name: 'Mr Filch’s office', at: [0, 0], r: 3 }],
  light: { tone: 0.6, hemi: [0xffd8a0, 0x2a1e12, 0.7], points: [[0, 2.4, 0, 0xffc070, 5]] },
  shade: 0x241a10,
  poses: { desk: { at: [-0.4, 1.5, 2.0], look: [0.4, 1.0, -1.6] } },
  make(kit, { renderer, group, rt, tell, toast, props }) {
    // (its ceiling on beams, mid and up: a plain board over the rubble read as one brown band)
    const shell = boxRoom(kit, { W, L, H, wall: 'rubble', floor: 'flags', renderer, sconces: false, panelWalls: '', beams: kit.tier !== 'low' });
    // the filing cabinets down the west wall, a drawer a pupil
    for (let i = 0; i < 6; i++) {
      kit.box('darkoak', -W + 0.35, 0, -2.4 + i * 0.85, 0.6, 1.8, 0.82);
      for (let d = 0; d < 4; d++) kit.box('brass', -W + 0.66, 0.3 + d * 0.42, -2.4 + i * 0.85, 0.02, 0.03, 0.12);
    }
    // the desk and its forms, his chair
    table(kit, { at: [0.4, 0, -1.2], ry: Math.PI / 2, len: 1.5, w: 0.75, top: 0.76, mat: 'darkoak' });
    chair(kit, { at: [0.4, 0, -1.9], ry: 0 });
    for (let k = 0; k < 7; k++) kit.box('parchment', 0.2 + (k % 3) * 0.05, 0.76 + k * 0.006, -1.2, 0.21, 0.005, 0.29, { ry: (k % 4) * 0.15 });
    const lit = [candlestick(kit, { at: [0.9, 0.76, -1.4], h: 0.18, mat: 'iron' })];
    // the chains on the north wall, oiled; the cabinet of confiscated things in the east corner
    chain(kit, [-1.2, 2.6, -L + 0.08], [-0.2, 2.2, -L + 0.08]);
    chain(kit, [0.2, 2.6, -L + 0.08], [1.2, 2.1, -L + 0.08]);
    kit.box('darkoak', W - 0.4, 0, 1.4, 0.6, 2.0, 1.5);
    kit.box(kit.paint('#e8dcc0', { rough: 0.9 }), W - 0.69, 1.7, 1.4, 0.01, 0.16, 0.9);
    // Mrs Norris’s basket by the stove
    kit.cyl(kit.paint('#8a6a3a', { rough: 1, scan: 'wood', metres: 0.4, strength: 0.4 }), 1.6, 0, -2.6, 0.35, 0.3, 0.18, { seg: 16 });
    kit.cyl('iron', 2.4, 0, -2.6, 0.3, 0.3, 0.8, { seg: 12 });
    const prof = teacher({ rt, who: 'filch', at: [0.4, 0, -1.9], yaw: 0, spot: 'filch-office', props: { ...props, room: 'filch-office' }, tell, toast, talk: [0.4, 0.2], group });
    return {
      tapers: [...shell.tapers, ...lit],
      doors: [
        prof.door,
        { id: 'confiscated', at: [W - 1.3, 1.4], r: 0.8, verb: 'Look in', name: 'The confiscated cabinet', act: () => toast('A box of sweets that fizz through the lid, a yo-yo with teeth, a frisbee with fangs. All labelled, all dated, none given back.') },
        { id: 'drawers', at: [-W + 1.3, 0.6], r: 0.8, verb: 'Open', name: 'A drawer', act: () => toast('A card in his crabbed hand: your name, today’s date, and under “Offence” a space, waiting.') },
      ],
      live: [prof.live, { dispose: () => shell.windows?.dispose() }],
    };
  },
});
