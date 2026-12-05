// What is on and by the water, as rules (./waterLifeKit.js draws it): boats
// on the river, low enough to pass under the bridges' decks; a ferry going
// out to sea from its landing stage and back; sailing boats tacking about
// the bay; a container ship at anchor in the roads; the pier and the marina
// on the coast; a beach somebody has been to (umbrellas, towels, the
// lifeguards' towers and the people); and along the river, railings on the
// embankment walls and a line of trees down each promenade. In the drowned
// city (./dimensions.js), boats go up and down the streets where the cars
// were. Pure, from the map (./map.js) and a seed: plain numbers, metres,
// y up, and where a boat is is a function of the time, so a test can ask.
//
// What he can fly into is in the collisions (`solids`, put into the map's
// grid by `addSolid`: the pier, the marina's breakwater and quay, the ship,
// the ferry, which `moveSolid` carries with it); the rest is small.
//
//   RIVER_KINDS, riverBoats(seed) → [boat]     riverBoatAt(boat, t) → { x, z, yaw, speed }
//   SAILS, sailAt(i, t)   FERRY, ferryAt(t)    SHIP
//   coastPlan(seed) → { pier, marina, beach }  riverside() → { trees, posts, rails }
//   solids(plan) → [box]   ferryBox(t, water)  addSolid(world, box)  moveSolid(world, box, to)
//   streetBoats(seed, n) → [boat]              streetBoatAt(boat, t) → { x, z, yaw, speed }

import { BEACH, BRIDGES, COAST, GRID, HILLS, RIVER, WATER_Y, groundAt, rng } from './map';

const TAU = Math.PI * 2;
const wrap = (v, L) => ((v % L) + L) % L;

// ── the river: a loop down the west side and up the east (each keeping to its right) ──
const MID = (RIVER.x0 + RIVER.x1) / 2;
const NORTH = HILLS - 300; // where they turn, up in the valley
const SOUTH = COAST - BEACH - 82; // and short of the river's mouth (the widest turn ends 8 m off the sand)
// what goes on it: each kind's length, how high it stands off the water (the bridges'
// decks are 1.3 m over it: ./map.js's `-1.2`), its speed and its lane (off the middle)
export const RIVER_KINDS = {
  launch: { len: 11, top: 1.05, speed: 4.2, lane: 34 }, // an open launch, people sat in rows
  scull: { len: 13, top: 0.85, speed: 5.4, lane: 16 }, // a rowing eight
  kayak: { len: 4, top: 0.7, speed: 1.8, lane: 74 }, // by the walls
  barge: { len: 24, top: 1.1, speed: 2.6, lane: 54 }, // a low flat barge with its load
};
const loopOf = (lane) => {
  const rr = lane; // (the turn's radius: the lane's way off the middle)
  const run = SOUTH - NORTH;
  return { rr, run, L: 2 * run + TAU * rr * 0.5 };
};
// the place s metres round a lane's loop
function onLoop(lane, s) {
  const { rr, run, L } = loopOf(lane);
  s = wrap(s, L);
  if (s < run) return { x: MID - rr, z: NORTH + s, yaw: 0 }; // down the west side, south
  s -= run;
  const half = Math.PI * rr;
  if (s < half) {
    const a = s / rr; // round the south end, west to east
    return { x: MID - rr * Math.cos(a), z: SOUTH + rr * Math.sin(a), yaw: a };
  }
  s -= half;
  if (s < run) return { x: MID + rr, z: SOUTH - s, yaw: Math.PI }; // up the east side, north
  const a = (s - run) / rr;
  return { x: MID + rr * Math.cos(a), z: NORTH - rr * Math.sin(a), yaw: Math.PI + a };
}
export function riverBoats(seed = 11) {
  const r = rng(seed * 13 + 5);
  const out = [];
  const plan = { launch: 6, scull: 4, kayak: 6, barge: 3 };
  for (const [kind, n] of Object.entries(plan)) {
    const { L } = loopOf(RIVER_KINDS[kind].lane);
    // spread evenly round their loop, so two of a kind (the same speed) never meet
    for (let i = 0; i < n; i++) out.push({ id: out.length, kind, s0: ((i + r() * 0.5) / n) * L, colour: r() });
  }
  return out;
}
export function riverBoatAt(b, t) {
  const K = RIVER_KINDS[b.kind];
  const at = onLoop(K.lane, b.s0 + K.speed * t);
  return { ...at, speed: K.speed };
}

