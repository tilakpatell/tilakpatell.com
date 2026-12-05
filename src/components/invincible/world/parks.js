// The city's parks and squares, as plain data from ./map.js: what stands in
// every park block by its role (./map.js's parkRole: the big park's lawns,
// groves, gardens, pond, bandstand and playgrounds, the waterfront's, the
// pocket parks, the market square), on the Guardians' plaza (fountains,
// flags, the paving's inlay, people gathered), on the sports ground by the
// school and along the green belt's path; the solid things among them as
// boxes for ./map.js's index; and the people in them, where each is at a
// time. Pure, from the map alone, so a test holds it all off the roads, out
// of the river and the buildings, out of the plaza's four ways in and off the
// missions' spots (./parkKit.js draws it).
//
//   PT                                   the streamed square, metres
//   ptileOf(x, z) → key                  ptilesNear(x, z, r) → [key]
//   parkBlocks() → [{ i, j, cx, cz, role }]
//   planParks(world) → { tiles: Map(key → bundle), boxes, people, trees }
//     a bundle: { trees, bushes, flowers, grass, rocks, streets (the kit's: { x, z, yaw, s, v }; streets the pavements' trees),
//       benches, lamps, fountains, ponds, bandstands, stalls, play, surfaces, beds,
//       blankets, pavings, flags, goals, hoops, paths, sculptures, people }
//   sportsLayout(ground) → { track, pitch, courts }   (the map's `sports` landmark)
//   inPlazaWay(x, z) → bool
//   personAt(p, t) → { x, z, y, yaw, gait (0 still, 1 walk, 2 run), pose, s }

import { BELT, CITY, GRID, LOT, RING, RING_W, beltClear, beltMeadow, beltPath, parkRole, rng } from './map';
import { TILE, furnitureIn } from './streetPlan';

export const PT = 200;
export const ptileOf = (x, z) => `${Math.floor(x / PT)},${Math.floor(z / PT)}`;
export function ptilesNear(x, z, r) {
  const out = [];
  for (let i = Math.floor((x - r) / PT); i <= Math.floor((x + r) / PT); i++) for (let j = Math.floor((z - r) / PT); j <= Math.floor((z + r) / PT); j++) out.push(`${i},${j}`);
  return out;
}

const CROSS = 2.2; // the half width of a park block's cross of paths (./ground.js's)
const TAU = Math.PI * 2;
// (a seed from a block, for its own numbers)
const seedOf = (i, j, k = 0) => (Math.imul(i | 0, 73856093) ^ Math.imul(j | 0, 19349663) ^ Math.imul(k | 0, 83492791)) >>> 0;
// the yaw that faces from (x, z) toward (tx, tz) (three's: a model looks down its own +z)
const facing = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
// off a block's cross of paths, by a margin
const offCross = (lx, lz, m = 0.6) => Math.abs(lx) > CROSS + m && Math.abs(lz) > CROSS + m;

// Every park block, with its role.
export function parkBlocks() {
  const out = [];
  for (let i = Math.ceil(CITY.x0 / GRID.cell); i <= Math.floor(CITY.x1 / GRID.cell); i++)
    for (let j = Math.ceil(CITY.z0 / GRID.cell); j <= Math.floor(CITY.z1 / GRID.cell); j++) {
      const role = parkRole(i, j);
      if (role) out.push({ i, j, cx: i * GRID.cell, cz: j * GRID.cell, role });
    }
  return out;
}

// The sports ground: the suburb block south of the school's field (./map.js's `sports`
// landmark), a track round a pitch on its west, two courts on its east.
export function sportsLayout(g) {
  const track = { cx: 0, cz: g.z, L: 40, r: 16, lanes: 4, lane: 1.1 };
  const out = track.L / 2 + track.r + track.lanes * track.lane; // the track's outer edge from its middle, along x
  track.cx = g.x - g.w / 2 + 2 + out;
  const east = track.cx + out + 3;
  const courts = [0, 1].map((k) => ({ x: east + 7 + k * 15, z: g.z, w: 14, d: 26 }));
  return { track, pitch: { x: track.cx, z: track.cz, w: 36, d: 24 }, courts };
}

