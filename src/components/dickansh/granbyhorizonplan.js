// What lies past the edge of Granby Ct, as plain data (no three.js, so it’s
// tested in Node): the compound wall along the walkable world’s bounds, the
// lanes outside it, the neighbours’ houses on their lots, a tree in each of
// their yards, the street lamps, and the tree line fading into the haze.
// Everything here is past `WALK.bounds` (./granbyplan.js), so nothing in it
// changes where anyone walks; ./granbyhorizon.js draws it. (The site
// owner’s own neighbourhood: nowhere real is drawn from.)
//
// planHorizon(detail) → { wall, houses, yard, line, lamps }
//   wall: [[x0, x1, z0, z1]] the compound wall’s lengths
//   houses: [{ x, z, w, d, box, lot, face, storeys, roof: 'hip' | 'flat',
//     tint, lit, balcony, lights, far, seed }] (w along x, d along z; face:
//     the way its front looks, '+x', '-x', '+z' or '-z'; far: drawn plainer)
//   yard, line: [{ x, z, yaw, scale, name, far }] the trees (far: drawn as
//     cards, not as the model)
//   lamps: [[x, z, yaw]] (yaw: the way the arm reaches, toward the lane)
// beyond(x, z, pad) → whether (x, z) is past the bounds by more than pad
// LANES: [[x0, x1, z0, z1]] the asphalt outside the wall

import { seeded } from '../../lib/seeded';
import { COURT, WALK } from './granbyplan';

const B = WALK.bounds;
const ROAD = COURT.road[1] + 3; // (the court’s street and its pavements, either side of x = 0)
export const FAR = 330; // (how far out the neighbourhood goes, into the fog)
const CENTRE = [0, 50]; // (the middle of the walkable world: what the far trees face)

export const beyond = (x, z, pad = 0) => x < B.x0 - pad || x > B.x1 + pad || z < B.z0 - pad || z > B.z1 + pad;

// a lane down each side, one behind the house, and a cross street over the
// court’s own past the wall (in two, either side of it)
const SIDE = [B.x1 + 4, B.x1 + 11];
const BACK = [B.z0 - 12, B.z0 - 5];
const CROSS = [B.z1 + 10, B.z1 + 17];
export const LANES = [
  [SIDE[0], SIDE[1], BACK[0], FAR],
  [-SIDE[1], -SIDE[0], BACK[0], FAR],
  [-SIDE[1], SIDE[1], BACK[0], BACK[1]],
  [-SIDE[1], -COURT.road[1], CROSS[0], CROSS[1]],
  [COURT.road[1], SIDE[1], CROSS[0], CROSS[1]],
];

const LEVELS = {
  low: { rows: 1, line: 110, yard: false, kinds: 2, tints: 3 },
  mid: { rows: 2, line: 200, yard: false, kinds: 4, tints: 6 },
  high: { rows: 2, line: 300, yard: true, kinds: 4, tints: 6 },
  ultra: { rows: 2, line: 380, yard: true, kinds: 4, tints: 6 },
};
// (two kinds of model near, four of cards far, two on low: every kind is a draw or two more)
const YARD_TREES = ['CommonTree_1', 'CommonTree_3'];
const LINE_TREES = ['CommonTree_1', 'CommonTree_2', 'CommonTree_3', 'CommonTree_5'];
const NEAR = 150; // (a neighbour’s tree further than this from the middle is drawn as cards)

const overlap = ([a0, a1, b0, b1], [c0, c1, d0, d1], pad = 0) => a0 - pad < c1 && a1 + pad > c0 && b0 - pad < d1 && b1 + pad > d0;

