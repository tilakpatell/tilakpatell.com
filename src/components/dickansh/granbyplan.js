// Granby Ct on foot: the house, its lawn and the court outside the gate as
// plain data (no three.js, so it’s tested in Node), and the two questions a
// walker asks of it: what am I standing on, and is anything in my way. The
// house is built from these same numbers (./mansion.js, ./mansioninside.js,
// ./granbyct.js), so what’s drawn is what’s walked. The party’s own props
// aren’t here: ./herogrounds.js keeps where those stand.
//
// The house: three floors in the middle, two in the wings, on a plinth 1.2 m
// up. Through the front doors, a foyer two floors high with a staircase in
// three flights (up the middle to a landing, then back along each side to a
// gallery that runs round to the balcony over the porch); the living hall
// in the west wing, the dining room and the kitchen in the east.
//
// WALK = { start: { x, z, yaw }, solids, floors, ramps, bounds }
//   solids: [{ box: [x0, x1, z0, z1] | round: [x, z, r], y0 = 0, y1 = 3 }]
//   floors: [{ box | round, y }] raised ground to stand on (the lawn and the
//     court are 0 everywhere in bounds)
//   ramps: [{ box, axis: 'x' | 'z', from, to }] stairs and steps: `from` the
//     height at the box’s low edge on that axis (x0 or z0), `to` at its high
//   bounds: { x0, x1, z0, z1 } the walkable world
//   yaw: hall.js’s, 0 facing −z (the house), a quarter turn left facing −x
// groundAt(x, z, y) → the height a walker at (x, z) whose feet were at y
//   stands on: the highest floor or step under them no more than STEP above
//   y (so the gallery doesn’t catch whoever walks beneath it); lower than y
//   when they’ve walked off an edge, for the caller to let them fall
// blocked(x, z, y, r = BODY) → whether a walker of radius r there, feet at
//   y, would be in something: a solid reaching above their knee and below
//   the top of their head, or out of bounds
// wallPieces(wall) → [{ box, y0, y1 }] a wall less its openings
// rampAt(ramp, x, z) → the height of a ramp’s surface there

import { tiffinFloors, tiffinSolids } from './tiffin/plan';

export const BODY = 0.3; // a walker’s radius
export const HEIGHT = 1.8; // and height
export const KNEE = 0.3; // what’s lower than this is stepped over
export const STEP = 0.5; // the most a walker steps up at a stride

// heights: the house’s floors on its plinth
export const LEVEL = {
  ground: 1.2,
  ceiling: 5.2,
  first: 5.4,
  foyerTop: 9.4,
  second: 9.6,
  eaves: 13.8,
  landing: 3.3,
  balcony: 5.75,
};
// the house in plan: the middle block, the wings set back two metres, the walls’ thickness
export const HOUSE = {
  front: -32,
  back: -48,
  mid: 10,
  wing: 22,
  wingFront: -34,
  t: 0.3,
  foyer: 7,
  plinth: [-24, 24, -50, -27],
};
export const GAZEBO_AT = { x: 30, z: -8, r: 5, top: 0.6 };
export const GATE_AT = 46;

const G = LEVEL.ground;
const T = HOUSE.t;
const F = HOUSE.front;
const B = HOUSE.back;

