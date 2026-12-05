// What makes the city's streets lived in, as plain data from ./map.js's
// world (./streetLifeKit.js draws it): the cars parked at the kerbs, the
// pavements' own things (benches, bins, hydrants, post boxes, newspaper
// boxes, bus shelters) and the ground floors of the buildings that face a
// street (a shop's window, its awning and its sign, a café's tables on the
// forecourt). Pure, from the map alone and a tile at a time, as
// ./streetPlan.js's furniture is, so a test holds the parked cars out of
// the moving lanes (./traffic.js's LANE), everything off the crossings and
// out of every box, and each shop on a wall of its own building.
//
//   lifeIn(world, key) → { parked, benches, bins, hydrants, posts, papers, shelters, shops, cafes }
//     parked   [{ x, z, yaw, kind, tone }]   kind as ./life.js's cars (0 saloon, 1 SUV, 2 cab, 3 van)
//     benches … shelters [{ x, z, yaw, tone }]   yaw: its front toward the street
//     shops    [{ x, z, yaw, w, tone, sign, id }]   the middle of its window on the wall, facing out; `id` its building
//     cafes    [{ x, z, yaw, tone, id }]   a table under an umbrella
//
// A street is 20 m between the lots: the road to 7 m either side of its
// centre line, the pavement from there to 10 (./ground.js paints it so).

import { GRID, LOT, blockKind } from './map';
import { TILE, isTenement, tileOf } from './streetPlan';

const HALF = GRID.cell / 2;
export const PARK = 5.95; // a parked car's middle off the centre line: clear of the moving lane (to 4.5), inside the kerb (7)
const SLOT = 6.4; // a parking place, along the kerb
const CORNER = 22; // no parking nearer a crossing's centre than this (the turn, the zebra, the stop line)
const CLEAR = 15; // and nothing on a pavement nearer it than this
const KERB = 7.55; // the kerb's edge of the pavement: hydrants, bins
const BACK = 9.45; // its back edge, by the lots: benches, boxes, shelters
const SHELTER = 8; // nothing parks this near a bus shelter's middle (the bus's place)
const BAY = 8.5; // a shop's width along its wall, about
const DOWNTOWN = { x: 60, z: -80 };

