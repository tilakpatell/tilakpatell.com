// The Grand Staircase’s shell (the design’s §4.4), built into the room’s
// kit: a well of dark coursed masonry forty metres deep, pilasters up its
// walls ringed at every floor’s string course, tall windows under moulded
// arches with stone tracery, ribs meeting under its roof; every landing a
// slab with a moulded edge on stone corbels, a newel at its open corners;
// the galleries across on their piers, a balustrade of turned stone either
// side; a pointed doorway of dressed stone at every door. And the flight
// itself, built a unit long and a floor high for the room to stretch along
// its run: treads with nosings, a closed string and a solid stone parapet
// under a moulded coping (nothing in it that a stretch would spoil).
//
//   stairGeometry() → { stone, coping }: the flight’s two geometries (z 0…1, y 0…a floor)
//   stairShaft(kit, { top }) → { windows: [{ at, w, h, ry }], torches: [{ at: [x, y, z], side: ±1 }] }
//   doorway(kit, { y, z, side, w, h, open }): a door in the west or the east wall

import * as THREE from 'three';
import { GALLERIES, LANDINGS } from '../rules/staircases';
import { SHAFT, landingAt } from './plan/staircase';
import { archPanel } from './parts/glass';
import { PROFILES, archMould, corbel, course, join, sweep, tracery } from './parts/stone';

const H = SHAFT.half;
const N_TREADS = 18;

// y gains k for every unit of z: the flight’s slope, whatever its run
function shear(g, k) {
  g.applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 1, k, 0, 0, 0, 1, 0, 0, 0, 0, 1));
  return g;
}

export function stairGeometry() {
  const rise = SHAFT.floor;
  const stone = [];
  for (let i = 0; i < N_TREADS; i++) {
    const y = (rise * (i + 1)) / N_TREADS;
    stone.push(new THREE.BoxGeometry(1.8, 0.22, 1 / N_TREADS).translate(0, y - 0.11, (i + 0.5) / N_TREADS));
    // (the nosing: a lip proud of the riser below)
    stone.push(new THREE.BoxGeometry(1.84, 0.05, 0.2 / N_TREADS).translate(0, y - 0.025, (i + 0.04) / N_TREADS));
  }
  // the soffit under the treads, the closed strings, the parapets on them
  stone.push(shear(new THREE.BoxGeometry(1.8, 0.3, 1).translate(0, -0.2, 0.5), rise));
  const coping = [];
  for (const x of [-1, 1]) {
    stone.push(shear(new THREE.BoxGeometry(0.2, 0.9, 1).translate(x * 0.97, -0.05, 0.5), rise));
    stone.push(shear(new THREE.BoxGeometry(0.13, 0.75, 1).translate(x * 0.97, 0.75, 0.5), rise));
    // (a sunk panel’s frame down the parapet’s inner face: two bands)
    stone.push(shear(new THREE.BoxGeometry(0.03, 0.06, 1).translate(x * 0.895, 0.5, 0.5), rise));
    stone.push(shear(new THREE.BoxGeometry(0.03, 0.06, 1).translate(x * 0.895, 0.98, 0.5), rise));
    coping.push(shear(new THREE.BoxGeometry(0.26, 0.07, 1).translate(x * 0.97, 1.155, 0.5), rise));
    coping.push(shear(new THREE.BoxGeometry(0.18, 0.05, 1).translate(x * 0.97, 1.21, 0.5), rise));
  }
  return { stone: withUv(join(stone)), coping: withUv(join(coping)) };
}
const withUv = (g) => {
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  return g;
};

// a baluster of turned stone, 0.82 m high
const BALUSTER = [[0.075, 0], [0.075, 0.06], [0.045, 0.1], [0.04, 0.16], [0.075, 0.3], [0.08, 0.36], [0.05, 0.5], [0.035, 0.64], [0.05, 0.72], [0.07, 0.76], [0.07, 0.82]];
function balustrade(kit, a, b, y) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const n = Math.max(2, Math.round(len / 0.34));
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n;
    kit.add('freestone', new THREE.LatheGeometry(BALUSTER.map(([r, yy]) => new THREE.Vector2(r, yy)), 7), { at: [a[0] + (b[0] - a[0]) * k, y + 0.1, a[1] + (b[1] - a[1]) * k] });
  }
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const ry = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
  kit.box('freestone', mid[0], y, mid[1], len, 0.1, 0.24, { ry });
  kit.box('freestone', mid[0], y + 0.92, mid[1], len, 0.1, 0.26, { ry });
  kit.box('freestone', mid[0], y + 1.02, mid[1], len, 0.05, 0.18, { ry });
}

// a newel: a pier, a moulded cap, a ball on it
function newel(kit, x, y, z) {
  kit.box('freestone', x, y, z, 0.36, 1.15, 0.36);
  kit.box('freestone', x, y + 1.15, z, 0.48, 0.09, 0.48);
  kit.box('freestone', x, y + 1.24, z, 0.3, 0.07, 0.3);
  kit.add('freestone', new THREE.SphereGeometry(0.15, 12, 8), { at: [x, y + 1.44, z] });
}