// ── the bay: sailing boats, the ferry, the ship ──
// each sail on its own ellipse, slow, in clear water
export const SAILS = [
  { c: [-1500, 2620], rx: 260, rz: 120, speed: 3.6, phase: 0.1 },
  { c: [-900, 2560], rx: 200, rz: 90, speed: 3.2, phase: 2.2 },
  { c: [-200, 2700], rx: 300, rz: 140, speed: 4.0, phase: 4.1 },
  { c: [1800, 2600], rx: 240, rz: 110, speed: 3.4, phase: 1.3 },
  { c: [2400, 2780], rx: 220, rz: 130, speed: 3.8, phase: 5.0 },
  { c: [600, 3200], rx: 260, rz: 120, speed: 3.6, phase: 3.0 },
  { c: [-2300, 2900], rx: 280, rz: 140, speed: 4.2, phase: 0.8 },
];
export function sailAt(i, t) {
  const S = SAILS[i];
  const per = TAU * Math.sqrt((S.rx ** 2 + S.rz ** 2) / 2);
  const a = S.phase + (S.speed * t * TAU) / per;
  const dir = i % 2 ? -1 : 1; // (some go round each way)
  const x = S.c[0] + Math.cos(a * dir) * S.rx;
  const z = S.c[1] + Math.sin(a * dir) * S.rz;
  return { x, z, yaw: Math.atan2(-Math.sin(a * dir) * S.rx * dir, Math.cos(a * dir) * S.rz * dir), speed: S.speed, heel: 0.12 + 0.06 * Math.sin(a * 3) };
}

// the ferry: alongside its landing stage (east of the beach, west of the river's mouth),
// out round a long loop to sea and back. `dwell` s at the stage, then round at `speed`.
export const FERRY = { stage: [800, 2208], rx: 520, rz: 900, speed: 9, dwell: 40, len: 38, beam: 11, top: 9 };
const ferryPer = TAU * Math.sqrt((FERRY.rx ** 2 + FERRY.rz ** 2) / 2);
export function ferryAt(t) {
  const cycle = FERRY.dwell + ferryPer / FERRY.speed;
  const s = wrap(t, cycle);
  const cx = FERRY.stage[0];
  const cz = FERRY.stage[1] + FERRY.rz;
  if (s < FERRY.dwell) return { x: cx, z: FERRY.stage[1], yaw: Math.PI / 2, speed: 0, berthed: true };
  // (eased off the stage and back onto it: a ferry doesn't leave at full speed)
  const k = (s - FERRY.dwell) / (cycle - FERRY.dwell);
  const e = k < 0.04 ? (k * k) / 0.08 : k > 0.96 ? 0.96 - ((1 - k) * (1 - k)) / 0.08 : k - 0.02;
  const a = (e / 0.96) * TAU;
  const x = cx + Math.sin(a) * FERRY.rx;
  const z = cz - Math.cos(a) * FERRY.rz;
  const speed = k < 0.04 ? FERRY.speed * (k / 0.04) : k > 0.96 ? FERRY.speed * ((1 - k) / 0.04) : FERRY.speed;
  return { x, z, yaw: Math.atan2(Math.cos(a) * FERRY.rx, Math.sin(a) * FERRY.rz), speed, berthed: false };
}
// the container ship, anchored in the roads waiting for a berth
export const SHIP = { x: -1250, z: 3080, yaw: Math.PI / 2 - 0.2, len: 190, beam: 30, deck: 9, stack: 20, bridge: 32 };

// ── the coast ──
export const PIER = { x: -250, z0: COAST - BEACH - 18, z1: 2410, w: 9, deck: 1.8, head: 64 };
export const MARINA = { x0: 1360, x1: 1820, z0: 2180, z1: 2345, quay: 2172 };
// the beach's stretch: in front of downtown, the river's mouth and the pier kept clear
const SAND = { x0: -900, x1: 960, z0: COAST - BEACH + 6, z1: COAST - BEACH * 0.4 - 3 };
// where nothing goes on the sand: the pier, the ferry's stage, episode 6's card (./quests.js's CARDS)
const KEEP = [
  [PIER.x, 2160, 16],
  [FERRY.stage[0], 2170, 30],
  [420, COAST - 40, 26],
];
const kept = (x, z) => KEEP.some(([kx, kz, r]) => Math.hypot(x - kx, z - kz) < r);
export const TOWERS = [-620, 160, 720]; // the lifeguards', along x, at the top of the sand

