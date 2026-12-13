// The Citadel's court made a place to be in, as data (./citadel.js draws
// it, ./court.js peoples it): a covered colonnade round the north and the
// south of the Fountain Court, leaving the hall's front (west), the prow
// (east) and the seventh gate (south-east) open; stone benches facing the
// White Tree; planters of flowering shrubs; iron lamp posts the lamplighter
// lights at dusk (./errands.js); the clumps of kingsfoil (athelas) that grow
// where nobody walks; and the walks the townsfolk stroll. Pure: no
// three.js; `courtLayout.test.js` holds every piece to the walkable court
// (./layout.js's `onCourt`) and clear of what stands there.
//
//   COLUMNS [{ x, z, a }], COLONNADE { arcs, r, inner, outer, h }, BENCHES, PLANTERS,
//   LAMP_POSTS, ATHELAS, BELL, STROLLS (loops round the tree and the fountain), DRESS_COLLIDERS

import { FOUNTAIN, PROW, TREE, WALL_R } from './layout';

const circle = (id, x, z, r, o = {}) => ({ id, kind: 'circle', x, z, r, ...o });
const box = (id, x, z, w, d, turn = 0, o = {}) => ({ id, kind: 'box', x, z, w, d, turn, ...o });
const at = (r, a) => ({ x: Math.cos(a) * r, z: Math.sin(a) * r, a });

// the colonnade: columns on a ring, the covered walk behind them to the court's wall
export const COLONNADE = {
  arcs: [
    [0.62, 2.72], // the south side, from the seventh gate round to the hall
    [-2.72, -0.26], // the north, from the hall round to the prow
  ],
  r: 29.4, // the columns' ring
  inner: 28.9, // the roof's inner edge, over the columns
  outer: 32.9, // its outer, on the court's wall
  h: 4.6, // the columns' height, to the architrave
};
const STEP = 3.1; // m between columns, along the ring

export const COLUMNS = COLONNADE.arcs.flatMap(([a0, a1]) => {
  const n = Math.max(2, Math.round(((a1 - a0) * COLONNADE.r) / STEP));
  return Array.from({ length: n + 1 }, (_, i) => at(COLONNADE.r, a0 + ((a1 - a0) * i) / n));
});

// benches on a ring inside it, each facing the tree
export const BENCHES = [1.05, 1.6, 2.15, -1.05, -1.6, -2.15].map((a) => {
  const p = at(24.6, a);
  return { ...p, face: Math.atan2(TREE.z - p.z, TREE.x - p.x), w: 2.4, d: 0.7 };
});

// round stone planters of flowering shrubs, either side of the walk to the tree
export const PLANTERS = [
  { x: 2, z: 10.5, r: 1.15 },
  { x: 2, z: -10.5, r: 1.15 },
  { x: 26.5, z: 11, r: 1.15 },
  { x: 26.5, z: -11, r: 1.15 },
];

// the lamp posts: round the court inside the benches, and two on the prow
export const LAMP_POSTS = [
  ...[0.85, 1.35, 1.85, 2.35, -0.85, -1.35, -1.85, -2.35].map((a) => at(20.5, a)),
  { x: PROW.x0 + 22, z: 3.1 },
  { x: PROW.x0 + 52, z: -3.1 },
];

// the kingsfoil: low clumps tucked where the court is not walked, under the
// colonnade, at a planter's foot, in the angle of the hall, out on the prow
export const ATHELAS = [
  { id: 'colonnade-south', ...at(31.4, 1.9) },
  { id: 'colonnade-north', ...at(31.4, -1.25) },
  { id: 'planter', x: 26.6, z: -12.6 },
  { id: 'hall-angle', x: -6.6, z: 11.8 },
  { id: 'tree-root', x: TREE.x - 4.2, z: -1.6 },
  { id: 'prow', x: PROW.x0 + 66, z: 3.6 },
];

// the bell of the Citadel, on its frame south of the hall's front, rung for the hour
export const BELL = { ...at(25, 2.55), r: 2.2 };

// the townsfolk's walks: loops round the tree and round the fountain, and
// along the inside of the colonnade
export const STROLLS = [
  { x: TREE.x, z: TREE.z, rx: 6.6, rz: 6.2 },
  { x: FOUNTAIN.x, z: FOUNTAIN.z, rx: 4.6, rz: 4.4 },
  { x: 9, z: 0, rx: 13, rz: 14.5 },
  { x: 11, z: 0, rx: 15, rz: 17.5 },
];

export const DRESS_COLLIDERS = [
  ...COLUMNS.map((c, i) => circle(`column${i}`, c.x, c.z, 0.5, { top: COLONNADE.h })),
  ...BENCHES.map((b, i) => box(`bench${i}`, b.x, b.z, b.d, b.w, b.face, { top: 0.5, low: true })),
  ...PLANTERS.map((p, i) => circle(`planter${i}`, p.x, p.z, p.r, { top: 0.8, low: true })),
  ...LAMP_POSTS.map((l, i) => circle(`lamp${i}`, l.x, l.z, 0.22, { top: 3.4 })),
  circle('bell', BELL.x, BELL.z, 0.7, { top: 2.6 }),
];

// (how far the court's own wall is, for the colonnade's back)
export const COURT_WALL = WALL_R[6];