// ── the people's ways ──
// a closed way through `pts` ([[x, z]…]), walked at `v` m/s from `s0` metres along it (two
// points: there and back); its lengths worked out once
function loop(pts, v, s0 = 0) {
  const cum = [0];
  for (let k = 0; k < pts.length; k++) {
    const [ax, az] = pts[k];
    const [bx, bz] = pts[(k + 1) % pts.length];
    cum.push(cum[k] + Math.hypot(bx - ax, bz - az));
  }
  return { shape: 'loop', pts, cum, v, s0 };
}
const ring = (cx, cz, r, v, a0 = 0) => ({ shape: 'ring', cx, cz, r, v, a0 });
const still = (x, z, yaw, y = 0) => ({ shape: 'still', x, z, yaw, y });
// the stadium's loop (a running track's lane): two straights along x, a half circle at each end
function stadium(cx, cz, L, r, n = 10) {
  const pts = [];
  for (let k = 0; k <= n; k++) {
    const a = Math.PI / 2 - (Math.PI * k) / n;
    pts.push([cx + L / 2 + Math.cos(a) * r, cz + Math.sin(a) * r]);
  }
  for (let k = 0; k <= n; k++) {
    const a = -Math.PI / 2 - (Math.PI * k) / n;
    pts.push([cx - L / 2 + Math.cos(a) * r, cz + Math.sin(a) * r]);
  }
  return pts;
}

// Where someone is at time t (seconds): x, z, the way they face, how they move
// (0 still, 1 walking, 2 running), their pose ('stand', 'bench', 'ground') and size.
export function personAt(p, t) {
  const m = p.move;
  const out = { x: 0, z: 0, y: m.y ?? 0, yaw: 0, gait: p.gait ?? 0, pose: p.pose ?? 'stand', s: p.s ?? 1 };
  if (m.shape === 'still') {
    out.x = m.x;
    out.z = m.z;
    // (talkers turn a little to each other and back)
    out.yaw = m.yaw + (p.talk ? 0.22 * Math.sin(t * 0.6 + p.id) : 0);
  } else if (m.shape === 'ring') {
    const a = m.a0 + (m.v * t) / m.r;
    out.x = m.cx + Math.cos(a) * m.r;
    out.z = m.cz + Math.sin(a) * m.r;
    const k = Math.sign(m.v) || 1;
    out.yaw = Math.atan2(-Math.sin(a) * k, Math.cos(a) * k);
  } else {
    const L = m.cum[m.cum.length - 1];
    const u = (((m.s0 + m.v * t) % L) + L) % L;
    let k = 0;
    while (k < m.pts.length - 1 && m.cum[k + 1] <= u) k++;
    const [ax, az] = m.pts[k];
    const [bx, bz] = m.pts[(k + 1) % m.pts.length];
    const f = (u - m.cum[k]) / Math.max(1e-6, m.cum[k + 1] - m.cum[k]);
    out.x = ax + (bx - ax) * f;
    out.z = az + (bz - az) * f;
    out.yaw = Math.atan2(bx - ax, bz - az);
  }
  return out;
}