export function coastPlan(seed = 11) {
  const r = rng(seed * 17 + 3);
  // the pier: piles every 8 m down both sides, a café kiosk on its head, a few fishing off the end
  const piles = [];
  for (let z = PIER.z0 + 6; z <= PIER.z1; z += 8) for (const s of [-1, 1]) piles.push([PIER.x + s * (PIER.w / 2 - 0.4), z]);
  for (let x = -PIER.head / 2 + 4; x <= PIER.head / 2 - 4; x += 8) for (const dz of [-8, 8]) piles.push([PIER.x + x, PIER.z1 + dz]);
  const anglers = [];
  for (let k = 0; k < 5; k++) anglers.push({ x: PIER.x - PIER.head / 2 + 6 + r() * (PIER.head - 12), z: PIER.z1 + 9, yaw: 0, pose: 'stand', colour: r(), skin: r() });
  const pier = { ...PIER, piles, kiosk: { x: PIER.x + 14, z: PIER.z1, w: 8, d: 6, h: 3.6 }, anglers };

  // the marina: a quay along the shore, three pontoons out from it, the breakwater round
  // the south and east with the way in at the west, boats moored either side of each pontoon
  const M = MARINA;
  const pontoons = [1460, 1560, 1660, 1760].map((x) => ({ x, z0: M.quay + 6, z1: M.z1 - 40, w: 3 }));
  const moored = [];
  for (const p of pontoons)
    for (let z = p.z0 + 8; z < p.z1 - 4; z += 10)
      for (const s of [-1, 1]) {
        if (r() < 0.18) continue; // (an empty berth)
        const kind = r() < 0.5 ? 'yacht' : 'motor';
        moored.push({ kind, x: p.x + s * (p.w / 2 + (kind === 'yacht' ? 5 : 4.5)), z, yaw: s < 0 ? Math.PI / 2 : -Math.PI / 2, colour: r() });
      }
  const marina = { ...M, pontoons, moored, breakwater: [{ x0: M.x0 + 70, x1: M.x1 + 10, z0: M.z1 - 8, z1: M.z1 + 4 }, { x0: M.x1, x1: M.x1 + 12, z0: M.quay, z1: M.z1 + 4 }] };

  // the beach: umbrellas in loose clusters, towels by them, people lying, sitting,
  // standing at the water's edge and swimming in it, and the lifeguards' towers
  const umbrellas = [];
  const towels = [];
  const people = [];
  for (let x = SAND.x0; x < SAND.x1; x += 6 + r() * 8) {
    if (r() < 0.12) {
      x += 30 * r(); // (a stretch nobody's taken)
      continue;
    }
    const z = SAND.z0 + 3 + r() * (SAND.z1 - SAND.z0 - 8);
    if (kept(x, z) || TOWERS.some((tx) => Math.abs(x - tx) < 8)) continue;
    umbrellas.push({ x, z, tilt: (r() - 0.5) * 0.3, yaw: r() * TAU, colour: r() });
    const n = 1 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) {
      const tx = x + (r() - 0.5) * 6;
      const tz = z + 1.5 + r() * 3;
      const yaw = r() < 0.7 ? Math.PI * (r() < 0.5 ? 0 : 1) + (r() - 0.5) * 0.4 : r() * TAU;
      towels.push({ x: tx, z: tz, yaw, colour: r() });
      if (r() < 0.75) people.push({ x: tx, z: tz, yaw, pose: r() < 0.7 ? 'lie' : 'sit', colour: r(), skin: r() });
    }
  }
  for (let k = 0; k < 90; k++) {
    const x = SAND.x0 + r() * (SAND.x1 - SAND.x0);
    if (kept(x, 2170) || Math.abs(x - PIER.x) < 14) continue;
    // at the edge of the water (the sea starts at about 2,177), or out in it to the waist
    const swim = r() < 0.55;
    const z = swim ? 2182 + r() * 18 : 2168 + r() * 8;
    people.push({ x, z, yaw: r() * TAU, pose: swim ? 'swim' : 'stand', colour: r(), skin: r() });
  }
  const towers = TOWERS.map((x) => ({ x, z: SAND.z0 + 4 }));
  // the ferry's landing stage: a jetty out from the sand to where it lies alongside
  const stage = { x: FERRY.stage[0], z0: SAND.z0 + 2, z1: FERRY.stage[1] - FERRY.beam / 2, w: 6, deck: 1.4 };
  return { pier, marina, stage, beach: { umbrellas, towels, people, towers, sand: SAND } };
}