export function planHorizon(detail = 'high') {
  const L = LEVELS[detail] ?? LEVELS.high;
  const rand = seeded(1608);
  const pick = (list, n = list.length) => list[Math.floor(rand() * Math.min(n, list.length))];

  // the compound wall, just past the bounds, open where the street goes out
  const t = [0.3, 0.6];
  const wall = [
    [B.x1 + t[0], B.x1 + t[1], B.z0 - t[1], B.z1 + t[1]],
    [B.x0 - t[1], B.x0 - t[0], B.z0 - t[1], B.z1 + t[1]],
    [B.x0 - t[1], B.x1 + t[1], B.z0 - t[1], B.z0 - t[0]],
    [B.x0 - t[1], -ROAD, B.z1 + t[0], B.z1 + t[1]],
    [ROAD, B.x1 + t[1], B.z1 + t[0], B.z1 + t[1]],
  ];

  // the houses, a row along each lane: a lot each, the house toward its front
  const houses = [];
  const taken = [...LANES, [-ROAD, ROAD, B.z1, FAR * 2]];
  const house = (lot, face) => {
    if (taken.some((b) => overlap(b, lot)) || houses.some((h) => overlap(h.lot, lot))) return;
    const [x0, x1, z0, z1] = lot;
    const alongX = face === '+z' || face === '-z'; // (its front runs along x)
    const span = alongX ? x1 - x0 : z1 - z0;
    const deep = alongX ? z1 - z0 : x1 - x0;
    const wide = Math.min(span - 5, 11 + rand() * 4);
    const depth = Math.min(deep - 9, 9 + rand() * 3);
    const set = 4 + rand() * 1.5; // (from the front of the lot)
    const s = face[0] === '+' ? 1 : -1;
    const front = alongX ? (s > 0 ? z1 : z0) : s > 0 ? x1 : x0;
    const mid = front - s * (set + depth / 2);
    const across = (alongX ? x0 + x1 : z0 + z1) / 2 + (rand() - 0.5) * (span - wide - 4);
    const [x, z, w, d] = alongX ? [across, mid, wide, depth] : [mid, across, depth, wide];
    const r = rand();
    houses.push({
      x,
      z,
      w,
      d,
      box: [x - w / 2, x + w / 2, z - d / 2, z + d / 2],
      lot,
      face,
      storeys: 1 + (r < 0.75 ? 1 : 0) + (r < 0.2 ? 1 : 0),
      roof: rand() < 0.55 ? 'hip' : 'flat',
      tint: Math.floor(rand() * 6) % L.tints,
      lit: 0.3 + rand() * 0.5,
      balcony: rand() < 0.5,
      lights: rand() < 0.22,
      far: Math.hypot(x - CENTRE[0], z - CENTRE[1]) > NEAR - 20,
      seed: Math.floor(rand() * 1e6),
    });
  };
  const LOT = 22;
  // down each side, facing the lane (and on mid and up, a second row behind, its back to the first)
  for (const s of [1, -1])
    for (let row = 0; row < L.rows; row++) {
      const x0 = SIDE[1] + 2 + row * (LOT + 4);
      const lotX = s > 0 ? [x0, x0 + LOT] : [-x0 - LOT, -x0];
      for (let z = BACK[0] - LOT - 2 + row * 11; z + LOT < FAR; z += LOT + 2) house([...lotX, z, z + LOT], s > 0 ? '-x' : '+x');
    }
  // behind the house, facing the back lane
  for (let row = 0; row < L.rows; row++) {
    const z1 = BACK[0] - 2 - row * (LOT + 4);
    for (let x = -SIDE[1] - LOT * 2 + row * 11; x + LOT < SIDE[1] + LOT * 2; x += LOT + 2) house([x, x + LOT, z1 - LOT, z1], '+z');
  }
  // the court’s street on past the wall, and the cross street over it
  for (let z = CROSS[1] + 2; z + LOT < FAR; z += LOT + 2) for (const s of [1, -1]) house(s > 0 ? [ROAD + 3, ROAD + 3 + LOT - 2, z, z + LOT] : [-ROAD - 3 - LOT + 2, -ROAD - 3, z, z + LOT], s > 0 ? '-x' : '+x');
  for (const s of [1, -1]) for (let x = ROAD + LOT + 5; x + LOT < SIDE[0]; x += LOT + 2) house(s > 0 ? [x, x + LOT, CROSS[1] + 2, CROSS[1] + 2 + LOT] : [-x - LOT, -x, CROSS[1] + 2, CROSS[1] + 2 + LOT], '-z');

  const clearOf = (x, z, pad) => {
    const spot = [x - pad, x + pad, z - pad, z + pad];
    return !taken.some((b) => overlap(b, spot)) && !houses.some((h) => overlap(h.box, spot, 1));
  };
  const distance = (x, z) => Math.hypot(x - CENTRE[0], z - CENTRE[1]);
  const facing = (x, z) => Math.atan2(CENTRE[0] - x, CENTRE[1] - z);

  // a tree in each back yard
  const yard = [];
  for (const h of houses) {
    const [x0, x1, z0, z1] = h.lot;
    const s = h.face[0] === '+' ? 1 : -1;
    const alongX = h.face === '+z' || h.face === '-z';
    const k = rand() < 0.5 ? 0.25 : 0.75;
    const x = alongX ? x0 + (x1 - x0) * k : s > 0 ? x0 + 3 : x1 - 3;
    const z = alongX ? (s > 0 ? z0 + 3 : z1 - 3) : z0 + (z1 - z0) * k;
    if (!beyond(x, z, 2) || !clearOf(x, z, 1)) continue;
    const far = !L.yard || distance(x, z) > NEAR;
    yard.push({ x, z, yaw: far ? facing(x, z) : rand() * Math.PI * 2, scale: 0.85 + rand() * 0.4, name: far ? pick(LINE_TREES, L.kinds) : pick(YARD_TREES), far });
  }

  // the tree line: a ring of trees out past the houses, into the haze
  const line = [];
  for (let tries = 0; tries < L.line * 30 && line.length < L.line; tries++) {
    const a = rand() * Math.PI * 2;
    const r = 150 + rand() * 120;
    const x = CENTRE[0] + Math.cos(a) * r * 1.05;
    const z = CENTRE[1] + Math.sin(a) * r * 1.2;
    if (!beyond(x, z, 6) || !clearOf(x, z, 2) || line.some((o) => Math.hypot(o.x - x, o.z - z) < 5.5)) continue;
    line.push({ x, z, yaw: facing(x, z), scale: 1.1 + rand() * 0.8, name: pick(LINE_TREES, L.kinds), far: true });
  }

  // the street lamps: along each lane on the houses’ side, reaching over it
  const lamps = [];
  for (const s of [1, -1]) for (let z = B.z0 - 4; z < FAR; z += 30) lamps.push([s * (SIDE[1] + 1.2), z, s > 0 ? -Math.PI / 2 : Math.PI / 2]);
  for (let x = -66; x <= 66; x += 33) lamps.push([x, BACK[0] - 1.2, 0]);
  for (let z = CROSS[1] + 6, i = 0; z < FAR; z += 14, i++) lamps.push([(i % 2 ? -1 : 1) * (COURT.road[1] + 1.6), z, i % 2 ? Math.PI / 2 : -Math.PI / 2]);
  for (const s of [1, -1]) for (let x = ROAD + 12; x < SIDE[0] - 4; x += 24) lamps.push([s * x, CROSS[1] + 1.2, Math.PI]);

  return { wall, houses, yard, line, lamps };
}