// The walls: an axis-aligned box each, along x or z, with its openings
// [from, to, bottom, top] (from and to along it, in the world’s metres) and
// which side is in (+1: toward +z for one along x, +x for one along z; 0 both
// are). `windows`: where the façade’s windows are along it, and on which
// floors (0 the ground), for ./mansion.js to draw; never openings.
const C = [-8.33, -5, -1.67, 1.67, 5, 8.33]; // the middle block’s windows
const W = (s) => [s * 20, s * 16, s * 12]; // a wing’s
export const WALLS = [
  // the front: the middle block, the doors in it and the balcony’s over them
  {
    box: [-HOUSE.mid, HOUSE.mid, F - T, F],
    along: 'x',
    y0: G,
    y1: LEVEL.eaves,
    inside: -1,
    holes: [
      [-1.9, 1.9, G, 4.6],
      [-0.8, 0.8, LEVEL.first, 7.9],
    ],
    windows: [
      { at: [-8.33, -5, 5, 8.33], floors: [0] },
      { at: C.filter((x) => Math.abs(x) > 2), floors: [1] }, // (the balcony’s door between them)
      { at: C, floors: [2] },
    ],
  },
  {
    box: [-HOUSE.wing, -HOUSE.mid, HOUSE.wingFront - T, HOUSE.wingFront],
    along: 'x',
    y0: G,
    y1: LEVEL.second,
    inside: -1,
    windows: [{ at: W(-1), floors: [0, 1] }],
  },
  {
    box: [HOUSE.mid, HOUSE.wing, HOUSE.wingFront - T, HOUSE.wingFront],
    along: 'x',
    y0: G,
    y1: LEVEL.second,
    inside: -1,
    windows: [{ at: W(1), floors: [0, 1] }],
  },
  // where the wings step back from the middle
  {
    box: [-HOUSE.mid, -HOUSE.mid + T, HOUSE.wingFront - T, F],
    along: 'z',
    y0: G,
    y1: LEVEL.second,
    inside: 1,
  },
  {
    box: [HOUSE.mid - T, HOUSE.mid, HOUSE.wingFront - T, F],
    along: 'z',
    y0: G,
    y1: LEVEL.second,
    inside: -1,
  },
  // the middle block’s sides over the wings’ roofs
  {
    box: [-HOUSE.mid, -HOUSE.mid + T, B, F],
    along: 'z',
    y0: LEVEL.second,
    y1: LEVEL.eaves,
    inside: 1,
    windows: [{ at: [-44, -36], floors: [2] }],
  },
  {
    box: [HOUSE.mid - T, HOUSE.mid, B, F],
    along: 'z',
    y0: LEVEL.second,
    y1: LEVEL.eaves,
    inside: -1,
    windows: [{ at: [-44, -36], floors: [2] }],
  },
  // the wings’ ends (the television’s on the west one, so its windows stand clear of it)
  {
    box: [-HOUSE.wing, -HOUSE.wing + T, B, HOUSE.wingFront],
    along: 'z',
    y0: G,
    y1: LEVEL.second,
    inside: 1,
    windows: [
      { at: [-45.6, -36.4], floors: [0] },
      { at: [-45, -41, -37], floors: [1] },
    ],
  },
  {
    box: [HOUSE.wing - T, HOUSE.wing, B, HOUSE.wingFront],
    along: 'z',
    y0: G,
    y1: LEVEL.second,
    inside: -1,
    windows: [
      { at: [-45, -37], floors: [0] }, // (the kitchen’s wall comes in between them)
      { at: [-45, -41, -37], floors: [1] },
    ],
  },
  // the back
  {
    box: [-HOUSE.wing, -HOUSE.mid, B, B + T],
    along: 'x',
    y0: G,
    y1: LEVEL.second,
    inside: 1,
    windows: [{ at: W(-1), floors: [0, 1] }],
  },
  {
    box: [-HOUSE.mid, HOUSE.mid, B, B + T],
    along: 'x',
    y0: G,
    y1: LEVEL.eaves,
    inside: 1,
    windows: [{ at: C, floors: [1, 2] }],
  },
  {
    box: [HOUSE.mid, HOUSE.wing, B, B + T],
    along: 'x',
    y0: G,
    y1: LEVEL.second,
    inside: 1,
    windows: [{ at: W(1), floors: [0, 1] }],
  },
  // inside: the foyer’s sides, two floors high, an arch through each to a wing
  {
    box: [-HOUSE.foyer - T / 2, -HOUSE.foyer + T / 2, B + T, F - T],
    along: 'z',
    y0: G,
    y1: LEVEL.foyerTop,
    inside: 0,
    holes: [[-38, -34, G, 4.4]],
  },
  {
    box: [HOUSE.foyer - T / 2, HOUSE.foyer + T / 2, B + T, F - T],
    along: 'z',
    y0: G,
    y1: LEVEL.foyerTop,
    inside: 0,
    holes: [[-38, -34, G, 4.4]],
  },
  // between the dining room and the kitchen
  {
    box: [HOUSE.foyer + T / 2, HOUSE.wing - T, -41.15, -40.85],
    along: 'x',
    y0: G,
    y1: LEVEL.ceiling,
    inside: 0,
    holes: [[13, 15, G, 3.6]],
  },
];
export const OUTER = WALLS.filter((w) => w.inside !== 0);

