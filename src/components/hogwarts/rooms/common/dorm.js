// The four dormitories (docs/superpowers/specs/2026-12-03-hogwarts-houses-
// design.md), each up (or along) from its common room and in its style:
// Gryffindor’s at the top of the tower under the cone of the roof, the beds
// round the wall with their feet to the stove; Slytherin’s a low stone room
// with a round port into the lake; Ravenclaw’s a turret room of tall
// windows, the mountains in every one; Hufflepuff’s round and earthy, the
// quilts each a different colour and a copper warming-pan by every bed. Five four-posters
// in each: yours the one by the window, your trunk open at its foot.
// Sleeping in it moves the term on (./shared.js’s bed); the trunk says
// what you have; the stair goes back down.
//
//   DORMS: { [house]: { id, name, plan } }   dormOf(house) → its room module ({ id, name, build, spec })

import * as THREE from 'three';
import { uniform } from 'three/tsl';
import { HOUSES } from '../../rules/sorting';
import { commonRoom, flat } from './shared';
import { inward, onSide, ringSolids, ringWalls } from './plan';

// a picture's place on a side: its middle, just off the wall's face
const off = (side) => onSide(side, 0, -0.07);
import { fourPoster, trunk, pot } from './furnish';
import { candlestick, sconce } from './dress';
import { createView, paintGrass } from './view';
import { lakeMaterial } from './lake';

export const DORMS = {
  gryffindor: { id: 'gryffindorDorm', name: 'The Gryffindor dormitory', from: 'The tower stair down' },
  slytherin: { id: 'slytherinDorm', name: 'The Slytherin dormitory', from: 'The passage back' },
  ravenclaw: { id: 'ravenclawDorm', name: 'The Ravenclaw dormitory', from: 'The turret stair down' },
  hufflepuff: { id: 'hufflepuffDorm', name: 'The Hufflepuff dormitory', from: 'The round door back' },
};

// what your trunk says you have (the school’s own count of what you’ve found, the wand from the save)
const trunkSays = (props) => {
  const found = props.found ?? {};
  const cards = Array.isArray(found.cards) ? found.cards.length : Number(found.cards ?? 0);
  return `Your trunk: robes, a scarf in ${HOUSES[props.house]?.name ?? 'no house'}’s colours, ${cards ? `${cards} Chocolate Frog card${cards === 1 ? '' : 's'}` : 'no cards yet'}, and a letter home you haven’t finished.`;
};

// the round plan (Gryffindor’s and Hufflepuff’s): five beds round the wall but the south side (the way in), feet
// in, the last by the window
const ringBeds = (r, n = 5, from = Math.PI - 2.1, span = 4.2) => Array.from({ length: n }, (_, i) => from + (i * span) / (n - 1));

