// Where the mansion’s façade is dressed, as plain data (no three.js, so it’s
// tested in Node): every window on the outside of the house, worked out from
// the same walls it’s built and walked by (./granbyplan.js), the shutters
// beside them, the gutters under the eaves and the pipes down from them, the
// chimneys through the roofs and the uplighters on the porch.
// ./mansionfacade.js draws them.
//
// facadeWindows() → [{ x, y, z, ox, oz, wall, floor, i }] a window's middle
//   on its wall's outer face; (ox, oz) the way out of it; `wall` its index
//   in OUTER; `i` its place along its row
// shutters(windows) → [{ x, y, z, ox, oz, wall, floor }] a shutter's middle,
//   one either side of each window where there's room for it
// roofAt(x, z) → the roofs' height there, or null off them
// ROOFS: [{ x, z, w, d, y, h }] (as ./mansion.js builds them, with OVER)
// GUTTERS: [{ a, b }] from [x, y, z] to [x, y, z]
// DOWNPIPES: [[x, z, top]]; CHIMNEYS: [{ x, z, y0, y1 }]; UPLIGHTS: [[x, y, z]]

import { HOUSE, LEVEL, OUTER } from './granbyplan';

export const OVER = 0.8; // the eaves’ overhang
export const SHUTTER = { w: 0.5, h: 2.6 };
const FRAME = 0.95; // half a window’s frame
const CORNER = 0.9; // the most a shutter comes to the end of its wall (the quoins are there)

export const ROOFS = [
  { x: 0, z: (HOUSE.front + HOUSE.back) / 2, w: HOUSE.mid * 2, d: HOUSE.front - HOUSE.back, y: LEVEL.eaves, h: 4.2 },
  ...[-1, 1].map((s) => ({ x: (s * (HOUSE.mid + HOUSE.wing)) / 2, z: (HOUSE.wingFront + HOUSE.back) / 2, w: HOUSE.wing - HOUSE.mid, d: HOUSE.wingFront - HOUSE.back, y: LEVEL.second, h: 3.4 })),
];

export function facadeWindows() {
  const out = [];
  OUTER.forEach((w, wall) => {
    const [x0, x1, z0, z1] = w.box;
    const o = -w.inside;
    for (const { at, floors } of w.windows ?? [])
      for (const floor of floors)
        at.forEach((a, i) => {
          const y = LEVEL.ground + floor * 4.2 + 2.1;
          if (w.along === 'x') out.push({ x: a, y, z: o > 0 ? z1 : z0, ox: 0, oz: o, wall, floor, i });
          else out.push({ x: o > 0 ? x1 : x0, y, z: a, ox: o, oz: 0, wall, floor, i });
        });
  });
  return out;
}

export function shutters(windows) {
  const out = [];
  const along = (p) => (p.ox ? p.z : p.x);
  for (const w of windows) {
    const wall = OUTER[w.wall];
    const [a0, a1] = wall.along === 'x' ? [wall.box[0], wall.box[1]] : [wall.box[2], wall.box[3]];
    const row = windows.filter((o) => o.wall === w.wall && o.floor === w.floor);
    for (const s of [-1, 1]) {
      const a = along(w) + s * (FRAME + 0.15 + SHUTTER.w / 2); // (clear of the stone jamb beside the frame)
      if (a - SHUTTER.w / 2 - a0 < CORNER || a1 - a - SHUTTER.w / 2 < CORNER) continue;
      // (not over a window beside it, nor over that one's own shutter)
      if (row.some((o) => o !== w && Math.abs(along(o) - a) < FRAME + SHUTTER.w / 2)) continue;
      if (out.some((o) => o.wall === w.wall && o.floor === w.floor && Math.abs(along(o) - a) < SHUTTER.w)) continue;
      out.push({ x: w.ox ? w.x : a, y: w.y, z: w.ox ? a : w.z, ox: w.ox, oz: w.oz, wall: w.wall, floor: w.floor });
    }
  }
  return out;
}

// a hipped roof: its eaves at its edge, rising to the ridge over the shorter half
export function roofAt(x, z) {
  let best = null;
  for (const r of ROOFS) {
    const W = r.w / 2 + OVER;
    const D = r.d / 2 + OVER;
    const dx = W - Math.abs(x - r.x);
    const dz = D - Math.abs(z - r.z);
    if (dx < 0 || dz < 0) continue;
    const y = r.y + r.h * Math.min(1, Math.min(dx, dz) / Math.min(W, D));
    if (best === null || y > best) best = y;
  }
  return best;
}

// the gutters: along every eaves but where a wing’s roof meets the middle block’s wall
export const GUTTERS = ROOFS.flatMap((r, k) => {
  const W = r.w / 2 + OVER;
  const D = r.d / 2 + OVER;
  const y = r.y - 0.12;
  const wing = k > 0;
  const inner = wing ? Math.sign(r.x) * HOUSE.mid : 0; // (the middle block’s wall, for a wing)
  const clip = (x) => (wing ? Math.sign(r.x) * Math.max(Math.abs(x), HOUSE.mid) : x);
  const edges = [
    { a: [clip(r.x - W), y, r.z + D], b: [clip(r.x + W), y, r.z + D] },
    { a: [clip(r.x - W), y, r.z - D], b: [clip(r.x + W), y, r.z - D] },
  ];
  for (const s of [-1, 1]) {
    const x = r.x + s * W;
    if (wing && Math.abs(x) < Math.abs(inner)) continue;
    edges.push({ a: [x, y, r.z - D], b: [x, y, r.z + D] });
  }
  return edges;
});

// down from the gutters’ outer corners to the plinth
export const DOWNPIPES = [
  ...[-1, 1].flatMap((s) => [
    [s * (HOUSE.wing + 0.45), HOUSE.wingFront + 0.45, LEVEL.second - 0.12],
    [s * (HOUSE.wing + 0.45), HOUSE.back - 0.45, LEVEL.second - 0.12],
    [s * (HOUSE.mid + 0.35), HOUSE.front + 0.35, LEVEL.eaves - 0.12],
  ]),
];

// the chimney stacks: two up through the back of the middle roof, one at the back of each wing
export const CHIMNEYS = [
  ...[-1, 1].map((s) => ({ x: s * 6, z: HOUSE.back + 2.5, y0: LEVEL.eaves - 0.2, y1: LEVEL.eaves + 4.8 })),
  ...[-1, 1].map((s) => ({ x: s * 19, z: HOUSE.back + 3, y0: LEVEL.second - 0.2, y1: LEVEL.second + 4 })),
];

// the uplighters, on the porch between the front windows, where the washes of colour go up the walls
export const UPLIGHTS = [
  ...[-6.67, -3.2, 3.2, 6.67].map((x) => [x, LEVEL.ground, HOUSE.front + 0.6]),
  ...[-1, 1].flatMap((s) => [14, 18].map((x) => [s * x, LEVEL.ground, HOUSE.wingFront + 0.6])),
];
