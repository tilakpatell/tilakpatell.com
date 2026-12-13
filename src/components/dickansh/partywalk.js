// Walking the party at Granby Ct: ./granbyplan.js's house, lawn and court,
// with the party's own things in the way as well (where ./heroset.js puts
// them: the stage, the stalls, the cutouts and the searchlights at the gate;
// ./heroelephants.js's temple elephants where they stand, ./herodesi.js's
// giant cutout of the King and its scaffold, the decorated bulls and the
// lantern poles; the pool's water; the palms and ./herogrounds.js's trees by
// their trunks), and the things to step up onto (the dance floor, the dais,
// the heart's stage, the mandap). Then a stride over all of it: ./hall.js's,
// the universe's paces and keys, with floors and stairs to stand on and a
// fall off an edge.
//
// partyWalk(detail, people) → a walk for granbyplan's groundAt and blocked:
//   { start, solids, floors, ramps, bounds }; `people` [[x, z]] are the
//   party's guests who stand where they are (./heroset.js's `standing`)
// elephantSolids(detail) → the elephants' rounds, where they stand at the party
// DESI: where ./herodesi.js puts the festival's things: the King's cutout
//   { x, z, w, h, face, base }, the gangireddu bulls [{ x, z, face }], the
//   lantern poles [[x, z]]; scaffoldOf(cutout) → { x, z, top }: the tower beside it
// strideOn(walk, h, input, dt) → the walker's next h:
//   h: { x, z, yaw, y, vy, speed, side }; input: hall.js's stride's. A long
//   frame is walked in slices of at most STEP_DT, so a slow device walks at
//   the same pace as a fast one, down to a frame a second; a frame past
//   MAX_DT walks MAX_DT (the scene reads a longer gap as a pause:
//   ./pacing.js's frameTime)
// placeOf(x, z, y) → the name of where that is, for the page to say (the
//   mela's too, at the end of the street: ./melaplan.js)
// indoors(x, z) → whether that's inside the house's walls

import { FOOT, METRE } from '../universe/shared/foot';
import { BALCONY, BODY, GATE_AT, GAZEBO_AT, HOUSE, LEVEL, ROOMS, STAIRS, STEP, WALK, blocked, groundAt } from './granbyplan';
import { forwardOf } from './hall';
import { footprint, herd } from './elephantplan';
import { planGrounds } from './herogrounds';
import { PALMS } from './mansion';
import { MELA, MELA_SOLIDS, inMela } from './melaplan';
import { CAP } from './pacing';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const round = (x, z, r, y1 = 3) => ({ round: [x, z, r], y0: 0, y1 });
const box = (x0, x1, z0, z1, y1 = 3) => ({ box: [x0, x1, z0, z1], y0: 0, y1 });

// The King's throne in the middle of the dance floor (./herothrone.js
// builds it): his dais, the step round it, each rise a stride's, and the
// temple tower behind his dancers
export const THRONE = {
  x: 0,
  z: 11,
  top: 0.85, // the dais: where he stands
  r: 2.4,
  step: 0.45, // the step round it
  stepR: 3,
  tower: { z: 4.4, w: 9, h: 7.6, d: 0.9 },
};

// the Telugu festival's things at the party (./herodesi.js builds them): the
// King's cutout, eleven and a half metres of him on the east lawn across from
// the stage, turned to the floor and the gate (`face`: the way it looks, a
// yaw), its scaffold beside it for the milk; the gangireddu bulls inside the
// gate, either side of the carpet, turned to it; the bamboo poles of the
// lanterns along the lawn either side of the carpet
export const DESI = {
  cutout: { x: 29, z: 6, w: 6.5, h: 11.5, face: -0.8, base: 0.9 },
  bulls: [
    { x: 6.4, z: 37.6, face: -Math.PI / 2 },
    { x: -6.4, z: 37.6, face: Math.PI / 2 },
  ],
  poles: [16, -16].flatMap((x) => [28, 36, 44].map((z) => [x, z])),
};
// the scaffold beside the cutout, on its right as you face it, a pace out in front of it
export function scaffoldOf(c = DESI.cutout) {
  const ax = Math.cos(c.face);
  const az = -Math.sin(c.face);
  const s = c.w / 2 + 1.2;
  return { x: c.x + ax * s + Math.sin(c.face) * 0.5, z: c.z + az * s + Math.cos(c.face) * 0.5, top: c.base + c.h + 0.2 };
}
const desiSolids = () => {
  const c = DESI.cutout;
  const out = [];
  // (the board and its plinth, as rounds along it; the scaffold; each bull and its head; the poles)
  for (let k = -2; k <= 2; k++) out.push(round(c.x + Math.cos(c.face) * k * (c.w / 4.4), c.z - Math.sin(c.face) * k * (c.w / 4.4), 0.85, c.base + c.h));
  const s = scaffoldOf(c);
  out.push(round(s.x, s.z, 1.05, s.top));
  for (const b of DESI.bulls) out.push(round(b.x, b.z, 1.05, 2), round(b.x + Math.sin(b.face) * 1.2, b.z + Math.cos(b.face) * 1.2, 0.45, 2));
  for (const [x, z] of DESI.poles) out.push(round(x, z, 0.3, 6));
  return out;
};