function round(house, { r, h, wall, roof }) {
  const [main, second] = HOUSES[house].colours;
  const angles = ringBeds(r);
  const mine = angles[angles.length - 1];
  const bedAt = (a, d) => [Math.sin(a) * (r - d), Math.cos(a) * (r - d)];
  const myFoot = bedAt(mine, 3.0);
  return commonRoom({
    id: DORMS[house].id,
    name: DORMS[house].name,
    house,
    bounds: { x0: -r + 0.5, x1: r - 0.5, z0: -r + 0.5, z1: r - 0.5 },
    colliders: [...ringSolids({ r }), ...angles.map((a) => ({ kind: 'box', at: bedAt(a, 1.65), w: 1.4, d: 2.3, turn: a }))],
    spawn: { at: [0, 0, r - 1.3], yaw: 0 },
    bed: myFoot,
    bedName: 'Your four-poster',
    // (Gryffindor's: the stove's amber and a candle's, not one orange over the red hangings; and the night at its window, cool)
    light: house === 'gryffindor' ? { tone: 0.4, hemi: [0xffd4a8, 0x2a1810, 0.7], points: [[0, 1.2, 0, 0xffa860, 8], [0, 2.6, -r + 1, 0xffc890, 4], [Math.sin(mine) * (r - 0.8), 2.0, Math.cos(mine) * (r - 0.8), 0x9fb4e0, 2]] } : { tone: 0.3, hemi: [0xffe6b0, 0x3a2a14, 1.0], points: [[0, 2, 0, 0xffc070, 6], [-2, 1.6, -2, 0xffd090, 4]] },
    full: house === 'gryffindor' ? 0.9 : 1.1,
    poses: { beds: { at: [0, 1.5, r - 1.3], look: [0, 1.2, -r] } },
    make(kit, { group, props, toast, renderer }) {
      // the window over your bed: a pane of the view in it (Gryffindor’s from the tower’s top)
      const n = 16;
      const step = (Math.PI * 2) / n;
      const win = Math.round(mine / step - 0.5 + n) % n;
      const open = { [win]: { w: house === 'gryffindor' ? 1.0 : 0.8, sill: house === 'gryffindor' ? 1.1 : 1.5, head: house === 'gryffindor' ? 2.6 : 2.25, point: house === 'gryffindor' ? 0.55 : 0.5 } };
      const sides = ringWalls(kit, { r, n, h, thick: 0.6, mat: wall, open });
      kit.cyl('board', 0, -0.2, 0, r + 0.6, r + 0.6, 0.2, { seg: 32 });
      const live = [];
      if (house === 'gryffindor') {
        // under the cone: rafters from the wall’s head to a boss, boards between
        const cone = new THREE.ConeGeometry(r + 0.4, roof, 24, 1, true);
        cone.translate(0, h + roof / 2, 0);
        inward(cone);
        // (boarded: the darker roof oak read as one brown cone)
        kit.add('board', cone);
        for (let i = 0; i < 12; i++) {
          const a = (i * Math.PI * 2) / 12;
          // (a rafter from the wall’s head to the apex: stood up, leant in toward the middle, set at its midpoint)
          const g = new THREE.BoxGeometry(0.14, Math.hypot(r, roof), 0.18);
          g.rotateX(Math.atan2(r, roof));
          kit.add('darkoak', g, { at: [Math.sin(a) * r * 0.5, h + roof / 2, Math.cos(a) * r * 0.5], ry: a + Math.PI });
        }
        // the stove in the middle, its pipe up into the cone
        kit.cyl('iron', 0, 0, 0, 0.42, 0.5, 0.9, { seg: 16 });
        kit.cyl('iron', 0, 0.9, 0, 0.1, 0.1, h + roof - 1.2, { seg: 10 });
        kit.cyl(kit.glow('#ff7a2a', 1.4), 0, 0.3, 0.44, 0.14, 0.14, 0.02, { seg: 12, rx: Math.PI / 2 });
      } else {
        // a low earthen dome on its beams, a round window by your bed with the grass at it
        const dome = new THREE.SphereGeometry(r + 0.2, 28, 8, 0, Math.PI * 2, 0, Math.PI / 2);
        dome.scale(1, roof / (r + 0.2), 1);
        dome.translate(0, h, 0);
        inward(dome);
        kit.add('plaster', dome);
        for (let i = 0; i < 8; i++) kit.box('oak', 0, h + roof * 0.6, 0, 0.2, 0.22, r * 2, { ry: (i * Math.PI) / 8 });
      }
      // the beds, each with its trunk at its foot and a candle by it
      const tapers = [];
      angles.forEach((a, i) => {
        const [x, z] = bedAt(a, 1.65);
        fourPoster(kit, { at: [x, 0, z], ry: a + Math.PI, hangings: main, quilt: house === 'hufflepuff' ? ['#8a4a2a', '#5a6a2a', '#7a3a3a', '#3a5a6a', '#8a6a2a'][i] : second, carved: house === 'hufflepuff' ? 'oak' : 'darkoak' });
        const [tx, tz] = bedAt(a, 3.05);
        trunk(kit, { at: [tx, 0, tz], ry: a + Math.PI, open: a === mine, colour: ['#4a2e1c', '#2a2a2e', '#5a3a22', '#3a2a1a', '#6a3a20'][i] });
        const [cx, cz] = bedAt(a + 0.34, 0.6);
        kit.box('darkoak', cx, 0, cz, 0.42, 0.6, 0.38, { ry: a });
        tapers.push(candlestick(kit, { at: [cx, 0.6, cz], h: 0.18 }));
        if (house === 'hufflepuff') {
          // (a copper warming-pan stood by every bed, a pot on every side table)
          kit.cyl(kit.paint('#b8733a', { rough: 0.3, metal: 0.9 }), cx + 0.3 * Math.cos(a), 0.05, cz - 0.3 * Math.sin(a), 0.14, 0.14, 0.05, { rx: Math.PI / 2 - 0.2, ry: a, seg: 16 });
          pot(kit, { at: [cx + 0.12, 0.6, cz], s: 0.7 });
        }
      });
      tapers.push(sconce(kit, { at: [Math.sin(0) * (r - 0.06), 2.0, Math.cos(0) * (r - 0.06)], ry: Math.PI }));
      // the view through the window: the grounds from the tower’s top, or the grass at the sill
      const side = sides[win];
      const glassAt = [Math.sin(side.a) * (r + 0.62), side.open.sill - 0.05, Math.cos(side.a) * (r + 0.62)];
      if (house === 'gryffindor') {
        const view = createView('gryffindor', { hour: props.hour ?? 21 });
        group.add(view.pane(side.open.w + 0.1, side.open.head - side.open.sill + 0.1, glassAt, side.a + Math.PI));
        live.push({ dispose: () => view.dispose(), set: (p) => view.set(p) });
      } else if (typeof document !== 'undefined') {
        const hour = props.hour ?? 14;
        const grass = flat(paintGrass(512, { day: hour > 7 && hour < 19 ? 1 : 0 }), { renderer, w: side.open.w + 0.1, h: side.open.head - side.open.sill + 0.1, at: [glassAt[0], (side.open.sill + side.open.head) / 2, glassAt[2]], ry: side.a + Math.PI, rough: 0.6 });
        grass.mesh.material.emissiveMap = grass.mesh.material.map;
        grass.mesh.material.emissive = new THREE.Color(0.9, 0.88, 0.78);
        group.add(grass.mesh);
        live.push({ dispose: () => grass.dispose() });
      }
      return {
        tapers,
        rug: { colours: [main, second, '#2a1e14'], r: 1.4, at: [0, 0.01, house === 'gryffindor' ? 1.2 : 0] },
        live,
        doors: [
          { id: 'trunk', at: myFoot, r: 1.0, verb: 'Open', name: 'Your trunk', act: () => toast(trunkSays(props)) },
          { id: 'down', at: [0, r - 0.8], r: 1.2, verb: 'Go', name: DORMS[house].from, to: house, toAt: null },
        ],
        // (7 cm off the wall's face, as every room hangs them: on the face, the canvas was lost in the stone)
        hangs: sides.filter((s) => !s.open && Math.cos(s.a) < -0.3).map((s) => ({ at: [off(s)[0], 1.9, off(s)[1]], ry: s.ry, w: 0.8, h: 0.9 })),
      };
    },
  });
}