// ── the plan ──
export function planParks(world) {
  const tiles = new Map();
  const boxes = [];
  const people = [];
  const bundle = (x, z) => {
    const key = ptileOf(x, z);
    if (!tiles.has(key)) tiles.set(key, { trees: [], bushes: [], flowers: [], grass: [], rocks: [], streets: [], benches: [], lamps: [], fountains: [], ponds: [], bandstands: [], stalls: [], play: [], surfaces: [], beds: [], blankets: [], pavings: [], flags: [], goals: [], hoops: [], paths: [], sculptures: [], people: [] });
    return tiles.get(key);
  };
  const put = (list, item) => bundle(item.x, item.z)[list].push(item);
  // someone, kept in the tile of where their way is (its middle, or where they stand)
  const person = (move, opts = {}) => {
    const p = { id: people.length, move, gait: 0, pose: 'stand', s: 1, look: (people.length * 7919) % 997, ...opts };
    people.push(p);
    const at = move.shape === 'still' ? [move.x, move.z] : move.shape === 'ring' ? [move.cx, move.cz] : move.pts.reduce((a, q) => [a[0] + q[0] / move.pts.length, a[1] + q[1] / move.pts.length], [0, 0]);
    bundle(at[0], at[1]).people.push(p);
    return p;
  };
  // a bench, someone on it most of the time (facing the way the bench does)
  const bench = (x, z, yaw, R, sat = 0.55) => {
    put('benches', { x, z, yaw });
    if (R() < sat) person(still(x + Math.sin(yaw) * 0.15 + Math.cos(yaw) * (R() - 0.5) * 0.9, z + Math.cos(yaw) * 0.15 - Math.sin(yaw) * (R() - 0.5) * 0.9, yaw), { pose: 'bench' });
  };
  const fountain = (x, z, r, tall) => {
    put('fountains', { x, z, r, tall });
    boxes.push({ x0: x - r, x1: x + r, z0: z - r, z1: z + r, y1: 0.7, park: 'fountain' });
    if (tall) boxes.push({ x0: x - 0.6, x1: x + 0.6, z0: z - 0.6, z1: z + 0.6, y1: 2.2, park: 'fountain' });
  };

  // the park blocks' own trees (./map.js's, type 3), by block, so the bushes keep off them
  const treesBy = new Map();
  const trees = [];
  for (const t of world.trees) {
    if (t[3] !== 3) continue;
    const key = `${Math.round(t[0] / GRID.cell)},${Math.round(t[1] / GRID.cell)}`;
    if (!treesBy.has(key)) treesBy.set(key, []);
    treesBy.get(key).push(t);
    const v = Math.floor(((t[0] * 13.1 + t[1] * 7.7) % 1000 + 1000) % 1000) % 5;
    const item = { x: t[0], z: t[1], yaw: (t[0] * 0.37 + t[1] * 0.11) % TAU, s: 0.62 + t[2] * 0.13, v, id: trees.length };
    trees.push(item);
    put('trees', item);
  }
  const clearOfTrees = (i, j, x, z, d) => !(treesBy.get(`${i},${j}`) ?? []).some((t) => Math.hypot(t[0] - x, t[1] - z) < d);

  for (const b of parkBlocks()) {
    const { i, j, cx, cz, role } = b;
    const R = rng(seedOf(i, j, 1));
    const at = (lx, lz) => [cx + lx, cz + lz];
    // round the ring of path: lamps on the diagonals, and benches between, facing in
    const ringThings = (n, sat = 0.55) => {
      if (role === 'market') return;
      for (let k = 0; k < 4; k++) {
        const a = Math.PI / 4 + (k * Math.PI) / 2;
        put('lamps', { x: cx + Math.cos(a) * (RING + 2), z: cz + Math.sin(a) * (RING + 2) });
      }
      for (let k = 0; k < n; k++) {
        const a = ((k + 0.5) / n) * TAU + (n % 8 === 4 ? Math.PI / 8 : 0);
        // (none where the cross of paths meets the ring, nor on a lamp)
        const off = Math.abs(Math.sin(2 * a));
        if (off < 0.35 || off > 0.97) continue;
        const r = RING + 2.2;
        const [x, z] = at(Math.cos(a) * r, Math.sin(a) * r);
        bench(x, z, facing(x, z, cx, cz), R, sat);
      }
    };
    // people walking the ring both ways, and some running it
    const ringPeople = (n, runners = 0) => {
      for (let k = 0; k < n; k++) person(ring(cx, cz, RING + (R() - 0.5) * 1.6, (R() < 0.5 ? -1 : 1) * (1.1 + R() * 0.5), R() * TAU), { gait: 1 });
      for (let k = 0; k < runners; k++) person(ring(cx, cz, RING + (R() - 0.5) * 1.2, (R() < 0.5 ? -1 : 1) * (2.8 + R() * 0.8), R() * TAU), { gait: 2 });
    };
    // the kit's bushes in the block's edge band, off its trees and paths
    const bushes = (n) => {
      for (let k = 0; k < n * 3 && n > 0; k++) {
        const a = R() * TAU;
        const r = RING + RING_W + 1.2 + R() * 5.5;
        const [lx, lz] = [Math.cos(a) * r, Math.sin(a) * r];
        if (Math.abs(lx) > LOT - 2 || Math.abs(lz) > LOT - 2 || !offCross(lx, lz, 1.2)) continue;
        const [x, z] = at(lx, lz);
        if (!clearOfTrees(i, j, x, z, 3)) continue;
        put('bushes', { x, z, yaw: R() * TAU, s: 0.8 + R() * 0.5, v: R() < 0.7 ? 0 : 1 });
        n--;
      }
    };
    if (role === 'market') {
      put('pavings', { x: cx, z: cz, w: LOT * 2 - 1, d: LOT * 2 - 1, tex: 'setts' });
      // the stalls round a square, facing in, its corners the ways in
      let c = 0;
      for (const [ux, uz] of [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
      ])
        for (let k = -3; k <= 3; k++) {
          const s = k * 4.4;
          const [lx, lz] = [ux * 21 + uz * s, uz * 21 - ux * s];
          const [x, z] = at(lx, lz);
          const yaw = facing(x, z, cx, cz);
          put('stalls', { x, z, yaw, c: c++ % 6, goods: Math.floor(R() * 4) });
          boxes.push({ x0: x - (uz ? 1.7 : 0.8), x1: x + (uz ? 1.7 : 0.8), z0: z - (uz ? 0.8 : 1.7), z1: z + (uz ? 0.8 : 1.7), y1: 2.6, park: 'stall' });
          // the stallholder behind the counter, and now and then someone buying
          person(still(x - Math.sin(yaw) * 1.3, z - Math.cos(yaw) * 1.3, yaw), { talk: true });
          if (R() < 0.6) person(still(x + Math.sin(yaw) * (1.6 + R() * 0.6), z + Math.cos(yaw) * (1.6 + R() * 0.6), yaw + Math.PI), { talk: true });
        }
      fountain(cx, cz, 2.2, false);
      for (let k = 0; k < 4; k++) {
        const a = Math.PI / 4 + (k * Math.PI) / 2;
        const [x, z] = at(Math.cos(a) * 7.5, Math.sin(a) * 7.5);
        bench(x, z, facing(x, z, cx, cz) + Math.PI, R, 0.8);
        put('lamps', { x: cx + Math.sign(Math.cos(a)) * 26.5, z: cz + Math.sign(Math.sin(a)) * 26.5 });
      }
      for (let k = 0; k < 10; k++) person(ring(cx, cz, 11 + R() * 6, (k % 2 ? -1 : 1) * (0.9 + R() * 0.4), R() * TAU), { gait: 1 });
      continue;
    }
    if (role === 'pond') {
      put('ponds', { x: cx, z: cz, r: 13.5 });
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * TAU + 0.26;
        const [lx, lz] = [Math.cos(a) * 13.9, Math.sin(a) * 13.9];
        if (offCross(lx, lz, 1)) put('grass', { x: cx + lx, z: cz + lz, yaw: a, s: 1 + R() * 0.4, v: 0 });
      }
      // the kit's stones round the water's edge, the ways down to it left open
      for (let k = 0; k < 18; k++) {
        const a = (k / 18) * TAU + 0.09;
        const [lx, lz] = [Math.cos(a) * 14, Math.sin(a) * 14];
        if (offCross(lx, lz, 1.4)) put('rocks', { x: cx + lx, z: cz + lz, yaw: R() * TAU, s: 0.3 + R() * 0.16, v: k % 3 });
      }
      for (let k = 0; k < 4; k++) person(ring(cx, cz, 5 + R() * 6, (R() < 0.5 ? -1 : 1) * (0.25 + R() * 0.2), R() * TAU), { duck: true });
      ringThings(8, 0.7);
      ringPeople(5, 1);
      bushes(6);
      continue;
    }
    if (role === 'bandstand') {
      put('bandstands', { x: cx, z: cz });
      boxes.push({ x0: cx - 4.4, x1: cx + 4.4, z0: cz - 4.4, z1: cz + 4.4, y1: 7, park: 'bandstand' });
      // the band, facing south, and their audience on the grass before them
      for (let k = 0; k < 4; k++) person(still(cx - 2.4 + k * 1.6, cz + (k % 2) * 0.8 - 0.6, 0, 1.1), { talk: true });
      for (let k = 0, n = 0; k < 40 && n < 14; k++) {
        const a = Math.PI / 2 + (R() - 0.5) * 1.9;
        const r = 7 + R() * 6.5;
        const [lx, lz] = [Math.cos(a) * r, Math.sin(a) * r];
        if (!offCross(lx, lz, 0.4)) continue;
        const [x, z] = at(lx, lz);
        person(still(x, z, facing(x, z, cx, cz)), { pose: R() < 0.7 ? 'ground' : 'stand' });
        n++;
      }
      ringThings(8, 0.5);
      ringPeople(4);
      bushes(5);
      continue;
    }
    if (role === 'square' || role === 'garden') {
      if (role === 'square') {
        put('pavings', { x: cx, z: cz, r: RING - 1.7, tex: 'setts' });
        fountain(cx, cz, 2.6, true);
        for (let k = 0; k < 3; k++) {
          const a = R() * TAU;
          // (on the basin's rim, facing out)
          person(still(cx + Math.cos(a) * 2.9, cz + Math.sin(a) * 2.9, Math.atan2(Math.cos(a), Math.sin(a)), 0.1), { pose: 'bench' });
        }
        for (let k = 0; k < 4; k++) {
          const a = Math.PI / 4 + (k * Math.PI) / 2;
          const [x, z] = at(Math.cos(a) * 10, Math.sin(a) * 10);
          bench(x, z, facing(x, z, cx, cz), R, 0.7);
          put('flowers', { x: cx + Math.cos(a + 0.4) * 13.5, z: cz + Math.sin(a + 0.4) * 13.5, yaw: a, s: 1, v: k % 3 });
          put('flowers', { x: cx + Math.cos(a - 0.4) * 13.5, z: cz + Math.sin(a - 0.4) * 13.5, yaw: -a, s: 1, v: (k + 1) % 3 });
        }
        for (let k = 0; k < 6; k++) person(ring(cx, cz, 6 + R() * 7, (k % 2 ? -1 : 1) * (0.9 + R() * 0.4), R() * TAU), { gait: 1 });
      } else {
        // four beds of flowers between the paths, and something to look at where they meet
        put('sculptures', { x: cx, z: cz, yaw: R() * TAU });
        for (const [sx, sz] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ]) {
          const [x, z] = at(sx * 8.2, sz * 8.2);
          put('beds', { x, z, w: 5.4, d: 5.4 });
          // (a bed of one kind, nine clumps)
          const v = Math.floor(R() * 3);
          for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) put('flowers', { x: x + ox * 1.6, z: z + oz * 1.6, yaw: R() * TAU, s: 0.9 + R() * 0.3, v });
        }
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 2 + Math.PI / 4;
          const [x, z] = at(Math.cos(a) * 13, Math.sin(a) * 13);
          bench(x, z, facing(x, z, cx, cz), R, 0.6);
        }
        bushes(10);
        for (let k = 0; k < 3; k++) person(ring(cx, cz, 4.2 + R() * 0.6, (k % 2 ? -1 : 1) * 0.9, R() * TAU), { gait: 1 });
      }
      ringThings(4);
      ringPeople(3, 1);
      continue;
    }
    if (role === 'playground') {
      const kinds = ['swings', 'slide', 'frame', 'seesaw'];
      const turn = Math.floor(R() * 4);
      let q = 0;
      for (const [sx, sz] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        const [x, z] = at(sx * 8.6, sz * 8.6);
        const kind = kinds[(q++ + turn) % 4];
        put('surfaces', { x, z, r: 4.6, c: kind === 'swings' || kind === 'seesaw' ? 0 : 1 });
        put('play', { x, z, yaw: facing(x, z, cx, cz), kind });
        // children round it, running, and one on it now and then
        for (let k = 0; k < 2 + Math.floor(R() * 2); k++) person(ring(x, z, 2.2 + R() * 1.6, (R() < 0.5 ? -1 : 1) * (1.6 + R()), R() * TAU), { gait: 2, s: 0.62 });
      }
      ringThings(8, 0.75);
      ringPeople(3);
      bushes(6);
      continue;
    }
    // a lawn or a grove: people on the grass (blankets on a lawn), the bushes thicker in a grove
    const blankets = role === 'lawn' ? 3 : 1;
    for (let k = 0, n = 0; k < 20 && n < blankets; k++) {
      const a = R() * TAU;
      const r = 5 + R() * 8;
      const [lx, lz] = [Math.cos(a) * r, Math.sin(a) * r];
      if (!offCross(lx, lz, 1.8)) continue;
      const [x, z] = at(lx, lz);
      if (!clearOfTrees(i, j, x, z, 2.6)) continue;
      const yaw = R() * TAU;
      put('blankets', { x, z, yaw, c: Math.floor(R() * 5) });
      person(still(x + Math.sin(yaw) * 0.5, z + Math.cos(yaw) * 0.5, yaw + Math.PI), { pose: 'ground', talk: true });
      person(still(x - Math.sin(yaw) * 0.5, z - Math.cos(yaw) * 0.5, yaw), { pose: 'ground', talk: true });
      n++;
    }
    if (role === 'lawn') {
      // two throwing a ball across the lawn
      const a = R() * TAU;
      const [x0, z0] = at(Math.cos(a) * 6, Math.sin(a) * 6);
      const [x1, z1] = at(-Math.cos(a) * 6, -Math.sin(a) * 6);
      if (offCross(x0 - cx, z0 - cz, 0) && offCross(x1 - cx, z1 - cz, 0)) {
        person(still(x0, z0, facing(x0, z0, x1, z1)), { talk: true });
        person(still(x1, z1, facing(x1, z1, x0, z0)), { talk: true });
      }
    }
    ringThings(role === 'grove' ? 4 : 8);
    ringPeople(role === 'grove' ? 2 : 4, 1);
    bushes(role === 'grove' ? 12 : 4);
    // a grove's boulders among its trees
    for (let k = 0, n = role === 'grove' ? 4 : 0; k < 12 && n > 0; k++) {
      const a = R() * TAU;
      const r = RING + RING_W + 1.5 + R() * 5;
      const [lx, lz] = [Math.cos(a) * r, Math.sin(a) * r];
      const [x, z] = at(lx, lz);
      if (Math.abs(lx) > LOT - 2.5 || Math.abs(lz) > LOT - 2.5 || !offCross(lx, lz, 1.5) || !clearOfTrees(i, j, x, z, 3)) continue;
      put('rocks', { x, z, yaw: R() * TAU, s: 0.4 + R() * 0.3, v: Math.floor(R() * 3) });
      n--;
    }
  }

  // ── the Guardians' plaza: fountains either side of the ways north and south, flags either
  // side of the ways east and west, the paving's inlay, people gathered (none in the four ways
  // in, |x| or |z| < 6.5 at its edge, none on the spot before the hall a mission uses) ──
  put('pavings', { x: 0, z: 0, w: LOT * 2 - 1, d: LOT * 2 - 1, tex: 'plaza' });
  for (const sz of [-1, 1])
    for (const sx of [-1, 1]) {
      const [x, z] = [sx * 12, sz * 23];
      fountain(x, z, 3, true);
      for (let k = 0; k < 3; k++) {
        const a = sx * (0.4 + k * 0.9) + (sz < 0 ? Math.PI : 0);
        person(still(x + Math.cos(a) * 3.1, z + Math.sin(a) * 3.1, Math.atan2(Math.cos(a), Math.sin(a)), 0.1), { pose: 'bench' });
      }
      for (const fz of [10, 16]) put('flags', { x: sx * 23, z: sz * fz, yaw: sx > 0 ? Math.PI / 2 : -Math.PI / 2, c: (sx + 1 + (sz + 1) / 2 + fz) % 4 });
      // a knot of people talking in each corner
      const [gx, gz] = [sx * 22.3, sz * 21];
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * TAU + sx;
        const [x, z] = [gx + Math.cos(a) * 1.1, gz + Math.sin(a) * 1.1];
        person(still(x, z, facing(x, z, gx, gz)), { talk: true });
      }
    }
  // people coming and going round the hall, and in and out of its doors by the south and north ways
  for (let k = 0; k < 6; k++) {
    const h = 18.8;
    person(loop([[-h, -h], [h, -h], [h, h], [-h, h]], (k % 2 ? 1 : -1) * 1.3, k * 25), { gait: 1 });
  }
  for (const sz of [-1, 1]) for (const sx of [-1.6, 1.6]) person(loop([[sx, sz * 28.4], [sx, sz * 18.8]], 1.2, Math.abs(sx * 5) + sz * 3), { gait: 1 });

  // ── the sports ground ──
  const ground = world.landmarks.find((l) => l.id === 'sports');
  if (ground) {
    const S = sportsLayout(ground);
    put('pavings', { x: ground.x, z: ground.z, w: ground.w, d: ground.d, tex: 'sports' });
    for (const sx of [-1, 1]) put('goals', { x: S.pitch.x + sx * (S.pitch.w / 2), z: S.pitch.z, yaw: sx > 0 ? -Math.PI / 2 : Math.PI / 2 });
    for (const c of S.courts) for (const sz of [-1, 1]) put('hoops', { x: c.x, z: c.z + sz * (c.d / 2 - 1.2), yaw: sz > 0 ? Math.PI : 0 });
    const R = rng(seedOf(6, -4, 2));
    const T = S.track;
    for (let k = 0; k < 7; k++) {
      const r = T.r + T.lane * (0.5 + Math.floor(R() * T.lanes));
      const way = loop(stadium(T.cx, T.cz, T.L, r), 3 + R() * 1.6, R() * 200);
      person(way, { gait: 2 });
    }
    // a game on the pitch, and on each court
    for (let k = 0; k < 10; k++) person(ring(S.pitch.x + (R() - 0.5) * 24, S.pitch.z + (R() - 0.5) * 10, 2 + R() * 4, (R() < 0.5 ? -1 : 1) * (2 + R() * 1.5), R() * TAU), { gait: 2 });
    for (const c of S.courts) for (let k = 0; k < 4; k++) person(ring(c.x + (R() - 0.5) * 5, c.z + (R() - 0.5) * 12, 1.5 + R() * 2, (R() < 0.5 ? -1 : 1) * (1.8 + R()), R() * TAU), { gait: 2 });
  }

  // ── the green belt: its path down the middle, meadows of grass and flowers between the woods,
  // benches by the path, people walking and running it ──
  {
    const R = rng(seedOf(-21, 0, 3));
    const z0 = CITY.z0 + 10;
    const z1 = CITY.z1 - 10;
    for (let z = z0; z < z1; z += 12) {
      const za = z;
      const zb = Math.min(z1, z + 12);
      put('paths', { x: beltPath(za), z: za, x1: beltPath(zb), z1: zb, w: 2.2 });
    }
    for (let z = z0; z < z1; z += 9) {
      if (!beltMeadow(z)) continue;
      for (let k = 0; k < 4; k++) {
        const x = BELT.x0 + 3 + R() * (BELT.x1 - BELT.x0 - 6);
        const zz = z + R() * 9;
        if (!beltClear(x, zz, 0.8)) continue;
        put(R() < 0.55 ? 'grass' : 'flowers', { x, z: zz, yaw: R() * TAU, s: 0.8 + R() * 0.5, v: Math.floor(R() * 3) });
      }
    }
    // undergrowth in the woods, either side of the path
    for (let z = z0; z < z1; z += 7) {
      if (beltMeadow(z)) continue;
      const x = beltPath(z) + (R() < 0.5 ? -1 : 1) * (4 + R() * 9);
      if (beltClear(x, z, 1)) put('bushes', { x, z: z + R() * 5, yaw: R() * TAU, s: 0.8 + R() * 0.5, v: R() < 0.6 ? 0 : 1 });
      // (and now and then a boulder by the path)
      if (R() < 0.15) {
        const bx = beltPath(z) + 4 + R() * 6;
        if (beltClear(bx, z, 1.5)) put('rocks', { x: bx, z, yaw: R() * TAU, s: 0.4 + R() * 0.35, v: Math.floor(R() * 3) });
      }
    }
    for (let z = z0 + 60; z < z1; z += 150) {
      const x = beltPath(z) + 2.9;
      bench(x, z, -Math.PI / 2, R, 0.4);
    }
    for (let z = z0 + 40; z < z1 - 120; z += 110) {
      const pts = [];
      for (let k = 0; k <= 10; k++) pts.push([beltPath(z + k * 12) + (R() - 0.5) * 0.6, z + k * 12]);
      const run = R() < 0.35;
      person(loop(pts.concat(pts.slice(1, -1).reverse()), run ? 3 : 1.2, R() * 100), { gait: run ? 2 : 1 });
    }
  }
  // ── the street trees along the pavements: ./streetPlan.js says where, the kit draws them as it does the parks' ──
  for (let i = Math.floor(CITY.x0 / TILE) - 1; i <= Math.floor(CITY.x1 / TILE); i++)
    for (let j = Math.floor(CITY.z0 / TILE) - 1; j <= Math.floor(CITY.z1 / TILE); j++)
      for (const t of furnitureIn(world, `${i},${j}`).trees) put('streets', { x: t.x, z: t.z, yaw: (t.x * 0.53 + t.z * 0.29) % TAU, s: t.s * 0.45, v: Math.floor(((t.x * 3.1 + t.z * 1.7) % 7 + 7) % 7) % 2 });
  return { tiles, boxes, people, trees };
}

// whether a point is clear of the plaza's four ways in (|x| or |z| < 6.5 near its edge,
// the axes from each gap in the bollards in to the hall)
export const inPlazaWay = (x, z) => Math.abs(x) <= LOT && Math.abs(z) <= LOT && ((Math.abs(x) < 6.5 && Math.abs(z) > 17) || (Math.abs(z) < 6.5 && Math.abs(x) > 17));
