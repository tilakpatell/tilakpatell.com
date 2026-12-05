// The small things of a sector: a 20 x 20 x 20 lattice of cells, each with at
// most one rock, ice, derelict or rogue, so space is populated in every
// direction. The cell's slot and a 32-bit hash of the sector seed fix what
// sits in it, so any one cell can be rebuilt alone, in any order, and give
// what the whole list gives. Pure (no three.js), so it runs in Node.
//
// THING_BASE (wonder ids from here up are lattice slots), THING_CELLS, THING_JITTER, THING_NEAR, THING_CLEAR
// THING_KINDS: the table of kinds, { kind, weight, size: [least, most], look: { color, lit }, place?(site, ctx) }
//   (place may return a new [x, y, z] in absolute space or null to drop the site; it runs before the clearance checks)
// Whole-sector lists { list, base, max, make(ctx, made) → [{ kind, at, size, ... }] } live in
//   extras/index.js (SECTOR_EXTRAS), lane 4a's; this file imports none of them. `made` is the
//   lists made before it, { [list]: rows }, ids already on their rows. A list is low (3 ≤ base,
//   base + max ≤ THING_BASE) or high (base ≥ EXTRA_HIGH, a multiple of 10,000, max ≤ 9,999).
// thingsOf(ctx, extras = [], kinds = THING_KINDS, { lattice = true } = {}) → { things: ThingSet, extras: { [list]: Row[] } }
//   ctx is { sx, sy, sz, origin, seed, systems, outs, wonders? } (wonders: the legacy ones; absent means none),
//   and for the lists also { universe, beacons, stations, d, core, gargantuan, arrivals, keeps, clearings }
//   (keeps: a gargantuan's solid parts, [{ at, r }], and clearings: spheres kept clear, [{ at, r }] (the arrival's
//   sight in the shared core), which the lattice keeps off as it does outs, but where ctx.latticeKeeps, [{ at, r }],
//   says what it keeps off instead: the shared core's, main's, keeps off neither). lattice: false leaves the lattice empty.
//   A ctx is treated as immutable: the per-ctx cache snapshots its systems and wonders.
//   A wonder's size is its radius (tables.js WONDERS says so; universe/nebula/ draws a nebula as a cloud of
//   about that size and the others as a ball of size * 0.15 to 0.5, so the table radius is the safe reach).
//   Every wonder but a nebula (a soft cloud a rock can sit in) keeps lattice things its size plus the thing's away.
//   ThingSet is { count, slot: Uint16Array, kind: Uint8Array (index into kinds), at: Float32Array (xyz from the origin), size: Float32Array }
// thingInCell(ctx, slot, kinds = THING_KINDS) → { kind (index), at (from the origin), size } | null
//   (cells run in slot order ix + 20 * (iy + 20 * iz), centre = origin - 57000 + 6000 * (ix, iy, iz))
// thingSeed(sectorSeed, n) → bigint
// thingRow(sector, i) → { id, n, kind (name), at (absolute), size, seed, name }
//   (sector carries { sx, sy, sz, origin, seed, things })
// An extras row's make() output must be plain data (numbers, strings, arrays, plain objects), because
// sectors cross to a worker. Lists must not overlap each other's [base, base + max).
// EXTRA_HIGH: where the high lists start (w20000)

import { SECTOR, spaceId } from '../../../lib/space/address.js';
import { KINDS } from './catalogue';
import { clearOfKeepOuts } from './keepOuts';
import { nameOf } from './names';
import { hash64, rngOf } from './seed';
import { systemClaim } from './systems';

export const THING_BASE = 64;
export const THING_CELLS = 20;
export const THING_JITTER = 0.8;
export const THING_NEAR = 8;
// How many of its sizes a lattice thing keeps off a hand-made place's keep-out: one more than
// the near layer's mesh hand-over (scene/nearThings.js's MESH_NEAR, 30), so a camera anywhere
// inside a keep-out (every baseline pose is) never has a lattice thing built near it, and the
// hand-made core keeps its draw calls whatever the lattice's kinds and sizes are.
export const THING_CLEAR = 31;

// (lane 2's four first, in their order; the four after them are lane 4a's: an
// outpost, a beacon, a relay and a monolith, every one solid at its size and
// staying put. Each look is the catalogue's.)
const kindRow = (kind, weight, size) => ({ kind, weight, size, look: { color: KINDS[kind].color, lit: KINDS[kind].lit } });
export const THING_KINDS = [
  kindRow('rock', 6, [20, 120]),
  kindRow('ice', 2, [15, 90]),
  kindRow('derelict', 1, [30, 140]),
  kindRow('rogue', 0.4, [100, 260]),
  kindRow('outpost', 0.35, [40, 160]),
  kindRow('beacon', 0.5, [12, 30]),
  kindRow('relay', 0.5, [12, 45]),
  kindRow('monolith', 0.25, [15, 60]),
];