// the temple elephants where they stand at the party (./elephantplan.js's places: two on low)
export const elephantSolids = (detail = 'high') => herd(detail).flatMap((e) => footprint(e.spot).map(([x, z, r]) => round(x, z, r, 4)));

// what of the party's is in the way (./heroset.js's places for them)
export const PARTY_SOLIDS = [
  box(-10, 10, -20, -6, 1), // the pool: its edge, so no one walks on the water
  box(-26.5, -17.6, -3.2, 19.2), // the stage, the DJ's booth and the video wall
  // the food (./herostalls.js's FOOD: its test keeps these on its places)
  box(-32.6, -29.4, 20.7, 27.3), // the dosa station, under its awning
  box(-32.2, -29.5, 29.4, 33.6), // the filter coffee stall
  box(-32.2, -29.6, 14, 18.8), // the tender coconuts' cart, its heap beside it
  round(-25.4, 20, 1.15), // the tables and their chairs
  round(-25.4, 28.4, 1.15),
  round(-25.6, 33.8, 1.15),
  round(-28.2, 20.4, 0.55), // the menu on its easel
  box(-26, -18, 37.3, 38.7, 1), // the banana-leaf table
  round(-14, 22, 1), // the trophies
  round(-15, 32, 1.4), // the dancing horse
  round(17, -16, 1.2), // the champagne tower
  box(-41, -39, -13.2, -10.8, 1), // the breakup bench
  round(4.3, 23.4, 0.9), // the wind machine, by the carpet (./heroset.js WIND)
  ...[-13, 13].map((x) => box(x - 1.3, x + 1.3, GATE_AT + 1.8, GATE_AT + 5.3)), // the searchlights on their trailers, outside the gate (./herobeams.js)
  box(-12.6, -6.4, 42.5, 43.5, 12), // the Rebel Star's cutout
  box(6.4, 12.6, 42.5, 43.5, 12), // the birthday boy's
  ...[[-30, -42], [32, -36], [46, -10], [-46, 6], [-40, 30], [42, 34], [-18, -26], [20, 40]].map(([x, z]) => round(x, z, 0.6, 6)), // the disco mushrooms' stems
  ...[[-8, 50], [8, 50], [-13, 53], [13, 53], [-18, 48], [18, 48]].map(([x, z]) => round(x, z, 0.5)), // the tube men
  ...[[13, 2], [13, 14], [-13, 2], [-13, 14]].map(([x, z]) => round(x, z, 0.7, 3.2)), // the marble dancers' plinths
  { round: [THRONE.x, THRONE.z, 0.45], y0: THRONE.top, y1: THRONE.top + 2 }, // the birthday boy himself, on his dais
  box(THRONE.x - THRONE.tower.w / 2, THRONE.x + THRONE.tower.w / 2, THRONE.tower.z - THRONE.tower.d / 2, THRONE.tower.z + THRONE.tower.d / 2, THRONE.tower.h), // the tower behind his dancers
  ...PALMS.map(({ x, z }) => round(x, z, 0.45, 12)),
  ...desiSolids(), // (./herodesi.js's: the King's cutout and its scaffold, the bulls, the lantern poles)
];
// what's stood on: the dance floor and the hero's dais on it (on its step), the heart's stage, the mandap
export const PARTY_FLOORS = [
  { round: [THRONE.x, THRONE.z, THRONE.r], y: THRONE.top },
  { round: [THRONE.x, THRONE.z, THRONE.stepR], y: THRONE.step },
  { round: [24, 22, 3], y: 0.4 },
  { round: [38, 10, 3.6], y: 0.3 },
  { box: [-9.3, 9.3, -0.3, 16.3], y: 0.16 }, // (the LED floor, its edge too: ./heroset.js FLOOR)
];

export function partyWalk(detail = 'high', people = []) {
  const trees = Object.entries(planGrounds(detail))
    .filter(([name]) => name.startsWith('CommonTree') || name.startsWith('CherryBlossom'))
    .flatMap(([, items]) => items.map((t) => round(t.x, t.z, 0.45 * t.scale, 10)));
  const guests = people.map(([x, z]) => round(x, z, 0.28, 1.8));
  return { ...WALK, solids: [...WALK.solids, ...PARTY_SOLIDS, ...MELA_SOLIDS, ...elephantSolids(detail), ...trees, ...guests], floors: [...WALK.floors, ...PARTY_FLOORS] };
}