// the rooms, for what’s laid on their floors and lit in them
export const ROOMS = {
  foyer: [-HOUSE.foyer + T / 2, HOUSE.foyer - T / 2, B + T, F - T],
  living: [-HOUSE.wing + T, -HOUSE.foyer - T / 2, B + T, HOUSE.wingFront - T],
  alcove: [-HOUSE.mid + T, -HOUSE.foyer - T / 2, HOUSE.wingFront - T, F - T],
  dining: [HOUSE.foyer + T / 2, HOUSE.wing - T, -40.85, HOUSE.wingFront - T],
  sweets: [HOUSE.foyer + T / 2, HOUSE.mid - T, HOUSE.wingFront - T, F - T],
  kitchen: [HOUSE.foyer + T / 2, HOUSE.wing - T, B + T, -41.15],
};

// the staircase: up the middle to the landing, back along each side to the gallery
export const STAIRS = {
  middle: {
    box: [-2.2, 2.2, -43, -38.5],
    axis: 'z',
    from: LEVEL.landing,
    to: G,
  },
  west: {
    box: [-HOUSE.foyer + T / 2, -5, -43, -38.5],
    axis: 'z',
    from: LEVEL.landing,
    to: LEVEL.first,
  },
  east: {
    box: [5, HOUSE.foyer - T / 2, -43, -38.5],
    axis: 'z',
    from: LEVEL.landing,
    to: LEVEL.first,
  },
  landing: [-HOUSE.foyer + T / 2, HOUSE.foyer - T / 2, B + T, -43],
  gallery: [
    [-HOUSE.foyer + T / 2, HOUSE.foyer - T / 2, -34.5, F], // (through the wall, out of the balcony’s door)
    [-HOUSE.foyer + T / 2, -5, -38.5, -34.5],
    [5, HOUSE.foyer - T / 2, -38.5, -34.5],
  ],
  // the rails round what can be fallen off: [box, y0, y1]
  rails: [
    [[-2.35, -2.2, -43, -38.5], G, LEVEL.landing + 1],
    [[2.2, 2.35, -43, -38.5], G, LEVEL.landing + 1],
    [[-5, -4.85, -43, -38.5], G, LEVEL.first + 1],
    [[4.85, 5, -43, -38.5], G, LEVEL.first + 1],
    [[-5, -4.85, -38.5, -34.5], LEVEL.first, LEVEL.first + 1],
    [[4.85, 5, -38.5, -34.5], LEVEL.first, LEVEL.first + 1],
    [[-4.85, -2.35, -43.15, -43], LEVEL.landing, LEVEL.landing + 1],
    [[2.35, 4.85, -43.15, -43], LEVEL.landing, LEVEL.landing + 1],
    [[-4.85, 4.85, -34.65, -34.5], LEVEL.first, LEVEL.first + 1],
  ],
};
export const BALCONY = { box: [-9, 9, F, -27.8], y: LEVEL.balcony };
export const PORCH = {
  steps: { box: [-5, 5, HOUSE.plinth[3], -24.6], axis: 'z', from: G, to: 0 },
  columns: Array.from({ length: 6 }, (_, i) => [-7.5 + i * 3, F + 3.4]),
};