// ── along the river: railings on the walls, the promenades' trees ──
const STREET_Z = (z) => Math.abs(z - (Math.round((z - GRID.cell / 2) / GRID.cell) * GRID.cell + GRID.cell / 2));
export function riverside(seed = 11) {
  const r = rng(seed * 23 + 9);
  const z0 = HILLS + 20;
  const z1 = COAST - BEACH - 14;
  // the walls (./city.js) stand 2 m wide just outside each bank, their tops at 0.6
  const lines = [RIVER.x0 - 1, RIVER.x1 + 1];
  const gap = (z) => BRIDGES.some((b) => Math.abs(z - b) < 11);
  const posts = [];
  for (const x of lines) for (let z = z0; z <= z1; z += 3) if (!gap(z)) posts.push([x, z]);
  // the rails: runs between the bridges' gaps
  const cuts = [z0, ...BRIDGES.flatMap((b) => [b - 11, b + 11]), z1].sort((a, b) => a - b);
  const rails = [];
  for (const x of lines) for (let k = 0; k < cuts.length; k += 2) rails.push({ x, z0: cuts[k], z1: cuts[k + 1] });
  // a tree every 15 m or so down each promenade, none on an E–W street's line
  const trees = [];
  for (const x of [RIVER.x0 - 13, RIVER.x1 + 13])
    for (let z = z0 + 10; z < z1; z += 13 + r() * 5) {
      if (STREET_Z(z) < 13) continue;
      trees.push({ x: x + (r() - 0.5) * 2, z, s: 4.5 + r() * 2.5, tone: r() });
    }
  return { trees, posts, rails, top: 0.6 };
}

// ── what he can fly into ──
const box = (o) => ({ id: -1, ...o });
// the solid boxes (each with `solid`: what it is), WATER_Y the sea as the map has it
export function solids(plan) {
  const out = [];
  const P = plan.pier;
  out.push(box({ solid: 'pier', x0: P.x - P.w / 2, x1: P.x + P.w / 2, z0: P.z0, z1: P.z1 - 8, y0: P.deck - 1, y1: P.deck }));
  out.push(box({ solid: 'pier', x0: P.x - P.head / 2, x1: P.x + P.head / 2, z0: P.z1 - 8, z1: P.z1 + 10, y0: P.deck - 1, y1: P.deck }));
  const k = P.kiosk;
  out.push(box({ solid: 'kiosk', x0: k.x - k.w / 2, x1: k.x + k.w / 2, z0: k.z - k.d / 2, z1: k.z + k.d / 2, y0: P.deck, y1: P.deck + k.h }));
  const M = plan.marina;
  for (const b of M.breakwater) out.push(box({ solid: 'breakwater', ...b, y0: WATER_Y - 3, y1: 1.6 }));
  out.push(box({ solid: 'quay', x0: M.x0, x1: M.x1 + 12, z0: M.quay - 4, z1: M.quay + 6, y0: WATER_Y - 3, y1: 0.8 }));
  const G = plan.stage;
  out.push(box({ solid: 'stage', x0: G.x - G.w / 2, x1: G.x + G.w / 2, z0: G.z0, z1: G.z1, y0: G.deck - 1, y1: G.deck }));
  for (const t of plan.beach.towers) out.push(box({ solid: 'tower', x0: t.x - 1.6, x1: t.x + 1.6, z0: t.z - 1.6, z1: t.z + 1.6, y0: 0, y1: 5.2 }));
  // the ship: its hull, the stacks of boxes on it, the bridge at the stern (an axis box round each, as it lies nearly E–W)
  const S = SHIP;
  const c = Math.cos(S.yaw - Math.PI / 2);
  const sz = Math.sin(S.yaw - Math.PI / 2);
  const along = (a, h, y0, y1, solid) => {
    const xs = [S.x + c * a[0], S.x + c * a[1]];
    const zs = [S.z - sz * a[0], S.z - sz * a[1]];
    return box({ solid, float: true, x0: Math.min(...xs) - h, x1: Math.max(...xs) + h, z0: Math.min(...zs) - h, z1: Math.max(...zs) + h, y0, y1 });
  };
  for (let s = -S.len / 2; s < S.len / 2; s += 38) out.push(along([s, s + 38], S.beam / 2 - 2, WATER_Y - 8, WATER_Y + S.deck, 'ship'));
  out.push(along([-S.len / 2 + 46, S.len / 2 - 22], S.beam / 2 - 4, WATER_Y + S.deck, WATER_Y + S.deck + S.stack, 'ship'));
  out.push(along([-S.len / 2 + 12, -S.len / 2 + 26], S.beam / 2 - 6, WATER_Y + S.deck, WATER_Y + S.bridge, 'ship'));
  return out;
}
// the ferry's solid middle (its deck and saloon), where it is at t, on water at `water`
export function ferryBox(t, water = WATER_Y) {
  const f = ferryAt(t);
  const h = 9; // (an axis box round its middle: it turns, the box doesn't)
  return { x0: f.x - h, x1: f.x + h, z0: f.z - h, z1: f.z + h, y0: water - 3, y1: water + FERRY.top - 2.5 };
}

