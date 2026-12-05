// The ways between the island and the three stations hung under its rim, as
// plain numbers (no three.js): where each terrace hangs, its own floor plan,
// the stairway down to it, and the handing of a walker from one floor to the
// next. ./walk.js walks them; ./stairs.js builds what these numbers stand
// for; ./scene.js asks crossing() each frame.
//
// A terrace has its own metres (+z its front), turned and hung as
// ./terrace.js's place() does it. Its stair leaves the island's edge at a
// landing, goes down round the outside of the rim, and comes to the terrace
// at the point of its floor nearest the island: its door.
//
// TERRACES → name → { angle, out, y, flip?, face?, radius }
// PLANS → name → that terrace's plan ({ floor, solids, start, door })
// STAIRS → the island's paths (./walk.js), one a terrace, each with its `name`
// doorsOf(name) → where the rail round a floor is open: [{ angle, half }]
// worldPlan(count) → the island's plan with the stairs on it
// toWorld(name, at) / toLocal(name, at) → { x, z, yaw } between a terrace's
//   metres and the island's
// crossing(place, h, plan) → null, or { to, at: { x, z, yaw, y } }: the floor
//   a walker h on `place` ('island' or a terrace's name) has stepped onto,
//   and where on it (`plan`: the island's, from worldPlan)

import { HALL } from './hall';
import { ISLAND, islandPlan } from './island';
import { box, pathAt, pathHeight, round } from './walk';

export const TERRACES = {
  towels: { angle: 2.9, out: 37.2, y: -7, flip: true, radius: 8.6 },
  talkies: { angle: 0.2, out: 39.2, y: -9.6, radius: 11.2 },
  // (the net centre on the near side, facing out: the island's rock behind it)
  net: { angle: Math.PI / 2, out: 36.4, y: -6.6, face: 0, radius: 6.6 },
};

// three.js's rotation.y of a terrace's group, as place() sets it
const turnOf = (t) => t.face ?? (t.flip ? Math.PI - t.angle : -t.angle);
const middle = (t) => [Math.cos(t.angle) * t.out, Math.sin(t.angle) * t.out];

export function toWorld(name, { x, z, yaw = 0 }) {
  const t = TERRACES[name];
  const [cx, cz] = middle(t);
  const c = Math.cos(turnOf(t));
  const s = Math.sin(turnOf(t));
  return { x: cx + x * c + z * s, z: cz - x * s + z * c, yaw: yaw + turnOf(t) };
}

export function toLocal(name, { x, z, yaw = 0 }) {
  const t = TERRACES[name];
  const [cx, cz] = middle(t);
  const c = Math.cos(turnOf(t));
  const s = Math.sin(turnOf(t));
  return { x: (x - cx) * c - (z - cz) * s, z: (x - cx) * s + (z - cz) * c, yaw: yaw - turnOf(t) };
}

// the towel area (./towels.js): the lines' six poles, the hero's towel in
// its case, the basket; and the net centre (./netcentre.js): the booth's
// three sides and its desk, the chair, the signboard's posts
const LINES = [
  [5.9, -2.9, 4.05],
  [5.6, -0.2, 3.6],
  [5.2, 2.5, 3.15],
];
const FLOORS = {
  towels: { floor: 8, start: { x: 0, z: 6.4, yaw: 0 }, solids: [...LINES.flatMap(([x, z, top]) => [round(-x, z, 0.1, top), round(x, z, 0.1, top)]), round(4.3, 5.1, 0.85, 2.6), round(-6.3, 2.4, 0.62, 0.7)] },
  talkies: HALL,
  net: {
    floor: 6,
    start: { x: 0, z: 4.6, yaw: 0 },
    solids: [box(0, -0.6, 1.8, 0.85, 1.25), box(-1.85, -0.5, 0.05, 1.15, 2.6), box(1.85, -0.5, 0.05, 1.15, 2.6), box(0, -1.6, 1.9, 0.05, 2.6), box(-0.3, 1.3, 0.48, 0.47, 0.95), round(-2.85, -4.02, 0.12, 4.6), round(2.85, -4.02, 0.12, 4.6)],
  },
};