// What stands in the rooms: each drawn by its kind (./mansioninside.js) in
// its box (or round), facing where `face` says ('+x', '-x', '+z', '-z': the
// way someone sat on it looks).
export const FURNITURE = [
  // the foyer
  { kind: 'urli', round: [0, -36.4, 0.8], y1: G + 0.6 },
  { kind: 'lamp', round: [-3, -38.2, 0.35], y1: G + 2.1 },
  { kind: 'lamp', round: [3, -38.2, 0.35], y1: G + 2.1 },
  { kind: 'leaf', box: [-2.05, -1.9, -34.15, F - T], y1: 4.6 },
  { kind: 'leaf', box: [1.9, 2.05, -34.15, F - T], y1: 4.6 },
  // the living hall
  { kind: 'tv', box: [-21.7, -21.2, -43, -39], y1: G + 0.6 },
  { kind: 'sofa', box: [-15.3, -14.3, -43.4, -38.6], face: '-x' },
  { kind: 'sofa', box: [-19.8, -16.2, -45.6, -44.6], face: '+z' },
  { kind: 'sofa', box: [-19.8, -16.2, -37.4, -36.4], face: '-z' },
  { kind: 'table', box: [-18.6, -16.8, -41.8, -40.2], y1: G + 0.45 },
  { kind: 'jhula', box: [-13.4, -10.8, -37, -35.8], face: '+z' },
  { kind: 'lamp', round: [-21, -47, 0.35], y1: G + 2.1 },
  { kind: 'lamp', round: [-8, -47, 0.35], y1: G + 2.1 },
  { kind: 'puja', box: [-9.6, -7.4, -33.2, F - T], face: '-z' },
  // the dining room, and its sweets
  { kind: 'dining', box: [10.2, 18.8, -38.9, -36.3] },
  { kind: 'sideboard', box: [16.2, 21.2, -40.85, -40.35], face: '+z' }, // (clear of the kitchen’s door)
  { kind: 'sweets', box: [7.4, 9.6, -33.2, F - T], face: '-z' },
  { kind: 'lamp', round: [21, -35.2, 0.35], y1: G + 2.1 },
  // the kitchen
  { kind: 'counter', box: [7.3, 21.7, B + T, -47.05], face: '+z' },
  { kind: 'counter', box: [21.05, 21.7, -47.05, -42.6], face: '-x' },
  { kind: 'island', box: [12, 17, -45.2, -43.8] },
  { kind: 'fridge', box: [7.3, 8.4, -42.6, -41.25], face: '+x' },
];

// The court outside the gate: a turning circle with the drive in from the
// gate, the street out of it, and the neighbours along it. (The site owner’s
// own design, not anywhere real.)
export const COURT = {
  circle: { x: 0, z: 82, r: 13, pave: 3, island: 3.5 },
  drive: [-4.5, 4.5, GATE_AT + 1.2, 70],
  road: [-6, 6, 93, 170],
  // lots: a house each, its front to the road (face: which way it looks;
  // (the lot east of the circle, nearest the gate, is the Tiffin House's: ./tiffin/plan.js)
  // roof: its tiles’ colour, or flat; lit: how many of its windows are)
  houses: [
    { x: -31, z: 78, face: '+x', roof: 0x8e3a22, wall: 0xf1e9dc, lit: 0.8 },
    { x: -26, z: 112, face: '+x', roof: 0x6b2a1c, wall: 0xf6ead2, lit: 0.5 },
    { x: 26, z: 112, face: '-x', roof: 0x8e3a22, wall: 0xe9dcc8, lit: 0.7 },
    { x: -26, z: 142, face: '+x', roof: 'flat', wall: 0xe9dcc8, lit: 0.4 },
    { x: 26, z: 142, face: '-x', roof: 0x6b2a1c, wall: 0xf1e9dc, lit: 0.6, lights: true },
  ],
  lot: { w: 22, d: 18, house: [14, 10], wall: 1.3 },
  // parked at the kerb: [x, z, yaw, colour]; the baraat’s car outside the gate, facing it
  cars: [
    [4.6, 100, 0, 0xb3122e],
    [-4.6, 108, Math.PI, 0x1f3a6b],
    [4.6, 124, 0, 0xd8d8d8],
    [-4.6, 136, Math.PI, 0x222428],
    [4.6, 150, 0, 0x6b6f75],
    [-4.6, 158, Math.PI, 0xe0b23a],
  ],
  baraat: [7.8, 63, 0],
  // the street lamps: round the circle on its pavement, then along the street’s
  lamps: [
    [-11.5, 72.4],
    [11.5, 72.4],
    [-12.3, 90.6],
    [12.3, 90.6],
    [-7.6, 106],
    [7.6, 120],
    [-7.6, 134],
    [7.6, 148],
    [-7.6, 162],
  ],
  sign: [7.4, 96],
};