// a box into the map's grid (./map.js's 100 m squares), so the flight and `near` find it
const cells = (b, fn) => {
  for (let gx = Math.floor(b.x0 / 100); gx <= Math.floor(b.x1 / 100); gx++) for (let gz = Math.floor(b.z0 / 100); gz <= Math.floor(b.z1 / 100); gz++) fn(gx * 1000 + gz);
};
export function addSolid(world, b) {
  const out = Object.assign(b, { id: world.boxes.length });
  world.boxes.push(out);
  if (world.stamp.length < world.boxes.length) world.stamp = new Uint32Array(world.boxes.length + 16);
  cells(out, (key) => {
    if (!world.grid.has(key)) world.grid.set(key, []);
    world.grid.get(key).push(out);
  });
  return out;
}
// a solid moved: out of the squares it was in, into the ones it is in now
export function moveSolid(world, b, to) {
  cells(b, (key) => {
    const list = world.grid.get(key);
    const i = list ? list.indexOf(b) : -1;
    if (i >= 0) list.splice(i, 1);
  });
  Object.assign(b, to);
  cells(b, (key) => {
    if (!world.grid.has(key)) world.grid.set(key, []);
    world.grid.get(key).push(b);
  });
  return b;
}

// ── the drowned city's boats: up and down the streets where the cars were ──
// each goes round a loop of streets (a rectangle on the downtown grid's centre
// lines, keeping to its right), so it is never in a block
export function streetBoats(seed = 11, n = 40) {
  const r = rng(seed * 29 + 1);
  const out = [];
  for (let k = 0; k < n; k++) {
    const i0 = -7 + Math.floor(r() * 12);
    const j0 = -7 + Math.floor(r() * 12);
    const w = 1 + Math.floor(r() * 4);
    const d = 1 + Math.floor(r() * 4);
    const x0 = i0 * GRID.cell + GRID.cell / 2;
    const z0 = j0 * GRID.cell + GRID.cell / 2;
    out.push({ id: k, x0, z0, x1: x0 + w * GRID.cell, z1: z0 + d * GRID.cell, s0: r() * 4000, speed: 5 + r() * 4, colour: r(), dir: r() < 0.5 ? 1 : -1 });
  }
  return out;
}
export function streetBoatAt(b, t) {
  const W = b.x1 - b.x0;
  const D = b.z1 - b.z0;
  const L = 2 * (W + D);
  let s = wrap(b.s0 + b.speed * t * b.dir, L);
  const lane = 3.5 * b.dir; // (to the right of the centre line, whichever way round)
  let x;
  let z;
  let yaw;
  if (s < W) [x, z, yaw] = [b.x0 + s, b.z0 + lane, Math.PI / 2];
  else if ((s -= W) < D) [x, z, yaw] = [b.x1 - lane, b.z0 + s, 0];
  else if ((s -= D) < W) [x, z, yaw] = [b.x1 - s, b.z1 - lane, -Math.PI / 2];
  else [x, z, yaw] = [b.x0 + lane, b.z1 - (s - W), Math.PI];
  if (b.dir < 0) yaw += Math.PI;
  return { x, z, yaw, speed: b.speed };
}