export const EXTRA_HIGH = 20000;

const CELL = SECTOR / THING_CELLS;
const HALF = CELL / 2;
const SLOTS = THING_CELLS ** 3;
const SKIN = SECTOR / 2 + CELL; // systems further out than this can't touch a thing
const BUCKET = 12000;

export const thingSeed = (sectorSeed, n) => hash64(sectorSeed, 'thing', n);

// A murmur3-style finaliser over four words; no BigInt, so 8,000 cells stay cheap.
function mix(a, b, c, d) {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ b;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) ^ c;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) ^ d;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
const unit = (a, b, c, d) => mix(a, b, c, d) / 4294967296;

const key = (bx, by, bz) => (bx + 1000) * 4000000 + (by + 1000) * 2000 + (bz + 1000);

// Per ctx and kinds, the parts worth doing once: the seed halves, the total
// weight and a coarse bucket grid of the systems. A pure cache, so the order
// of asking changes nothing.
const prepared = new WeakMap();
function prepare(ctx, kinds) {
  let byKinds = prepared.get(ctx);
  if (!byKinds) prepared.set(ctx, (byKinds = new Map()));
  let p = byKinds.get(kinds);
  if (p) return p;
  const seed = BigInt(ctx.seed);
  const maxSize = Math.max(...kinds.map((k) => k.size[1]));
  const grid = new Map();
  const [ox, oy, oz] = ctx.origin;
  for (const s of ctx.systems) {
    const reach = (s.claim ?? systemClaim(s)) + maxSize;
    const e = [s.at[0] - ox, s.at[1] - oy, s.at[2] - oz];
    if (e.some((v) => Math.abs(v) - reach > SKIN)) continue;
    const lo = e.map((v) => Math.floor((v - reach) / BUCKET));
    const hi = e.map((v) => Math.floor((v + reach) / BUCKET));
    const row = { at: s.at, reach: reach - maxSize };
    for (let x = lo[0]; x <= hi[0]; x++)
      for (let y = lo[1]; y <= hi[1]; y++)
        for (let z = lo[2]; z <= hi[2]; z++) {
          const k = key(x, y, z);
          const list = grid.get(k);
          if (list) list.push(row);
          else grid.set(k, [row]);
        }
  }
  const wonders = (ctx.wonders ?? [])
    .filter((w) => w.kind !== 'nebula')
    .map((w) => ({ at: w.at, r: w.size }));
  p = {
    outs: ctx.outs ?? [],
    keeps: ctx.latticeKeeps ?? [...(ctx.keeps ?? []), ...(ctx.clearings ?? [])], // (a gargantuan's solid parts, and the clearings; or the ctx's own for the lattice)
    wonders,
    h0: Number(seed & 0xffffffffn) | 0,
    h1: Number((seed >> 32n) & 0xffffffffn) | 0,
    total: kinds.reduce((t, k) => t + k.weight, 0),
    grid,
  };
  byKinds.set(kinds, p);
  return p;
}