const SLOPE = 0.5; // a stair's fall to its run
const LANDING = 2.2; // metres level at its head and its foot
const INSIDE = 0.4; // how far inside a terrace's edge you arrive
const DOOR = 1.3; // a door's reach along the edge, either side of its middle

function stairOf(name) {
  const t = TERRACES[name];
  const edge = t.out - FLOORS[name].floor; // the terrace's floor, at its nearest to the island's middle
  // (two metres wide, the terrace's edge inside its outer side; and clear of the island's rim)
  const rIn = Math.max(ISLAND + 0.3, edge - 1.3);
  const rOut = edge + 0.7;
  const run = -t.y / SLOPE + 2 * LANDING;
  const span = run / ((rIn + rOut) / 2);
  return { name, a0: t.angle + span, a1: t.angle, rIn, rOut, head: LANDING / run, foot: LANDING / run, y1: t.y };
}

export const STAIRS = Object.keys(TERRACES).map(stairOf);
export const PLANS = Object.fromEntries(
  Object.keys(TERRACES).map((name) => {
    const t = TERRACES[name];
    const edge = t.out - FLOORS[name].floor;
    const { x, z } = toLocal(name, { x: Math.cos(t.angle) * edge, z: Math.sin(t.angle) * edge });
    return [name, { ...FLOORS[name], door: { x, z, reach: DOOR } }];
  }),
);

// doorsOf(name) → the openings in a floor's rail ({ angle, half }, in its own
//   metres): a terrace's one door, or the island's three stair heads
export function doorsOf(name) {
  if (name === 'island') return STAIRS.map((s) => ({ angle: s.a0 + (s.head / 2) * (s.a1 - s.a0), half: (s.head * Math.abs(s.a1 - s.a0)) / 2 }));
  const { door, floor } = PLANS[name];
  return [{ angle: Math.atan2(door.z, door.x), half: door.reach / floor }];
}

export const worldPlan = (count) => ({ ...islandPlan(count), paths: STAIRS });

// the middle of a stair's foot, where a walker comes out of its terrace
function footOf(p) {
  const a = p.a0 + (1 - p.foot / 2) * (p.a1 - p.a0);
  const r = (p.rIn + p.rOut) / 2;
  return { x: Math.cos(a) * r, z: Math.sin(a) * r };
}

export function crossing(place, h, plan) {
  if (place === 'island') {
    const p = pathAt(plan, h.x, h.z);
    // (only off the level foot of a stair: nobody drops onto a terrace from half-way down)
    if (!p || Math.abs(pathHeight(p, h.x, h.z) - p.y1) > 1e-6) return null;
    const at = toLocal(p.name, h);
    const far = Math.hypot(at.x, at.z);
    const { floor } = PLANS[p.name];
    // (onto the terrace's floor, or at the end of the stair: its last step is the door)
    const u = (Math.atan2(Math.sin(Math.atan2(h.z, h.x) - p.a0), Math.cos(Math.atan2(h.z, h.x) - p.a0)) / (p.a1 - p.a0) - 1) / p.foot;
    if (far > floor + 0.1 && u < -0.4) return null;
    const k = Math.min(1, (floor - INSIDE) / far);
    return { to: p.name, at: { x: at.x * k, z: at.z * k, yaw: at.yaw, y: 0 } };
  }
  const mine = PLANS[place];
  if (!mine) return null;
  const { door, floor } = mine;
  if (Math.hypot(h.x, h.z) < floor - 0.03 || Math.hypot(h.x - door.x, h.z - door.z) > door.reach) return null;
  const p = STAIRS.find((s) => s.name === place);
  return { to: 'island', at: { ...footOf(p), yaw: toWorld(place, h).yaw, y: p.y1 } };
}