// the house’s lot, a house on it and its car, in the world (pure, for the walk and the drawing alike)
export function lotOf(h) {
  const { w, d, house } = COURT.lot;
  const s = h.face === '+x' ? 1 : -1; // (toward the road)
  const front = h.x + (s * d) / 2;
  const hx = h.x - s * 2; // (the house a little back on its lot)
  return {
    wall: [h.x - d / 2, h.x + d / 2, h.z - w / 2, h.z + w / 2],
    front,
    gate: [h.z - 2.2, h.z + 1.4],
    house: [hx - house[1] / 2, hx + house[1] / 2, h.z - house[0] / 2, h.z + house[0] / 2],
    car: [front - s * 3.2, h.z - 4.6], // (to the side, clear of the way in)
    // its front door, the steps up to it, the tulsi in the yard, the tree at the back
    door: [hx + s * (house[1] / 2), h.z + 3.5],
    steps: s > 0 ? [hx + house[1] / 2, hx + house[1] / 2 + 0.9, h.z + 2.5, h.z + 4.5] : [hx - house[1] / 2 - 0.9, hx - house[1] / 2, h.z + 2.5, h.z + 4.5],
    tulsi: [h.x + s * 6, h.z + 6.5],
    tree: [h.x - s * 8, h.z - 9],
    s,
  };
}

// the hedge round the lawn (./mansion.js’s 48 lengths, less those in the gate), as rounds along each
export const HEDGE = Array.from({ length: 48 }, (_, i) => {
  const a = (i / 48) * Math.PI * 2;
  return { a, x: Math.cos(a) * 62, z: Math.sin(a) * 60 };
}).filter(({ x, z }) => !(z > 40 && Math.abs(x) < 9));

// a wall less its openings: its length cut at every opening’s ends, and each
// stretch’s height less what’s open in it
export function wallPieces(wall) {
  const [x0, x1, z0, z1] = wall.box;
  const alongX = wall.along === 'x';
  const [a0, a1] = alongX ? [x0, x1] : [z0, z1];
  const holes = wall.holes ?? [];
  const cuts = [...new Set([a0, a1, ...holes.flatMap(([f, t]) => [f, t]).filter((a) => a > a0 && a < a1)])].sort((p, q) => p - q);
  const out = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const [s, e] = [cuts[i], cuts[i + 1]];
    let spans = [[wall.y0, wall.y1]];
    for (const [f, t, b, top] of holes) {
      if (f >= e || t <= s) continue;
      spans = spans.flatMap(([lo, hi]) => (top <= lo || b >= hi ? [[lo, hi]] : [lo < b ? [lo, b] : null, top < hi ? [top, hi] : null].filter(Boolean)));
    }
    for (const [lo, hi] of spans)
      out.push({
        box: alongX ? [s, e, z0, z1] : [x0, x1, s, e],
        y0: lo,
        y1: hi,
      });
  }
  // (stretches of the same height side by side, as one)
  const merged = [];
  for (const p of out) {
    const last = merged.find((m) => m.y0 === p.y0 && m.y1 === p.y1 && (alongX ? m.box[1] === p.box[0] : m.box[3] === p.box[2]));
    if (last) {
      if (alongX) last.box[1] = p.box[1];
      else last.box[3] = p.box[3];
    } else merged.push({ ...p, box: [...p.box] });
  }
  return merged;
}

export function rampAt(r, x, z) {
  const [x0, x1, z0, z1] = r.box;
  const k = r.axis === 'x' ? (x - x0) / (x1 - x0) : (z - z0) / (z1 - z0);
  return r.from + (r.to - r.from) * Math.min(1, Math.max(0, k));
}