export function doorway(kit, { y, z, side, w = 1.6, h = 2.8, open = false }) {
  const inX = side === 'w' ? 1 : -1;
  const wx = side === 'w' ? -H : H;
  const ry = side === 'w' ? Math.PI / 2 : -Math.PI / 2;
  const tall = h + w * 0.42;
  // a pointed arch of dressed stone proud of the wall, a roll round it, the door of planks in it (or the dark beyond)
  kit.add('ashlar', archPanel(w, tall, 0.3, { point: 0.5, frame: 0.42 }), { at: [wx + inX * 0.15, y, z], ry });
  kit.add('freestone', archMould(w, tall, PROFILES.roll.map(([o, d]) => [o * 0.8, d * 0.8]), { point: 0.5, n: 8 }), { at: [wx + inX * 0.3, y, z], ry });
  if (open) {
    kit.box(kit.paint('#0c0a08'), wx + inX * 0.04, y, z, 0.06, tall, w);
    return;
  }
  const n = 5;
  for (let i = 0; i < n; i++) kit.box(i % 2 ? 'darkoak' : 'oak', wx + inX * (0.07 + (i % 2) * 0.008), y, z - w / 2 + ((i + 0.5) * w) / n, 0.1, tall, w / n - 0.01);
  for (const yy of [0.5, h * 0.62]) {
    kit.box('iron', wx + inX * 0.135, y + yy, z - w * 0.08, 0.02, 0.09, w * 0.8);
    for (let i = 0; i < 4; i++) kit.box('iron', wx + inX * 0.15, y + yy + 0.025, z - w * 0.4 + i * w * 0.2, 0.025, 0.04, 0.04);
  }
  kit.add('iron', new THREE.TorusGeometry(0.08, 0.014, 6, 12), { at: [wx + inX * 0.15, y + h * 0.42, z + w * 0.3], ry });
}

