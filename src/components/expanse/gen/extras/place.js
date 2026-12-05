// Room for a thing in a sector's lists: the clearances every list keeps, a
// dart thrown until one fits, and a name. Pure (no three.js).
//
// The keep-outs are every row of KEEP_OUTS, not the ctx's `outs`:
// keepOutsNear keeps only the keep-outs whose sphere touches the sector's
// cube, which for most of the core's neighbours is none, while a list's
// clearances run to 46,000 (a cloud's NEBULA_SHOW).
//
// NEBULA_SHOW: how far off a cloud is drawn (its renderer's reach), so a pocket or a remnant
//   keeps that much more clear of the hand-made places
// roomFor(at, { size, extent = 0, show = false, own = null }, ctx, placed) → boolean, clear of:
//   every keep-out by (THING_NEAR + 1) × size + extent (show: NEBULA_SHOW + size + extent);
//   every system but `own` by its reach + size + extent; every legacy wonder but a nebula by its
//   size + size; every beacon by 3,000; every row placed before it ([{ at, r }], r its size and
//   extent) by r + size + extent; and the gargantuans' solids (ctx.keeps, [{ at, r }]) and the
//   clearings (ctx.clearings, [{ at, r }]) by r + size + extent
// dartIn(rng, ctx, spec, placed, tries = 40) → [x, y, z] | null: darts in the cube
//   CUBE_HALF − size − extent round the sector's middle, until roomFor, so the row's whole
//   extent stays in its own sector, where a neighbour's lists, which don't know it, can't reach
// nameIn(rng, ctx) → a name, in the culture of the sector's distance from home
// placedOf(made) → [{ at, r }]: every row of the lists made so far, a mover from its path's
//   middle with its extent (a comet's tail too), for roomFor's `placed`
// loopOf(rng, centre, radius, revs) → a loop path round centre, on a random plane
// quickSeed(seed, word, n = 0) → a 32-bit seed from a 64-bit one, a word and a number; quickRng(seed) → () => [0, 1)
//   The lists that draw one a system or station (fields, comets, rigs, fleets, shipyards) use
//   these, not hash64 and rngOf: those work in BigInt over a string, about 40 µs a call, and
//   a sector has some 270 systems, which put the generator over lane 2's speed test.

import { CUBE_HALF } from '../cube';
import { KEEP_OUTS, clearOfKeepOuts } from '../keepOuts';
import { nameOf } from '../names';
import { range } from '../seed';
import { cultureOf } from '../systems';
import { THING_NEAR } from '../things';

export const NEBULA_SHOW = 40000;
const beaconList = new WeakMap();
const beaconsOf = (ctx) => {
  let b = beaconList.get(ctx);
  if (!b) beaconList.set(ctx, (b = Object.values(ctx.beacons ?? {})));
  return b;
};
const BEACON_GAP = 3000;

const far = (a, b, r) => {
  const dx = a[0] - b[0];
  const dy = a[1] - b[1];
  const dz = a[2] - b[2];
  return dx * dx + dy * dy + dz * dz >= r * r;
};

export function roomFor(at, { size, extent = 0, show = false, own = null }, ctx, placed = []) {
  const clear = show ? NEBULA_SHOW + size + extent : (THING_NEAR + 1) * size + extent;
  if (!clearOfKeepOuts(at, clear, KEEP_OUTS)) return false;
  for (const s of ctx.systems) if (s.id !== own && !far(at, s.at, (s.claim ?? s.reach) + size + extent)) return false;
  for (const w of ctx.wonders ?? []) if (w.kind !== 'nebula' && !far(at, w.at, w.size + size)) return false;
  for (const b of beaconsOf(ctx)) if (!far(at, b.at, BEACON_GAP)) return false;
  for (const p of placed) if (!far(at, p.at, p.r + size + extent)) return false;
  for (const k of ctx.keeps ?? []) if (!far(at, k.at, k.r + size + extent)) return false;
  for (const k of ctx.clearings ?? []) if (!far(at, k.at, k.r + size + extent)) return false;
  return true;
}

export function dartIn(rng, ctx, spec, placed = [], tries = 40) {
  const half = CUBE_HALF - spec.size - (spec.extent ?? 0);
  if (half <= 0) return null;
  for (let t = 0; t < tries; t++) {
    const at = ctx.origin.map((o) => o + range(rng, -half, half));
    if (roomFor(at, spec, ctx, placed)) return at;
  }
  return null;
}

export function nameIn(rng, ctx) {
  const n = nameOf(rng, cultureOf(rng, ctx.d ?? 0));
  return n[0].toUpperCase() + n.slice(1);
}

// (kept with `made` and grown as lists are added, so a sector's lists don't each copy every row
// placed before them; a caller pushes its own rows onto a copy)
const placedCache = new WeakMap();
export function placedOf(made) {
  let c = placedCache.get(made);
  if (!c) placedCache.set(made, (c = { lists: new Set(), rows: [] }));
  for (const [list, rows] of Object.entries(made)) {
    if (c.lists.has(list)) continue;
    c.lists.add(list);
    for (const row of rows) c.rows.push({ at: row.path ? (row.path.focus ?? row.path.centre) : row.at, r: row.size + (row.extent ?? 0) + (row.tail ?? 0) });
  }
  return c.rows.slice();
}

const sphere = (rng) => {
  const z = rng() * 2 - 1;
  const a = rng() * 2 * Math.PI;
  const r = Math.sqrt(1 - z * z);
  return [r * Math.cos(a), r * Math.sin(a), z];
};

export function loopOf(rng, centre, radius, revs) {
  const normal = sphere(rng);
  // (ref: square to the normal, from whichever axis it's furthest from)
  const ax = Math.abs(normal[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const c = [normal[1] * ax[2] - normal[2] * ax[1], normal[2] * ax[0] - normal[0] * ax[2], normal[0] * ax[1] - normal[1] * ax[0]];
  const l = Math.hypot(c[0], c[1], c[2]);
  return { type: 'loop', centre: [...centre], radius, revs, phase: rng(), normal, ref: [c[0] / l, c[1] / l, c[2] / l] };
}

const saltOf = new Map();
const salt = (word) => {
  let h = saltOf.get(word);
  if (h === undefined) {
    h = 0x811c9dc5;
    for (let i = 0; i < word.length; i++) h = Math.imul(h ^ word.charCodeAt(i), 0x01000193);
    saltOf.set(word, (h >>>= 0));
  }
  return h;
};
// (a murmur3-style finaliser over the seed's two halves and the word's hash)
export function quickSeed(seed, word, n = 0) {
  const b = BigInt.asUintN(64, BigInt(seed));
  let h = Math.imul(Number(b & 0xffffffffn) ^ 0x9e3779b9, 0x85ebca6b) ^ Number(b >> 32n);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) ^ salt(word) ^ Math.imul(n + 1, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
export function quickRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