// what’s under a flight of stairs, solid to the floor beneath it in slices
// as high as the flight’s lowest in each, so it’s climbed from its foot and
// never walked under
function underStairs(r, floor, n = 8) {
  const [x0, x1, z0, z1] = r.box;
  return Array.from({ length: n }, (_, i) => {
    const [s, e] = [i / n, (i + 1) / n];
    const box = r.axis === 'x' ? [x0 + (x1 - x0) * s, x0 + (x1 - x0) * e, z0, z1] : [x0, x1, z0 + (z1 - z0) * s, z0 + (z1 - z0) * e];
    const low = Math.min(r.from + (r.to - r.from) * s, r.from + (r.to - r.from) * e);
    return { box, y0: floor, y1: low };
  });
}

const solidOf = (f) => (f.round ? { round: f.round, y0: f.y0 ?? G, y1: f.y1 ?? G + 1 } : { box: f.box, y0: f.y0 ?? G, y1: f.y1 ?? G + 1 });

function courtSolids() {
  const out = [];
  const wall = (box) => out.push({ box, y0: 0, y1: COURT.lot.wall });
  for (const h of COURT.houses) {
    const lot = lotOf(h);
    out.push({ box: lot.house, y0: 0, y1: 8 }, { box: lot.steps, y0: 0, y1: 0.6 });
    // the compound wall, round three sides and across the front either side of its gate
    const [wx0, wx1, wz0, wz1] = lot.wall;
    const back = lot.s > 0 ? wx0 : wx1;
    wall([back - 0.15, back + 0.15, wz0, wz1]);
    for (const z of [wz0, wz1]) wall([wx0, wx1, z - 0.15, z + 0.15]);
    wall([lot.front - 0.15, lot.front + 0.15, wz0, lot.gate[0]]);
    wall([lot.front - 0.15, lot.front + 0.15, lot.gate[1], wz1]);
    const [cx, cz] = lot.car;
    out.push({ box: [cx - 2.2, cx + 2.2, cz - 0.95, cz + 0.95], y0: 0, y1: 1.5 });
    out.push({ round: [...lot.tulsi, 0.45], y0: 0, y1: 1 }, { round: [...lot.tree, 0.4], y0: 0, y1: 8 });
  }
  const car = (x, z, yaw) => (Math.abs(Math.sin(yaw)) > 0.5 ? [x - 2.2, x + 2.2, z - 0.95, z + 0.95] : [x - 0.95, x + 0.95, z - 2.2, z + 2.2]);
  for (const [x, z, yaw] of COURT.cars) out.push({ box: car(x, z, yaw), y0: 0, y1: 1.5 });
  out.push({ box: car(...COURT.baraat), y0: 0, y1: 1.6 });
  for (const [x, z] of COURT.lamps) out.push({ round: [x, z, 0.2], y0: 0, y1: 6 });
  out.push({ round: [...COURT.sign, 0.12], y0: 0, y1: 3 });
  // the island in the middle of the circle, its kerb knee high
  const c = COURT.circle;
  out.push({ round: [c.x, c.z, c.island], y0: 0, y1: 0.45 });
  // the Tiffin House on its lot east of the circle (./tiffin/plan.js)
  out.push(...tiffinSolids());
  return out;
}
function houseSolids() {
  const out = [{ box: HOUSE.plinth, y0: 0, y1: G }];
  for (const w of WALLS) for (const p of wallPieces(w)) out.push(p);
  for (const [x, z] of PORCH.columns) out.push({ round: [x, z, 0.4], y0: G, y1: LEVEL.first });
  // the porch steps’ cheeks, an urn on each
  const [sx0, sx1, sz0, sz1] = PORCH.steps.box;
  out.push({ box: [sx0 - 0.6, sx0, sz0, sz1], y0: 0, y1: 2 }, { box: [sx1, sx1 + 0.6, sz0, sz1], y0: 0, y1: 2 });
  out.push(...underStairs(STAIRS.middle, G), ...underStairs(STAIRS.west, G), ...underStairs(STAIRS.east, G));
  out.push({ box: STAIRS.landing, y0: G, y1: LEVEL.landing });
  for (const [box, y0, y1] of STAIRS.rails) out.push({ box, y0, y1 });
  // the balcony’s rail, round its three open sides
  const [bx0, bx1, , bz1] = BALCONY.box;
  out.push({
    box: [bx0, bx1, bz1 - 0.2, bz1],
    y0: BALCONY.y,
    y1: BALCONY.y + 1.1,
  });
  for (const x of [bx0, bx1 - 0.2]) out.push({ box: [x, x + 0.2, F, bz1], y0: BALCONY.y, y1: BALCONY.y + 1.1 });
  for (const f of FURNITURE) out.push(solidOf(f));
  return out;
}