// ── people walking: up and down the wet sand by the water (kept off the pier's and the
// stage's decks, which a walker that height would walk into) and along the pier ──
const WALKS = [
  [-880, -262],
  [-238, 788],
  [812, 950],
];
export function strollers(seed = 11, n = 40) {
  const r = rng(seed * 37 + 11);
  const out = [];
  const total = WALKS.reduce((a, [x0, x1]) => a + x1 - x0, 0);
  for (let k = 0; k < n; k++) {
    const look = { colour: r(), skin: r(), speed: 0.9 + r() * 0.6, s0: r() * 3000 };
    if (k % 6 === 5) {
      out.push({ id: k, on: 'pier', x: PIER.x + (r() < 0.5 ? -2.2 : 2.2), a: PIER.z0 + 6, b: PIER.z1 - 2, ...look });
      continue;
    }
    // (a walk chosen by its length, so the long stretch has most of them)
    let u = r() * total;
    const [a, b] = WALKS.find(([x0, x1]) => (u -= x1 - x0) < 0) ?? WALKS[1];
    out.push({ id: k, on: 'beach', z: 2172.6 + r() * 3, a, b, ...look });
  }
  return out;
}
// where one is at t: there and back along its walk, facing the way it goes
export function strollerAt(w, t) {
  const L = w.b - w.a;
  const u = wrap(w.s0 + w.speed * t, 2 * L);
  const back = u > L;
  const along = w.a + (back ? 2 * L - u : u);
  if (w.on === 'pier') return { x: w.x, y: PIER.deck, z: along, yaw: back ? Math.PI : 0 };
  return { x: along, y: groundAt(along, w.z), z: w.z, yaw: back ? -Math.PI / 2 : Math.PI / 2 };
}

// ── a speedboat round the bay's east end, a water-skier on a rope behind it ──
export const SPEEDBOAT = { c: [2300, 3150], rx: 380, rz: 160, speed: 15, rope: 20, len: 6.5 };
const speedPer = TAU * Math.sqrt((SPEEDBOAT.rx ** 2 + SPEEDBOAT.rz ** 2) / 2);
// (round the ellipse by its angle: quicker down the long sides, slower round the ends, as a boat goes)
const rate = (a) => Math.hypot(Math.sin(a) * SPEEDBOAT.rx, Math.cos(a) * SPEEDBOAT.rz); // metres a radian
const onSpeedLoop = (a) => ({ x: SPEEDBOAT.c[0] + Math.cos(a) * SPEEDBOAT.rx, z: SPEEDBOAT.c[1] + Math.sin(a) * SPEEDBOAT.rz, yaw: Math.atan2(-Math.sin(a) * SPEEDBOAT.rx, Math.cos(a) * SPEEDBOAT.rz), speed: (SPEEDBOAT.speed * rate(a) * TAU) / speedPer });
const angleAt = (t) => (SPEEDBOAT.speed * t * TAU) / speedPer;
export const speedboatAt = (t) => onSpeedLoop(angleAt(t));
// (the skier a rope's length back round the loop, swung a little out of the wake)
export function skierAt(t) {
  let a = angleAt(t);
  for (let k = 0; k < 4; k++) a -= SPEEDBOAT.rope / 4 / rate(a);
  const at = onSpeedLoop(a);
  const swing = Math.sin(t * 0.7) * 4;
  return { ...at, x: at.x + Math.cos(at.yaw) * swing, z: at.z - Math.sin(at.yaw) * swing };
}

// ── the swimming area's buoys: a line off the beach, past where anyone swims ──
export function buoys() {
  const out = [];
  for (let x = SAND.x0 + 20; x <= 620; x += 14) if (Math.abs(x - PIER.x) > 14) out.push([x, 2214]);
  return out;
}

// whether a point is on open water (the land well under the sea's level)
export const openWater = (x, z, depth = 1.5) => groundAt(x, z) < WATER_Y - depth;