const boundsOf = (key) => {
  const [i, j] = key.split(',').map(Number);
  return { x0: i * TILE, x1: (i + 1) * TILE, z0: j * TILE, z1: (j + 1) * TILE };
};
const inside = (t, x, z) => x >= t.x0 && x < t.x1 && z >= t.z0 && z < t.z1;
// a number from a place, 0 to 1, the same every time
const hash = (a, b, c = 0) => {
  let h = Math.imul(Math.round(a * 10) | 0, 374761393) + Math.imul(Math.round(b * 10) | 0, 668265263) + Math.imul(c | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const cellOf = (v) => Math.round(v / GRID.cell);
const coreAt = (x, z) => Math.exp(-((Math.hypot(x - DOWNTOWN.x, z - DOWNTOWN.z) / 720) ** 2));

// ── the kerbs and the pavements ──
// One side of one street between two crossings: `line` the street's centre,
// `s` the side (−1 west or north, +1 east or south), `lo` the crossing it
// starts at; `ns` a N–S street (its length along z).
function side(t, f, ns, line, s, lo) {
  const a = Math.round((line - HALF) / GRID.cell);
  const mid = lo + HALF;
  // the block this pavement is the front of
  const kind = ns ? blockKind(s < 0 ? a : a + 1, cellOf(mid)) : blockKind(cellOf(mid), s < 0 ? a : a + 1);
  if (!kind) return;
  const at = (across, along) => (ns ? [line + s * across, along] : [along, line + s * across]);
  // (toward the street from this pavement, as a yaw: a thing's own front is its +z)
  const facing = ns ? (s < 0 ? Math.PI / 2 : -Math.PI / 2) : s < 0 ? 0 : Math.PI;
  const core = coreAt(...at(0, mid));
  const seed = (n) => hash(line + s, lo, n + (ns ? 0 : 50));
  const put = (list, across, along, extra) => {
    if (along < lo + CLEAR || along > lo + GRID.cell - CLEAR) return; // (off the crossing at either end)
    const [x, z] = at(across, along);
    if (inside(t, x, z)) list.push({ x, z, yaw: facing, tone: hash(x, z, 9), ...extra });
  };

  // a bus shelter on about one side in five, toward downtown: where it stands nothing parks
  const stop = kind === 'built' && core > 0.12 && seed(1) < 0.22 ? lo + CLEAR + 9 + Math.floor(seed(2) * 3) * 12 : null;
  if (stop != null) put(f.shelters, BACK - 0.35, stop);

  // the kerb: a row of parking places, most of them taken downtown, fewer further out
  // (a car park's own side is left open: its way in), and here and there a van or a cab
  if (kind !== 'lot' && kind !== 'plaza') {
    const taken = 0.34 + core * 0.4;
    for (let k = lo + CORNER; k <= lo + GRID.cell - CORNER + 1e-6; k += SLOT) {
      if (stop != null && Math.abs(k - stop) < SHELTER) continue;
      const [x, z] = at(PARK, k);
      if (hash(x, z, 1) > taken) continue;
      const roll = hash(x, z, 2);
      const yaw = ns ? (s < 0 ? 0 : Math.PI) : s > 0 ? Math.PI / 2 : -Math.PI / 2; // (nose the way its lane runs: ./traffic.js's headingOf)
      // (a hair of slack in where and how straight each driver left it)
      const [px, pz] = at(PARK + (hash(x, z, 4) - 0.5) * 0.3, k + (hash(x, z, 5) - 0.5) * 0.7);
      if (inside(t, px, pz)) f.parked.push({ x: px, z: pz, yaw: yaw + (hash(x, z, 6) - 0.5) * 0.06, kind: roll < 0.5 ? 0 : roll < 0.8 ? 1 : roll < 0.9 ? 2 : 3, tone: hash(x, z, 3) });
    }
  }

  // the pavement: between the lamps (every 30 m) and the trees (half-way between them)
  for (let k = Math.ceil((lo + CLEAR) / 30) * 30; k < lo + GRID.cell - CLEAR; k += 30) {
    const [x, z] = at(KERB, k);
    const roll = hash(x, z, 20);
    if (hash(x, z, 21) < 0.55) put(f.bins, KERB + 0.15, k + 1.7);
    if (roll < 0.3) put(f.hydrants, KERB, k - 6);
    if (kind === 'park' || (kind === 'built' && hash(x, z, 22) < 0.3 + core * 0.3)) {
      if (stop == null || Math.abs(k + 7 - stop) > 5) put(f.benches, BACK, k + 7);
    }
    if (kind === 'built' && hash(x, z, 23) < 0.16) put(f.posts, BACK, k - 4);
    if (kind === 'built' && core > 0.2 && hash(x, z, 24) < 0.3) for (let n = 0; n < 1 + Math.floor(hash(x, z, 25) * 3); n++) put(f.papers, BACK + 0.05, k - 9 - n * 0.62, { tone: hash(x, z, 26 + n) });
  }
}

// ── the ground floors ──
// A wall of a building that faces a street across its pavement (within 5 m
// of its lot's edge): shops along it, each a window on the wall with an
// awning over it; a café's tables stand before some where the forecourt is
// deep enough. The outer city's brick tenements have the kit's own ground
// floors (./streetPlan.js), and a warehouse has none.
export function shopsOf(b) {
  const out = { shops: [], cafes: [] };
  if (isTenement(b) || b.h < 9 || (b.zone === 'outer' && b.h < 17 && b.w > 40)) return out;
  const cx = cellOf(b.x) * GRID.cell;
  const cz = cellOf(b.z) * GRID.cell;
  if (blockKind(cellOf(b.x), cellOf(b.z)) !== 'built') return out;
  // (how likely a bay is a shop: a glass tower's ground floor is mostly lobby)
  const p = b.kind === 'glass' ? 0.4 : 0.8;
  const walls = [
    { n: [0, 1], gap: cz + LOT - (b.z + b.d / 2), len: b.w, yaw: 0 }, // south
    { n: [0, -1], gap: b.z - b.d / 2 - (cz - LOT), len: b.w, yaw: Math.PI }, // north
    { n: [1, 0], gap: cx + LOT - (b.x + b.w / 2), len: b.d, yaw: Math.PI / 2 }, // east
    { n: [-1, 0], gap: b.x - b.w / 2 - (cx - LOT), len: b.d, yaw: -Math.PI / 2 }, // west
  ];
  walls.forEach((wall, wi) => {
    if (wall.gap > 5 || wall.gap < 0) return;
    const n = Math.floor((wall.len - 3) / BAY);
    if (n < 1) return;
    const bay = (wall.len - 3) / n;
    for (let k = 0; k < n; k++) {
      const roll = hash(b.x + wi, b.z + k, 40);
      if (roll > p) continue;
      const along = -wall.len / 2 + 1.5 + bay * (k + 0.5);
      // (the wall's own line, then along it)
      const x = b.x + wall.n[0] * (b.w / 2) + (wall.n[0] ? 0 : along);
      const z = b.z + wall.n[1] * (b.d / 2) + (wall.n[1] ? 0 : along);
      const tone = hash(b.x + wi, b.z + k, 41);
      out.shops.push({ x, z, yaw: wall.yaw, w: bay - 1.4, tone, sign: hash(b.x + wi, b.z + k, 42), id: b.id });
      if (wall.gap >= 2.8 && hash(b.x + wi, b.z + k, 43) < 0.3)
        for (const off of [-1.5, 1.5]) out.cafes.push({ x: x + wall.n[0] * 1.5 + (wall.n[0] ? 0 : off), z: z + wall.n[1] * 1.5 + (wall.n[1] ? 0 : off), yaw: wall.yaw, tone, id: b.id });
    }
  });
  return out;
}

// every building's shops, by the tile its middle is in (made once a world)
const shopTiles = new WeakMap();
function shopsIn(world, key) {
  if (!shopTiles.has(world)) {
    const tiles = new Map();
    for (const b of world.buildings) {
      const k = tileOf(b.x, b.z);
      if (!tiles.has(k)) tiles.set(k, { shops: [], cafes: [] });
      const s = shopsOf(b);
      tiles.get(k).shops.push(...s.shops);
      tiles.get(k).cafes.push(...s.cafes);
    }
    shopTiles.set(world, tiles);
  }
  return shopTiles.get(world).get(key) ?? { shops: [], cafes: [] };
}

export function lifeIn(world, key) {
  const t = boundsOf(key);
  const f = { parked: [], benches: [], bins: [], hydrants: [], posts: [], papers: [], shelters: [], ...shopsIn(world, key) };
  const reach = 10; // (a pavement's things are within this of their street's line)
  for (const ns of [true, false]) {
    const [a0, a1, b0, b1] = ns ? [t.x0, t.x1, t.z0, t.z1] : [t.z0, t.z1, t.x0, t.x1];
    for (let a = Math.floor((a0 - HALF - reach) / GRID.cell); a <= Math.ceil((a1 - HALF + reach) / GRID.cell); a++)
      for (let b = Math.floor((b0 - HALF) / GRID.cell) - 1; b <= Math.ceil((b1 - HALF) / GRID.cell); b++) for (const s of [-1, 1]) side(t, f, ns, a * GRID.cell + HALF, s, b * GRID.cell + HALF);
  }
  return f;
}
