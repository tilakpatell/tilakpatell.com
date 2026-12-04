// The History of Magic classroom (the staff’s design, part two), off the
// west corridor: a long dim lecture room that has not been dusted in living
// memory, the desks in steep rows facing a lectern, and at the lectern
// Professor Binns, who is a ghost and has not noticed. What only it has: the
// old armchair by the cold fire, where he sat down one evening and got up
// again without his body; the timeline that runs the length of the north
// wall, goblin wars and all, in faded ink; the dust on every desk, and a note
// left under one of them. He drifts to the staff room after supper
// (rules/people.js) and his lectern stands empty.
//
//   default: commonRoom’s { id, name, build, spec }    NOTE: what the note under the desk says

import { bench, chair, fireplace, lectern, table } from '../parts/furniture';
import { armchair, commonRoom, flat } from '../common/shared';
import { picture } from '../common/dress';
import { boxRoom, teacher } from './shell';

const W = 6.5;
const L = 9;
const H = 5.6;
const ROWS = [[-2.4, 0], [0.4, 0.3], [3.2, 0.6]];
const LECTERN = [0, -L + 2.2];

export const NOTE = 'Folded small, in pencil: “If he says ‘the goblins were displeased’ once more I shall become a goblin.” Under it, another hand: “Same.”';

const floorAt = (x, z) => {
  for (const [z0, y] of [...ROWS].reverse()) if (z >= z0 - 1.2) return y;
  return 0;
};

// the timeline: centuries along a ribbon, a mark and a word or two at each, the ink gone brown
function paintTimeline() {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#d4c3a0';
  g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 4000; i++) {
    g.fillStyle = `rgba(${90 + Math.random() * 60},${70 + Math.random() * 40},30,${0.03 + Math.random() * 0.05})`;
    g.fillRect(Math.random() * c.width, Math.random() * c.height, 3, 3);
  }
  g.strokeStyle = '#5a3a1e';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(40, 140);
  g.lineTo(c.width - 40, 140);
  g.stroke();
  const events = ['The first wands', 'A treaty, broken', 'The goblins displeased', 'A council meets', 'The goblins displeased again', 'The founding', 'A trial by toad', 'The Statute signed', 'A rebellion, short', 'The goblins, still displeased', 'A long century of nothing', 'This year'];
  g.font = 'italic 26px Georgia, serif';
  g.fillStyle = '#4a2e14';
  g.textAlign = 'center';
  events.forEach((e, i) => {
    const x = 80 + (i * (c.width - 160)) / (events.length - 1);
    g.fillRect(x - 2, 120, 4, 40);
    g.fillText(e, x, i % 2 ? 210 : 95);
  });
  return c;
}

export default commonRoom({
  id: 'history',
  name: 'The History of Magic classroom',
  bounds: { x0: -W + 0.5, x1: W - 0.5, z0: -L + 0.5, z1: L - 0.5 },
  floorAt,
  colliders: [
    ...ROWS.flatMap(([z]) => [-3.2, 3.2].map((x) => ({ kind: 'box', at: [x, z + 0.3], w: 4.0, d: 1.2, turn: 0 }))),
    { kind: 'circle', at: LECTERN, r: 0.5 },
    { kind: 'circle', at: [W - 1.4, -L + 1.6], r: 0.6 },
  ],
  spawn: { at: [0, 0.6, L - 1.4], yaw: 0 },
  places: [{ id: 'history', name: 'The History of Magic classroom', at: [0, 0], r: 9 }],
  light: { hemi: [0xd8d0c0, 0x2a2620, 0.8], points: [[0, 4.2, -5, 0xe8e0d0, 5], [0, 3.6, 4, 0xe0d8c8, 3]] },
  poses: {
    class: { at: [0, 2.8, L - 1.6], look: [0, 1.2, -L + 1] },
    armchair: { at: [1.4, 1.5, -3.4], look: [W - 1.4, 0.8, -L + 1.4] },
    timeline: { at: [0, 2.0, -2.0], look: [-1.5, 2.4, -L] },
  },
  make(kit, { renderer, group, rt, tell, toast, props }) {
    const shell = boxRoom(kit, { W, L, H, wall: 'stonedark', floor: 'board', windows: [-4, 2].map((z) => ({ z, w: 1.4, h: 2.8, sill: 1.6 })), renderer });
    // the rows up the back, a step each, and their desks, grey with dust
    const dust = kit.paint('#6a6058', { rough: 1, scan: 'wood', metres: 1.2, strength: 0.4 });
    for (const [z0, y] of ROWS) if (y) kit.box('board', 0, y - 0.3, z0 - 1.2 + (L - z0 + 1.2) / 2, W * 2, 0.3, L - z0 + 1.2);
    for (const [z, y] of ROWS)
      for (const x of [-3.2, 3.2]) {
        table(kit, { at: [x, y, z], ry: Math.PI / 2, len: 3.8, w: 0.6, top: 0.76, mat: dust });
        bench(kit, { at: [x, y, z + 0.6], ry: Math.PI / 2, len: 3.8, mat: 'oak' });
      }
    // the lectern he lectures from, a heap of notes on it older than anyone in the room
    lectern(kit, { at: [LECTERN[0], 0, LECTERN[1]], ry: 0 });
    for (let i = 0; i < 6; i++) kit.box('parchment', LECTERN[0] + (i % 2) * 0.02, 1.16 + i * 0.01, LECTERN[1] - 0.05, 0.3, 0.008, 0.4, { rx: -0.35 });
    // the armchair by the cold fire: the one he got up from
    // (the fire is never lit: he doesn’t feel the cold, and nobody has asked)
    fireplace(kit, { at: [W - 0.35, 0, -L + 3.2], ry: -Math.PI / 2, w: 1.8, h: 1.6 });
    armchair(kit, { at: [W - 1.4, 0, -L + 1.6], ry: -0.6, cloth: '#4a4a3a' });
    chair(kit, { at: [-W + 1.2, 0, -L + 1.2], ry: 0.5 });
    // the timeline along the north wall, and old maps beside the windows
    const timeline = flat(typeof document !== 'undefined' ? paintTimeline() : null, { renderer, w: 10, h: 1.25, at: [0, 3.0, -L + 0.06] });
    for (const z of [-1, 5]) picture(kit, { at: [-W + 0.07, 2.8, z], ry: Math.PI / 2, w: 1.2, h: 0.9 });
    // Binns at his lectern: a ghost (cast/dress.js marks him so)
    const prof = teacher({ rt, who: 'binns', at: [LECTERN[0], 0.08, LECTERN[1] - 0.6], yaw: 0, spot: 'history', props: { ...props, room: 'history' }, tell, toast, talk: [0, LECTERN[1] + 1.4], group });
    let found = false;
    return {
      tapers: shell.tapers,
      flats: [timeline],
      doors: [
        prof.door,
        {
          id: 'note',
          at: [3.2, ROWS[1][0] + 0.9],
          r: 0.8,
          verb: 'Look under',
          name: 'A desk',
          act: () => {
            toast(found ? 'The note’s still there. Somebody has added a drawing of a goblin, displeased.' : NOTE);
            if (!found) tell('found', { id: 'history-note' });
            found = true;
          },
        },
        { id: 'armchair', at: [W - 2.4, -L + 2.0], r: 0.9, verb: 'Look at', name: 'The armchair', act: () => toast('A dent in the seat that has never filled out again. Nobody sits in it. Nobody says why.') },
      ],
      live: [
        prof.live,
        {
          dispose() {
            shell.windows?.dispose();
          },
        },
      ],
    };
  },
});