// Slytherin’s: a low stone room, the beds in a row, a round port into the lake over yours
function slytherin() {
  const W = 5;
  const L = 3.2;
  const H = 2.8;
  const [GREEN, SILVER] = HOUSES.slytherin.colours;
  const xs = [-3.6, -1.8, 0, 1.8, 3.6];
  return commonRoom({
    id: DORMS.slytherin.id,
    name: DORMS.slytherin.name,
    house: 'slytherin',
    bounds: { x0: -W + 0.5, x1: W - 0.5, z0: -L + 0.5, z1: L - 0.4 },
    colliders: xs.map((x) => ({ kind: 'box', at: [x, -L + 1.2], w: 1.4, d: 2.3, turn: 0 })),
    spawn: { at: [0, 0, L - 0.8], yaw: 0 },
    bed: [xs[4], -L + 2.9],
    bedName: 'Your four-poster, hung in green',
    light: { hemi: [0x7ac0a0, 0x0c100c, 0.42], points: [[W - 0.5, 1.6, -L + 1, 0x5ad89a, 5], [-W + 1, 1.9, 0, 0xffb070, 4], [-1, 2.3, 0, 0x58d890, 3]] },
    full: 0.9,
    shade: 0x0e1a16,
    poses: { beds: { at: [-W + 1, 1.5, L - 0.8], look: [W, 1.2, -L] } },
    make(kit, { group, props, toast }) {
      kit.box('stonedark', -W - 0.5, 0, 0, 1, H, L * 2 + 2);
      kit.box('stonedark', 0, 0, L + 0.5, W * 2, H, 1);
      kit.box('stonedark', 0, 0, -L - 0.5, W * 2, H, 1);
      kit.box('flags', 0, -0.3, 0, W * 2, 0.3, L * 2);
      kit.box('darkoak', 0, H, 0, W * 2 + 2, 0.3, L * 2 + 2);
      for (let i = -2; i <= 2; i++) kit.box('darkoak', i * 2, H - 0.25, 0, 0.24, 0.25, L * 2);
      // the lake wall at the east end, the round port through it
      kit.box('stonedark', W + 0.5, 0, 0, 1, H, L * 2 + 2);
      const port = new THREE.CircleGeometry(0.62, 32);
      const uSquid = uniform(2);
      const lake = lakeMaterial(uSquid);
      const glass = new THREE.Mesh(port, lake);
      glass.position.set(W - 0.02, 1.7, -L + 1.2);
      glass.rotation.y = -Math.PI / 2;
      group.add(glass);
      kit.add('brass', new THREE.TorusGeometry(0.66, 0.06, 8, 32), { at: [W - 0.04, 1.7, -L + 1.2], ry: -Math.PI / 2 });
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        kit.add('brass', new THREE.SphereGeometry(0.03, 6, 4), { at: [W - 0.08, 1.7 + Math.sin(a) * 0.66, -L + 1.2 + Math.cos(a) * 0.66] });
      }
      const tapers = [];
      xs.forEach((x, i) => {
        fourPoster(kit, { at: [x, 0, -L + 1.2], ry: 0, hangings: GREEN, quilt: SILVER, w: 1.25 });
        trunk(kit, { at: [x, 0, -L + 2.75], ry: 0, open: i === 4, colour: ['#202422', '#2a2a2e', '#1a1a1a', '#2e2a26', '#1e2420'][i] });
        // a green lamp on a chain over every bed
        kit.cyl('iron', x, 2.3, -L + 1.2, 0.012, 0.012, H - 2.3, { seg: 4 });
        kit.cyl(kit.glow('#7cffb0', 1.4), x, 2.15, -L + 1.2, 0.09, 0.13, 0.18, { seg: 10 });
      });
      tapers.push(sconce(kit, { at: [-W + 0.06, 1.8, 0], ry: Math.PI / 2 }));
      kit.box(kit.paint('#0c100c'), 0, 0, L - 0.02, 1.2, 2.2, 0.06);
      return {
        tapers,
        flame: '#6affa0',
        rug: { colours: [GREEN, SILVER, '#101410'], r: 1.1, at: [0, 0.01, 1.2] },
        live: [{ dispose: () => (port.dispose(), lake.dispose()) }],
        doors: [
          { id: 'trunk', at: [xs[4], -L + 3.0], r: 0.9, verb: 'Open', name: 'Your trunk', act: () => toast(trunkSays(props)) },
          { id: 'down', at: [0, L - 0.6], r: 1.2, verb: 'Go', name: DORMS.slytherin.from, to: 'slytherin' },
        ],
        hangs: [{ at: [-W + 0.07, 1.7, -1.4], ry: Math.PI / 2, w: 0.8, h: 1.0 }, { at: [-W + 0.07, 1.7, 1.4], ry: Math.PI / 2, w: 0.8, h: 1.0 }],
      };
    },
  });
}