// where you are, as the page names it: the house's rooms by its plan, the
// party's places by ./heroset.js's
const ROOM_NAMES = { foyer: 'The foyer', living: 'The living hall', alcove: 'The reading nook', dining: 'The dining room', sweets: 'The sweets room', kitchen: 'The kitchen' };
const inBox = ([x0, x1, z0, z1], x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
export const indoors = (x, z) => inBox([-HOUSE.wing, HOUSE.wing, HOUSE.back, HOUSE.front], x, z);
export function placeOf(x, z, y = 0) {
  if (y >= LEVEL.first - 0.5) {
    if (inBox(BALCONY.box, x, z) && z > HOUSE.front) return 'The balcony';
    return 'The gallery';
  }
  if (inBox(STAIRS.landing, x, z) && y > LEVEL.ground + 0.5) return 'The landing';
  for (const [k, box] of Object.entries(ROOMS)) if (inBox(box, x, z) && y >= LEVEL.ground - 0.3) return ROOM_NAMES[k];
  if (inMela(x, z)) return Math.hypot(x - MELA.wheel.x, z - MELA.wheel.z) < 14 ? 'The giant wheel' : Math.hypot(x - MELA.round.x, z - MELA.round.z) < 10 ? 'The merry-go-round' : 'The mela';
  if (z > GATE_AT) return 'Granby Ct';
  if (inBox([-HOUSE.wing, HOUSE.wing, HOUSE.back, HOUSE.front], x, z)) return 'The house';
  if (inBox([HOUSE.plinth[0], HOUSE.plinth[1], HOUSE.plinth[2], -24.6], x, z)) return 'The porch';
  if (Math.hypot(x - GAZEBO_AT.x, z - GAZEBO_AT.z) <= GAZEBO_AT.r + 0.5) return 'The gazebo';
  if (inBox([-14, 14, -24, -2], x, z)) return 'The pool';
  if (inBox([-9, 9, 0, 16], x, z)) return 'The dance floor';
  if (inBox([-28, -16, -4, 20], x, z)) return 'The stage';
  if (inBox([-36, -26, 12, 36], x, z)) return 'The food stalls';
  if (Math.abs(x) < 3 && z > 16) return 'The red carpet';
  return 'The lawn';
}

export const STEP_DT = 0.05; // seconds: the longest slice a stride is taken in
export const MAX_DT = CAP; // and the most of a frame that's walked (it was 0.25: below 4 frames a second the walk fell behind the clock)

export function strideOn(walk, h, input, dt) {
  let left = clamp(dt, 0, MAX_DT);
  if (!(left > 0)) return stride(walk, h, input, 0);
  while (left > 1e-9) {
    const slice = Math.min(left, STEP_DT);
    h = stride(walk, h, input, slice);
    left -= slice;
  }
  return h;
}

function stride(walk, h, input, dt) {
  const move = clamp(input.move || 0, -1, 1);
  const strafe = clamp(input.strafe || 0, -1, 1);
  const yaw = h.yaw - clamp(input.turn || 0, -1, 1) * FOOT.turn * dt;
  const top = move > 0 ? (input.run ? FOOT.run : FOOT.walk) : FOOT.back;
  const ease = (v, want) => v + clamp(want - v, -FOOT.accel * dt, FOOT.accel * dt);
  let speed = ease(h.speed || 0, move * top);
  let side = ease(h.side || 0, strafe * FOOT.side);
  const [fx, , fz] = forwardOf(yaw);
  const dx = ((fx * speed - fz * side) / METRE) * dt;
  const dz = ((fz * speed + fx * side) / METRE) * dt;
  let { x, z } = h;
  let y = h.y || 0;
  let vy = h.vy || 0;
  // (a side at a time, so a walker slides along what's in the way; a step
  // up onto what's under the next foot is a step, not a wall)
  const free = (nx, nz) => !blocked(nx, nz, Math.max(y, groundAt(nx, nz, y, walk)), BODY, walk);
  if (dx && free(x + dx, z)) x += dx;
  if (dz && free(x, z + dz)) z += dz;
  if (x === h.x && z === h.z && (dx || dz)) speed = side = 0;
  // what's underfoot: stepped onto, stepped down (a stair's worth), or fallen to
  const floor = groundAt(x, z, y, walk);
  const grounded = vy <= 0 && y - floor <= STEP * 0.7;
  input.press?.ground(grounded, dt);
  if (grounded) {
    y = floor;
    vy = 0;
    if (input.press?.take()) vy = FOOT.jump / METRE;
  }
  if (!grounded || vy > 0) {
    vy -= (FOOT.gravity / METRE) * dt;
    y += vy * dt;
    const under = groundAt(x, z, Math.max(y, floor), walk);
    if (y <= under) {
      y = under;
      vy = 0;
    }
  }
  return { ...h, x, z, yaw, y, vy, speed, side };
}