function cell(ctx, p, kinds, slot) {
  const { h0, h1 } = p;
  let r = unit(h0, h1, slot, 1) * p.total;
  let ki = kinds.length - 1;
  for (let i = 0; i < kinds.length; i++) {
    if ((r -= kinds[i].weight) <= 0) {
      ki = i;
      break;
    }
  }
  const [least, most] = kinds[ki].size;
  const size = least + unit(h0, h1, slot, 2) * (most - least);
  const ix = slot % THING_CELLS;
  const iy = Math.floor(slot / THING_CELLS) % THING_CELLS;
  const iz = Math.floor(slot / (THING_CELLS * THING_CELLS));
  const jit = THING_JITTER * HALF;
  const rel = [ix, iy, iz].map(
    (c, a) => -SECTOR / 2 + HALF + CELL * c + (unit(h0, h1, slot, 3 + a) * 2 - 1) * jit,
  );
  let at = [ctx.origin[0] + rel[0], ctx.origin[1] + rel[1], ctx.origin[2] + rel[2]];
  const place = kinds[ki].place;
  if (place) {
    at = place({ slot, kind: kinds[ki].kind, at, size }, ctx);
    if (!at) return null;
  }
  if (!clearOfKeepOuts(at, THING_CLEAR * size, p.outs)) return null;
  if (p.keeps.length && !clearOfKeepOuts(at, (THING_NEAR + 1) * size, p.keeps)) return null;
  const near = p.grid.get(
    key(
      Math.floor((at[0] - ctx.origin[0]) / BUCKET),
      Math.floor((at[1] - ctx.origin[1]) / BUCKET),
      Math.floor((at[2] - ctx.origin[2]) / BUCKET),
    ),
  );
  if (near) {
    for (const s of near) {
      const dx = at[0] - s.at[0];
      const dy = at[1] - s.at[1];
      const dz = at[2] - s.at[2];
      const min = (s.claim ?? s.reach) + size;
      if (dx * dx + dy * dy + dz * dz < min * min) return null;
    }
  }
  for (const w of p.wonders) {
    const dx = at[0] - w.at[0];
    const dy = at[1] - w.at[1];
    const dz = at[2] - w.at[2];
    const min = w.r + size;
    if (dx * dx + dy * dy + dz * dz < min * min) return null;
  }
  return {
    kind: ki,
    at: [at[0] - ctx.origin[0], at[1] - ctx.origin[1], at[2] - ctx.origin[2]],
    size,
  };
}

export function thingInCell(ctx, slot, kinds = THING_KINDS) {
  return cell(ctx, prepare(ctx, kinds), kinds, slot);
}

const EMPTY = { count: 0, slot: new Uint16Array(0), kind: new Uint8Array(0), at: new Float32Array(0), size: new Float32Array(0) };

function checkList(e, ranges) {
  const low = e.base >= 3 && e.base + e.max <= THING_BASE;
  const high = e.base >= EXTRA_HIGH && e.base % 10000 === 0 && e.max <= 9999;
  if (e.base < 3) throw new Error(`extra ${e.list} starts inside the middle layer's wonder ids`);
  if (!low && e.base < THING_BASE) throw new Error(`extra ${e.list} reaches into the lattice's ids`);
  if (!low && !high) throw new Error(`extra ${e.list} is neither a low list nor a high one`);
  for (const [list, lo, hi] of ranges)
    if (e.base < hi && lo < e.base + e.max) throw new Error(`extras ${list} and ${e.list} share ids`);
  ranges.push([e.list, e.base, e.base + e.max]);
}

export function thingsOf(ctx, extras = [], kinds = THING_KINDS, { lattice = true } = {}) {
  let things = EMPTY;
  if (lattice) {
    const p = prepare(ctx, kinds);
    const slot = new Uint16Array(SLOTS);
    const kind = new Uint8Array(SLOTS);
    const at = new Float32Array(SLOTS * 3);
    const size = new Float32Array(SLOTS);
    let count = 0;
    for (let s = 0; s < SLOTS; s++) {
      const t = cell(ctx, p, kinds, s);
      if (!t) continue;
      slot[count] = s;
      kind[count] = t.kind;
      at.set(t.at, count * 3);
      size[count] = t.size;
      count++;
    }
    things = {
      count,
      slot: slot.slice(0, count),
      kind: kind.slice(0, count),
      at: at.slice(0, count * 3),
      size: size.slice(0, count),
    };
  }
  const lists = {};
  const ranges = [];
  for (const e of extras) checkList(e, ranges);
  // (the id's sector part made once: spaceId for every row of some 270 cost more than the copy)
  const w0 = spaceId([ctx.sx, ctx.sy, ctx.sz], { wonder: 0 });
  const prefix = w0.slice(0, -1);
  for (const e of extras) {
    lists[e.list] = e
      .make(ctx, lists)
      .slice(0, e.max)
      .map((row, k) => ({ ...row, id: prefix + (e.base + k) }));
  }
  return { things, extras: lists };
}

export function thingRow(sector, i) {
  const t = sector.things;
  const n = THING_BASE + t.slot[i];
  const seed = thingSeed(sector.seed, n);
  const name = nameOf(rngOf(seed), 'core');
  return {
    id: spaceId([sector.sx, sector.sy, sector.sz], { wonder: n }),
    n,
    kind: THING_KINDS[t.kind[i]].kind,
    at: [
      sector.origin[0] + t.at[i * 3],
      sector.origin[1] + t.at[i * 3 + 1],
      sector.origin[2] + t.at[i * 3 + 2],
    ],
    size: t.size[i],
    seed,
    name: name[0].toUpperCase() + name.slice(1),
  };
}
