// Where the furniture of the towel area and the net centre stands, as plain
// numbers (no three.js), each in its terrace's own metres (+z its front):
// ./cafe.js and ./stall.js build what these say, ./routes.js turns a walker
// back from each (the picture hall's are ./hall.js's own).
//
// NET → the net centre: its cabins (the middle one the computer that's
//   used: its desk, its chair and its screen are where they always were),
//   the counter, the water cooler, the awning's posts, the mat by the door
// STALL → the towel area: its lines' poles, the hero's towel in its case,
//   the basket, the stall's bench under its awning, the tailor's machine and
//   stool, the street lamp
// netSolids() / stallSolids() → ./walk.js's solids for each

import { box, round } from './walk';

const DESK = 1.25; // a desk's top
export const NET = {
  desk: { top: DESK, z: -0.6, deep: 1.7 },
  // each cabin's middle and width; the partitions stand between and at the ends
  cabins: [
    { x: -2.95, w: 2.2 },
    { x: 0, w: 3.7, used: true },
    { x: 2.95, w: 2.2 },
  ],
  wall: { z: -1.6, top: 3.1 }, // the back, behind every cabin
  side: { z: -0.5, deep: 2.3, top: 2.6 }, // a partition
  chair: { x: -0.3, z: 1.3 },
  stools: [
    { x: -2.95, z: 1.05 },
    { x: 2.95, z: 1.05 },
  ],
  awning: { x: 4.3, z0: -1.85, z1: 1.45, back: 3.75, front: 3.4 },
  posts: [
    { x: -4.3, z: 1.35 },
    { x: 4.3, z: 1.35 },
  ],
  counter: { x: -3.7, z: 3.05, turn: 0.9, w: 1.7, d: 0.62, top: 1.1 },
  clerk: { x: -4.32, z: 2.52 }, // the stool behind the counter
  cooler: { x: 3.95, z: 3.0 },
  mat: { x: 0, z: -4.9 },
  sign: [
    { x: -2.85, z: -4.02 },
    { x: 2.85, z: -4.02 },
  ],
};

// the edges of the partitions, left to right
export const partitions = () => {
  const out = [NET.cabins[0].x - NET.cabins[0].w / 2];
  for (const c of NET.cabins) out.push(c.x + c.w / 2);
  return out;
};

export function netSolids() {
  const walls = partitions();
  const half = (walls[walls.length - 1] - walls[0]) / 2;
  return [
    box(0, NET.desk.z, half, NET.desk.deep / 2, DESK),
    ...walls.map((x) => box(x, NET.side.z, 0.05, NET.side.deep / 2, NET.side.top)),
    box(0, NET.wall.z, half + 0.05, 0.05, NET.wall.top),
    box(NET.chair.x, NET.chair.z, 0.48, 0.47, 0.95),
    ...NET.stools.map((s) => round(s.x, s.z, 0.24, 0.72)),
    ...NET.posts.map((p) => round(p.x, p.z, 0.07, NET.awning.front)),
    box(NET.counter.x, NET.counter.z, NET.counter.w / 2, NET.counter.d / 2, NET.counter.top, NET.counter.turn),
    round(NET.clerk.x, NET.clerk.z, 0.2, 0.7),
    round(NET.cooler.x, NET.cooler.z, 0.3, 1.6),
    ...NET.sign.map((p) => round(p.x, p.z, 0.12, 4.6)),
  ];
}

export const STALL = {
  // the washing lines: [half its length, z, its height]
  lines: [
    [5.9, -2.9, 3.7],
    [5.6, -0.2, 3.25],
    [5.2, 2.5, 2.8],
  ],
  hero: { x: 4.3, z: 5.1 },
  basket: { x: -6.3, z: 2.4 },
  bench: { x: -4.2, z: 4.9, w: 3.3, d: 1.15, top: 0.85 },
  // the awning over the bench, on four canes
  awning: { x0: -5.7, x1: -2.7, z0: 4.1, z1: 5.62, back: 3.25, front: 2.85 },
  machine: { x: -1.45, z: 4.75, w: 1.0, d: 0.5, top: 0.8 },
  stool: { x: -1.45, z: 5.6 },
  // (its lantern well under the island's floor, seven metres over this one: its light never reaches that floor from above)
  lamp: { x: 6.9, z: 2.9, tall: 5.6, reach: 2.6 },
};

export const awningPoles = () => [STALL.awning.x0, STALL.awning.x1].flatMap((x) => [STALL.awning.z0, STALL.awning.z1].map((z) => ({ x, z })));

export function stallSolids() {
  return [
    ...STALL.lines.flatMap(([x, z, y]) => [round(-x, z, 0.1, y + 0.35), round(x, z, 0.1, y + 0.35)]),
    round(STALL.hero.x, STALL.hero.z, 0.85, 2.6),
    round(STALL.basket.x, STALL.basket.z, 0.62, 0.7),
    box(STALL.bench.x, STALL.bench.z, STALL.bench.w / 2, STALL.bench.d / 2, STALL.bench.top),
    ...awningPoles().map((p) => round(p.x, p.z, 0.07, STALL.awning.front)),
    box(STALL.machine.x, STALL.machine.z, STALL.machine.w / 2, STALL.machine.d / 2, STALL.machine.top),
    round(STALL.stool.x, STALL.stool.z, 0.2, 0.52),
    round(STALL.lamp.x, STALL.lamp.z, 0.1, STALL.lamp.tall),
  ];
}