// Ravenclaw’s: an octagonal turret room, a tall window in every other side, the beds between them
function ravenclaw() {
  const r = 4.6;
  const H = 4.2;
  const [BLUE, BRONZE] = HOUSES.ravenclaw.colours;
  const n = 8;
  const step = (Math.PI * 2) / n;
  // (windows on the odd sides, the door on side 0, beds against the even ones but the door’s)
  const open = { 1: { w: 1.1, sill: 0.7, head: 3.6 }, 3: { w: 1.1, sill: 0.7, head: 3.6 }, 5: { w: 1.1, sill: 0.7, head: 3.6 }, 7: { w: 1.1, sill: 0.7, head: 3.6 } };
  const beds = [2, 4, 6].map((i) => (i + 0.5) * step);
  const extra = [1.5 * step + 0.3, 7.5 * step - 0.3];
  return commonRoom({
    id: DORMS.ravenclaw.id,
    name: DORMS.ravenclaw.name,
    house: 'ravenclaw',
    bounds: { x0: -r + 0.5, x1: r - 0.5, z0: -r + 0.5, z1: r - 0.5 },
    colliders: [...ringSolids({ r }), ...beds.map((a) => ({ kind: 'box', at: [Math.sin(a) * (r - 1.2), Math.cos(a) * (r - 1.2)], w: 1.3, d: 2.2, turn: a }))],
    spawn: { at: [0, 0, r - 1.2], yaw: 0 },
    bed: [Math.sin(beds[1]) * (r - 2.7), Math.cos(beds[1]) * (r - 2.7)],
    bedName: 'Your four-poster, under the stars',
    light: { hemi: [0xc8d8ff, 0x1a1e30, 1.0], points: [[0, 3.4, 0, 0xbfd0ff, 4], [0, 1.5, 0, 0xffd8a8, 4]] },
    full: 1.25,
    shade: 0x1c2234,
    poses: { beds: { at: [0, 1.5, r - 1.2], look: [0, 2, -r] } },
    make(kit, { group, props, toast }) {
      const sides = ringWalls(kit, { r, n, h: H, thick: 0.6, mat: 'ashlar', open: { ...open, 0: { w: 1.1, sill: 0, head: 2.4 } } });
      const floor = new THREE.CylinderGeometry(r + 0.6, r + 0.6, 0.2, 8, 1);
      floor.rotateY(Math.PI / 8);
      kit.add('board', floor, { at: [0, -0.1, 0] });
      // a shallow ribbed dome of midnight blue
      const dome = new THREE.SphereGeometry(r / Math.cos(Math.PI / 8) + 0.3, 8, 6, Math.PI / 8, Math.PI * 2, 0, Math.PI / 2);
      dome.scale(1, 1.6 / (r + 0.3), 1);
      inward(dome);
      dome.translate(0, H, 0);
      // (a canopy of midnight-blue cloth, not a painted fill)
      kit.add(kit.cloth('#1a2448', { rough: 0.85, sheen: 0.5, nap: 0.3 }), dome);
      const tapers = [];
      beds.forEach((a, i) => {
        fourPoster(kit, { at: [Math.sin(a) * (r - 1.2), 0, Math.cos(a) * (r - 1.2)], ry: a + Math.PI, hangings: BLUE, quilt: BRONZE });
        trunk(kit, { at: [Math.sin(a) * (r - 2.65), 0, Math.cos(a) * (r - 2.65)], ry: a + Math.PI, open: i === 1, colour: ['#3a2a1c', '#4a3020', '#2a2830'][i] });
      });
      // (two more beds, each in the angle by a window)
      for (const a of extra) fourPoster(kit, { at: [Math.sin(a) * (r - 1.6), 0, Math.cos(a) * (r - 1.6)], ry: a + Math.PI, hangings: BLUE, quilt: BRONZE, len: 1.9, w: 1.1 });
      // a desk under the window, a telescope stood by it
      const desk = sides[3];
      kit.box('oak', desk.at[0] * 0.8, 0.72, desk.at[1] * 0.8, 1.2, 0.05, 0.6, { ry: desk.a });
      tapers.push(candlestick(kit, { at: [desk.at[0] * 0.8, 0.77, desk.at[1] * 0.8], h: 0.2 }));
      tapers.push(sconce(kit, { at: [sides[4].at[0] * 0.98, 2.4, sides[4].at[1] * 0.98], ry: sides[4].ry }));
      const view = createView('ravenclaw', { hour: props.hour ?? 21 });
      for (const s of sides.filter((x) => x.open && x.open.sill > 0)) group.add(view.pane(s.open.w + 0.1, s.open.head - s.open.sill + 0.1, [Math.sin(s.a) * (r + 0.62), s.open.sill - 0.05, Math.cos(s.a) * (r + 0.62)], s.a + Math.PI));
      kit.box(kit.paint('#0c0e18'), Math.sin(sides[0].a) * (r + 0.62), 0, Math.cos(sides[0].a) * (r + 0.62), 1.2, 2.5, 0.05, { ry: sides[0].a });
      return {
        tapers,
        rug: { colours: ['#18204a', BRONZE, '#0e1430'], r: 1.4, at: [0, 0.01, 0] },
        live: [{ dispose: () => view.dispose(), set: (p) => view.set(p) }],
        doors: [
          { id: 'trunk', at: [Math.sin(beds[1]) * (r - 3.1), Math.cos(beds[1]) * (r - 3.1)], r: 0.9, verb: 'Open', name: 'Your trunk', act: () => toast(trunkSays(props)) },
          { id: 'down', at: [0, r - 0.7], r: 1.2, verb: 'Go', name: DORMS.ravenclaw.from, to: 'ravenclaw' },
        ],
        // (a picture over each bed’s head, clear of its tester: the walls between the windows were bare; not on low,
        // which draws no more than it did)
        hangs: kit.tier === 'low' ? [] : [2, 4, 6].map((i) => ({ at: [off(sides[i])[0], 3.05, off(sides[i])[1]], ry: sides[i].ry, w: 0.8, h: 0.75 })),
      };
    },
  });
}

// Hufflepuff’s, with its own grass at a round window (no tower: the view is the ground’s)
function hufflepuff() {
  const room = round('hufflepuff', { r: 4.8, h: 2.3, wall: 'plaster', roof: 0.9 });
  return room;
}

const built = {};
export function dormOf(house) {
  if (!DORMS[house]) return null;
  built[house] ??= { gryffindor: () => round('gryffindor', { r: 5.2, h: 2.6, wall: 'stonewarm', roof: 3.6 }), slytherin, ravenclaw, hufflepuff }[house]();
  return built[house];
}