function gardenSolids() {
  const g = GAZEBO_AT;
  const out = [{ round: [g.x, g.z, g.r], y0: 0, y1: g.top }];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    out.push({
      round: [g.x + Math.cos(a) * 4.3, g.z + Math.sin(a) * 4.3, 0.25],
      y0: g.top,
      y1: 4.2,
    });
  }
  for (const s of [-1, 1])
    out.push({
      box: [s * 4.6 - 0.6, s * 4.6 + 0.6, GATE_AT - 0.6, GATE_AT + 0.6],
      y0: 0,
      y1: 6,
    });
  // the hedge: each length a row of rounds along it
  for (const h of HEDGE)
    for (const k of [-3.3, -1.65, 0, 1.65, 3.3])
      out.push({
        round: [h.x - Math.sin(h.a) * k, h.z + Math.cos(h.a) * k, 0.95],
        y0: 0,
        y1: 1.8,
      });
  return out;
}

export const WALK = {
  start: { x: 0, z: GATE_AT - 3, yaw: 0 },
  solids: [...houseSolids(), ...gardenSolids(), ...courtSolids()],
  floors: [
    { box: HOUSE.plinth, y: G },
    { box: STAIRS.landing, y: LEVEL.landing },
    ...STAIRS.gallery.map((box) => ({ box, y: LEVEL.first })),
    { box: BALCONY.box, y: BALCONY.y },
    { round: [GAZEBO_AT.x, GAZEBO_AT.z, GAZEBO_AT.r], y: GAZEBO_AT.top },
    ...tiffinFloors(),
  ],
  ramps: [
    PORCH.steps,
    STAIRS.middle,
    STAIRS.west,
    STAIRS.east,
    {
      box: [GAZEBO_AT.x - 6.4, GAZEBO_AT.x - GAZEBO_AT.r + 0.2, GAZEBO_AT.z - 1.5, GAZEBO_AT.z + 1.5],
      axis: 'x',
      from: 0,
      to: GAZEBO_AT.top,
    },
  ],
  // (out to the mela’s far wall, past the end of the street’s houses: ./melaplan.js)
  bounds: { x0: -72, x1: 72, z0: -66, z1: 250 },
};

const inBox = ([x0, x1, z0, z1], x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
const on = (f, x, z) => (f.round ? Math.hypot(x - f.round[0], z - f.round[1]) <= f.round[2] : inBox(f.box, x, z));

export function groundAt(x, z, y = 0, walk = WALK) {
  let best = 0;
  for (const f of walk.floors) if (f.y > best && f.y <= y + STEP && on(f, x, z)) best = f.y;
  for (const r of walk.ramps) {
    if (!inBox(r.box, x, z)) continue;
    const h = rampAt(r, x, z);
    if (h > best && h <= y + STEP) best = h;
  }
  return best;
}

export function blocked(x, z, y = 0, r = BODY, walk = WALK) {
  const b = walk.bounds;
  if (x - r < b.x0 || x + r > b.x1 || z - r < b.z0 || z + r > b.z1) return true;
  // (an indexed loop and a square for Math.hypot: run on every stride's slice against hundreds
  // of solids, the two made garbage each frame, a stutter's worth)
  const { solids } = walk;
  for (let i = 0; i < solids.length; i++) {
    const s = solids[i];
    if ((s.y0 ?? 0) >= y + HEIGHT || (s.y1 ?? 3) <= y + KNEE) continue;
    if (s.box) {
      if (x + r > s.box[0] && x - r < s.box[1] && z + r > s.box[2] && z - r < s.box[3]) return true;
    } else {
      const dx = x - s.round[0];
      const dz = z - s.round[1];
      const reach = s.round[2] + r;
      if (dx * dx + dz * dz < reach * reach) return true;
    }
  }
  return false;
}