export function stairShaft(kit, { top }) {
  // the four walls the full height, the ground floor’s flags, the dark over the ribs
  kit.box('masonrydark', -H - 0.5, 0, 0, 1, top, H * 2 + 2);
  kit.box('masonrydark', H + 0.5, 0, 0, 1, top, H * 2 + 2);
  kit.box('masonrydark', 0, 0, -H - 0.5, H * 2, top, 1);
  kit.box('masonrydark', 0, 0, H + 0.5, H * 2, top, 1);
  kit.box('flags', 0, -0.3, 0, H * 2, 0.3, H * 2);
  kit.box('stonedark', 0, top, 0, H * 2 + 2, 0.6, H * 2 + 2);
  // a plinth round the foot of the walls, a moulded string course at every floor, a cornice under the roof
  const walls = [
    { at: [-H, 0, -H], ry: 0 },
    { at: [H, 0, -H], ry: -Math.PI / 2 },
    { at: [H, 0, H], ry: Math.PI },
    { at: [-H, 0, H], ry: Math.PI / 2 },
  ];
  for (const w of walls) {
    kit.add('ashlar', course(PROFILES.plinth, H * 2), { at: [w.at[0], 0, w.at[2]], ry: w.ry });
    for (let f = 1; f < SHAFT.floors; f++) kit.add('freestone', course(PROFILES.string, H * 2), { at: [w.at[0], f * SHAFT.floor - 0.62, w.at[2]], ry: w.ry });
    kit.add('freestone', course(PROFILES.cornice, H * 2), { at: [w.at[0], top - 6.6, w.at[2]], ry: w.ry });
  }
  // pilasters up the walls between the windows and clear of the landings, a clustered pier in each corner
  const pil = (x, z, wx, wz) => {
    kit.box('ashlar', x, 0, z, wx, top - 6.2, wz);
    kit.box('freestone', x, top - 6.6, z, wx + 0.16, 0.5, wz + 0.16);
  };
  for (const x of [-8, -4, 0, 4, 8]) {
    pil(x, -H + 0.13, 0.6, 0.26);
    pil(x, H - 0.13, 0.6, 0.26);
  }
  for (const z of [-11.2, 0, 11.2]) {
    pil(-H + 0.13, z, 0.26, 0.6);
    pil(H - 0.13, z, 0.26, 0.6);
  }
  // the ribs under the roof: a pointed arch across each way and the two diagonals, a boss where they meet
  const rib = [[-0.13, -0.16], [0, -0.26], [0.13, -0.16], [0.13, 0.16], [-0.13, 0.16]];
  const spring = top - 6.2;
  const arc = (half) => {
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      const a = (i / 12) * (Math.PI / 2) * 0.9;
      pts.push([(half * (Math.cos(a) - Math.cos(Math.PI * 0.45))) / (1 - Math.cos(Math.PI * 0.45)), spring + ((top - 0.4 - spring) * Math.sin(a)) / Math.sin(Math.PI * 0.45)]);
    }
    return [...pts, ...pts.slice(0, -1).reverse().map(([x, y]) => [-x, y])];
  };
  for (const [half, ry] of [[H, 0], [H, Math.PI / 2], [H * Math.SQRT2, Math.PI / 4], [H * Math.SQRT2, -Math.PI / 4]]) kit.add('freestone', sweep(arc(half - 0.2), rib), { ry });
  kit.add('freestone', new THREE.SphereGeometry(0.5, 12, 8), { at: [0, top - 0.55, 0], scale: [1, 0.6, 1] });

  // the windows high in the end walls: a moulded arch and two lights of tracery over each
  const windows = [];
  for (let i = 0; i < 4; i++)
    for (const [y, z, ry] of [[12 + (i % 2) * 9, -H, 0], [16 + (i % 2) * 9, H, Math.PI]]) {
      const x = -6 + i * 4;
      const face = z < 0 ? 1 : -1;
      kit.add('freestone', archMould(1.8, 6.5, PROFILES.roll), { at: [x, y, z], ry });
      kit.add('freestone', tracery(1.8, 6.5, { lights: 2, bar: 0.13, depth: 0.14 }), { at: [x, y, z + face * 0.03], ry });
      kit.box('freestone', x, y - 0.2, z + face * 0.12, 2.3, 0.2, 0.24);
      windows.push({ at: [x, y, z + face * 0.025], w: 1.8, h: 6.5, ry });
    }

  // every landing: its slab, a moulded edge round its open sides, corbels under it, a newel at its open corners
  const torches = [];
  for (const l of LANDINGS) {
    const p = landingAt(l.id);
    const [x0, x1, z0, z1] = p.rect;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const s = l.side === 'w' ? 1 : -1; // (toward the well)
    const wall = l.side === 'w' ? -H : H;
    torches.push({ at: [wall + s * 0.75, p.at[1] + 2.5, p.at[2] + 1.75], side: -s }, { at: [wall + s * 0.75, p.at[1] + 2.5, p.at[2] - 1.75], side: -s });
    if (l.floor === 0) continue;
    const y = p.at[1];
    kit.box('ashlar', cx, y - 0.4, cz, x1 - x0, 0.4, z1 - z0);
    // (its top paved, as the floors are: in torchlight a smooth slab read as one brown; low keeps the slab)
    kit.box(kit.tier === 'low' ? 'freestone' : 'flags', cx + s * 0.04, y - 0.07, cz, x1 - x0 + 0.08, 0.07, z1 - z0 + 0.16);
    kit.box('freestone', cx + s * 0.02, y - 0.5, cz, x1 - x0 + 0.04, 0.1, z1 - z0 + 0.08);
    const ry = l.side === 'w' ? Math.PI / 2 : -Math.PI / 2;
    for (const zz of [z0 + 0.5, cz, z1 - 0.5]) {
      kit.add('ashlar', corbel(0.7, 1.5, 1.5), { at: [wall, y - 2.0, zz], ry });
      kit.box('ashlar', wall + s * (x1 - x0) * 0.5, y - 0.62, zz, x1 - x0 - 0.2, 0.22, 0.5);
    }
    const inner = l.side === 'w' ? x1 : x0;
    for (const zz of [z0 + 0.18, z1 - 0.18]) newel(kit, inner - s * 0.18, y, zz);
  }
  // the galleries across: the fourth floor’s bridge and the seventh’s corridor, each on an arch
  for (const [a] of GALLERIES) {
    const p = landingAt(a);
    if (p.floor === 0) continue;
    const z = p.at[2];
    const span = H * 2 - 2 * SHAFT.platform.deep;
    const y = p.at[1];
    kit.box('ashlar', 0, y - 0.4, z, span + 0.2, 0.4, SHAFT.gallery);
    for (const s of [-1, 1]) {
      const zz = z + s * (SHAFT.gallery / 2 - 0.13);
      balustrade(kit, [-span / 2, zz], [span / 2, zz], y);
      kit.box('freestone', 0, y - 0.07, z + s * (SHAFT.gallery / 2 + 0.03), span, 0.07, 0.1);
      // (the arch that carries it: a low pointed arch of two orders under each edge, wall to wall of the landings)
      kit.add('freestone', archMould(span, 3.2, [[-0.02, -0.14], [0.34, -0.14], [0.34, 0.14], [-0.02, 0.14]], { point: 0.2, n: 14 }), { at: [0, y - 3.6, zz] });
    }
    kit.add('ashlar', archPanel(span, 3.2, SHAFT.gallery - 0.5, { point: 0.2, frame: 0.05 }), { at: [0, y - 3.6, z] });
  }
  return { windows, torches };
}
