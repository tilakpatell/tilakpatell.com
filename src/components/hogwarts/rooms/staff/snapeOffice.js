// Professor Snape’s office (the staff’s design, part two), through the door
// behind his desk in the Potions dungeon: a cold stone room lit green from a
// lamp of thick glass, its walls shelved to the vault with jars of things in
// murky liquids (some of them looking back); what only it has: the store
// cupboard of rare ingredients, locked, the slimy things in the tall jars,
// and a cauldron on the desk with something faintly silver in it. Something
// to find: a label on the cupboard, in his hand.
//
//   default: commonRoom’s { id, name, build, spec }

import { chair, table } from '../parts/furniture';
import { commonRoom } from '../common/shared';
import { createJars } from '../parts/shelves';
import { boxRoom, teacher } from './shell';

const W = 3.4;
const L = 4;
const H = 3.6;

export default commonRoom({
  id: 'snape-office',
  name: 'Professor Snape’s office',
  bounds: { x0: -W + 0.6, x1: W - 0.6, z0: -L + 0.5, z1: L - 0.4 },
  colliders: [{ kind: 'box', at: [0, -1.4], w: 1.7, d: 0.8, turn: 0 }, { kind: 'box', at: [W - 0.4, 1.4], w: 0.7, d: 1.6, turn: 0 }],
  spawn: { at: [0, 0, L - 0.8], yaw: 0 },
  places: [{ id: 'snape-office', name: 'Professor Snape’s office', at: [0, 0], r: 3.5 }],
  // (the lamp's glass is green; the light through it a paler green, so the stone and the jars keep their colours)
  light: { hemi: [0x9ab8a0, 0x101a14, 0.55], points: [[0, 2.6, -1.0, 0xa8dcb4, 5], [0, 2.2, 2.0, 0xc8d0c0, 2]] },
  shade: 0x101814,
  poses: { desk: { at: [-1.0, 1.5, 2.0], look: [0.2, 1.0, -1.6] } },
  make(kit, { renderer, group, rt, tell, toast, props }) {
    const shell = boxRoom(kit, { W, L, H, wall: 'rubble', floor: 'flags', ceiling: 'stonedark', beams: false, renderer, sconces: false, panelWalls: '' });
    // the shelves to the vault, both side walls, jars on every one
    const shelves = [];
    for (const side of [-1, 1])
      for (let i = 0; i < 5; i++) {
        const x = side * (W - 0.25);
        kit.box('darkoak', x, 0.4 + i * 0.6, side < 0 ? 0 : -1.4, 0.4, 0.04, side < 0 ? 6.6 : 3.4);
        shelves.push({ at: [x - side * 0.03, 0.44 + i * 0.6, side < 0 ? 0 : -1.4], ry: side * -Math.PI / 2, w: side < 0 ? 6.4 : 3.2, h: 0.5 });
      }
    const jars = createJars(shelves, { seed: 13 });
    group.add(jars.group);
    // the desk, the small cauldron on it, his chair
    table(kit, { at: [0, 0, -1.4], ry: Math.PI / 2, len: 1.6, w: 0.8, top: 0.76, mat: 'darkoak' });
    chair(kit, { at: [0, 0, -2.2], ry: 0, back: 1.3 });
    kit.cyl('iron', 0.4, 0.76, -1.3, 0.14, 0.11, 0.18, { seg: 14 });
    kit.cyl(kit.glow('#c8d8e0', 0.9), 0.4, 0.93, -1.3, 0.12, 0.12, 0.005, { seg: 14 });
    // the store cupboard, locked, in the east corner
    kit.box('darkoak', W - 0.4, 0, 1.4, 0.6, 2.4, 1.5);
    kit.box('iron', W - 0.71, 1.15, 1.4, 0.03, 0.18, 0.1);
    kit.box('parchment', W - 0.71, 1.6, 1.4, 0.005, 0.12, 0.3);
    // the lamp of thick green glass over the desk
    kit.cyl(kit.glow('#5ac878', 1.6), 0, H - 1.2, -1.0, 0.12, 0.18, 0.3, { seg: 10 });
    kit.cyl('iron', 0, H - 0.9, -1.0, 0.01, 0.01, 0.9, { seg: 4 });
    const prof = teacher({ rt, who: 'snape', at: [0, 0, -2.3], yaw: 0, spot: 'snape-office', props: { ...props, room: 'snape-office' }, tell, toast, talk: [0, 0.2], group });
    return {
      doors: [
        prof.door,
        { id: 'cupboard', at: [W - 1.3, 1.4], r: 0.8, verb: 'Read', name: 'The cupboard’s label', act: () => toast('“Private stores. Anyone found in this cupboard will be found.” It is the second sentence that bothers you.') },
        { id: 'jars', at: [-W + 1.4, 1.2], r: 0.9, verb: 'Look at', name: 'The jars', act: () => toast('Eyes in one. Something with too many fingers in the next. In the third, nothing; then it blinks.') },
      ],
      live: [prof.live, { dispose: () => (shell.windows?.dispose(), jars.dispose()) }],
    };
  },
});
