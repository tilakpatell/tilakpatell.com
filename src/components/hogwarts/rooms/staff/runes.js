// The Ancient Runes classroom (the staff’s design, part two), in the little
// tower off the west wing: a round room with desks in a ring, and in the
// middle what only it has: three standing slabs of grey stone with runes cut
// deep into them, brought in from somewhere they were not meant to leave;
// the rune-row painted round the wall under the windows, each sign and its
// sound; and a table of paper and charcoal for taking rubbings. What there is
// to do: take a rubbing of a stone. Professor Babbling teaches here.
//
//   default: commonRoom’s { id, name, build, spec }    STONES: [[x, z, turn]]

import { commonRoom, roundWalls, flat } from '../common/shared';
import { table, stool } from '../parts/furniture';
import { teacher } from './shell';

const R = 5.2;
const H = 5;
export const STONES = [[-1.1, -0.6, 0.4], [0.2, -1.4, -0.1], [1.4, -0.4, -0.5]];

// the rune-row: a band of signs and their sounds, cut-looking in red-brown on stone
function paintRow() {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#8c8276';
  g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 3000; i++) {
    g.fillStyle = `rgba(${40 + Math.random() * 80},${40 + Math.random() * 70},${30 + Math.random() * 60},0.12)`;
    g.fillRect(Math.random() * c.width, Math.random() * c.height, 2, 2);
  }
  g.strokeStyle = '#6a2a1a';
  g.lineWidth = 5;
  g.fillStyle = '#4a2a1a';
  g.font = 'italic 22px Georgia, serif';
  g.textAlign = 'center';
  const sounds = ['f', 'u', 'th', 'a', 'r', 'k', 'g', 'w', 'h', 'n', 'i', 'j', 'p', 'z', 's', 't', 'b', 'e', 'm', 'l', 'ng', 'o', 'd'];
  sounds.forEach((snd, i) => {
    const x = 50 + i * 87;
    g.beginPath();
    g.moveTo(x, 20);
    g.lineTo(x, 80);
    g.moveTo(x, 20 + (i % 3) * 10);
    g.lineTo(x + (i % 2 ? 18 : -18), 40 + (i % 4) * 6);
    if (i % 3 === 0) g.lineTo(x, 60);
    if (i % 5 === 1) {
      g.moveTo(x - 14, 50);
      g.lineTo(x + 14, 70);
    }
    g.stroke();
    g.fillText(snd, x, 112);
  });
  return c;
}

// a standing slab, a little out of true, runes cut down its face as grooves
function slab(kit, [x, z, turn], i) {
  const h = 1.6 + (i % 2) * 0.35;
  kit.box('rock', x, 0, z, 0.55, h, 0.28, { ry: turn, rz: (i - 1) * 0.04 });
  const dark = kit.paint('#2e2a26', { rough: 1 });
  for (let k = 0; k < 6; k++) {
    const y = 0.4 + k * (h - 0.6) / 6;
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const fx = x + s * 0.141;
    const fz = z + c * 0.141;
    kit.box(dark, fx, y, fz, 0.025, 0.16, 0.01, { ry: turn });
    kit.box(dark, fx + c * 0.05 * (k % 2 ? 1 : -1), y + 0.07, fz - s * 0.05 * (k % 2 ? 1 : -1), 0.12, 0.02, 0.01, { ry: turn, rz: k % 2 ? 0.6 : -0.6 });
  }
}

export default commonRoom({
  id: 'runes',
  name: 'The Ancient Runes classroom',
  bounds: { x0: -R + 1.2, x1: R - 1.2, z0: -R + 1.2, z1: R - 0.9 },
  colliders: [...STONES.map(([x, z]) => ({ kind: 'circle', at: [x, z], r: 0.45 })), { kind: 'box', at: [2.4, 2.0], w: 1.6, d: 0.8, turn: 0 }],
  spawn: { at: [0, 0, R - 1.1], yaw: 0 },
  places: [{ id: 'runes', name: 'The Ancient Runes classroom', at: [0, 0], r: R }],
  light: { hemi: [0xf0e8d8, 0x3a3428, 1.0], points: [[0, 3.6, 0, 0xfff0d8, 6], [-2.6, 2.4, 2.2, 0xffe0c0, 3]] },
  poses: { stones: { at: [0.4, 1.5, 2.6], look: [0.2, 0.9, -1.0] } },
  make(kit, { renderer, group, rt, tell, toast, props }) {
    roundWalls(kit, { r: R, h: H, mat: 'masonry', gaps: [], segs: 22 });
    kit.cyl('flags', 0, -0.3, 0, R + 0.4, R + 0.4, 0.3, { seg: 28 });
    kit.cyl('roofoak', 0, H, 0, R + 0.4, R + 0.4, 0.3, { seg: 28 });
    STONES.forEach((s, i) => slab(kit, s, i));
    // the rubbing table: paper, charcoal, a rubbing half done
    table(kit, { at: [2.4, 0, 2.0], ry: 0.2, len: 1.5, w: 0.7, top: 0.78, mat: 'oak' });
    kit.box('parchment', 2.3, 0.78, 2.0, 0.45, 0.005, 0.32, { ry: 0.3 });
    kit.box(kit.paint('#1a1816', { rough: 1 }), 2.6, 0.78, 2.1, 0.08, 0.012, 0.012, { ry: 0.8 });
    // the pupils’ stools in a ring, each with its slate
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      if (Math.cos(a) > 0.75) continue;
      stool(kit, { at: [Math.sin(a) * (R - 1.6), 0, Math.cos(a) * (R - 1.6)] });
    }
    const row = flat(typeof document !== 'undefined' ? paintRow() : null, { renderer, w: 9.0, h: 0.56, at: [0, 2.6, -R + 0.32] });
    const prof = teacher({ rt, who: 'babbling', at: [-1.9, 0, -1.6], yaw: 0.6, spot: 'runes', props: { ...props, room: 'runes' }, tell, toast, talk: [-1.2, 0.2], group });
    let rubbed = 0;
    return {
      flats: [row],
      doors: [
        prof.door,
        {
          id: 'rubbing',
          at: [0.2, 0.2],
          r: 0.9,
          verb: 'Take a rubbing of',
          name: 'The middle stone',
          act: () => {
            toast(rubbed++ ? 'Another rubbing. The same six signs. Read top to bottom they say “here”. Read bottom to top they say “stay”.' : 'Paper on the cold stone, charcoal over it, and the signs come up black. Six of them, one under another.');
            tell('found', { id: 'rune-rubbing' });
          },
        },
      ],
      live: [prof.live],
    };
  },
});
