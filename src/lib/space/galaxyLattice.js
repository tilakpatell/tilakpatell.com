// The galaxies past and between Astra's catalogue, without end (the owner, 2026-12-15: "The main universe, make
// sure it's vaster and infinite obviously"; the orchestrator's ruling the same day). Astra's catalogue holds 10,012
// galaxies, real and its own; past the farthest there was nothing, and inside its reach it misses most of what is
// there. Space is cut into cubes CELL parsecs a side, `g1.<cx>.<cy>.<cz>`, any safe integers, so it never ends;
// each makes its galaxies from a hash of its own numbers alone (no wrap, no repeat, the same every time):
//
// - as many as the real mean density (MEAN, bright galaxies a cubic megaparsec) times the large-scale field there,
//   a lognormal of a smooth field over FIELD cells (walls and voids), less the catalogue's galaxies already in the
//   cell: inside the catalogue's reach a cell makes only its shortfall, and never doubles a real galaxy;
// - laid in groups (GROUPED of them round one to three centres a cell, GROUP across) and the rest in the field;
// - each GAP clear of every other, catalogued or made, and of the cell's faces by half that, so none meets another.
//
// A galaxy's systems are Astra's numbered systems in it (`u1:<its id>:<n>`, the route lane's lookup). Positions are
// parsecs in Astra's Sun-centred frame (the catalogue's). Pure, no three.js.
//
// CELL, MEAN, FIELD, SIGMA, GROUPED, GROUP, GAP
// indexCatalogue(galaxies: [{ id, pos: [x, y, z] }]) → the catalogue by cell, for the shortfall
// cellOf(pc) → [cx, cy, cz]; cellGalaxies([cx, cy, cz], index) → the cell's made galaxies
// galaxiesNear(pc, radius, index) → every galaxy within `radius` parsecs, catalogued and made, nearest first
// galaxyById(id, index) → a made galaxy by its id, or undefined
// (lib/space/galaxies.js, the sky's galaxies on the old map's cells, is to read this: the deep-space lane's)

import { hash64 } from './hash64.js';

export const CELL = 10_000_000; // 10 Mpc
export const MEAN = 0.02; // galaxies a cubic megaparsec, down to about a tenth of the Milky Way's light
export const FIELD = 3; // the large-scale field's grain, in cells (30 Mpc: walls and voids)
export const SIGMA = 1; // its lognormal's spread
export const GROUPED = 0.6; // the share of a cell's galaxies in its groups
export const GROUP = 1_000_000; // a group's spread (1 Mpc)
export const GAP = 100_000; // the least distance between two galaxies' middles (100 kpc)
const PER_CELL = MEAN * (CELL / 1e6) ** 3;
const MOST_CELLS = 4096;

const key = (c) => c.join(':');
const idOf = (c, i) => `g1.${c.join('.')}.${i}`; // (no colon: Astra's u1 addresses split on it, u1:<galaxy>:<n>)
// a uniform in [0, 1) from the cell's own numbers, a tag and an index: a hash of their decimal digits, so no wrap,
// finished by splitmix64's mixer so that neighbouring cells and indices are not alike in their high bits
const M = 0xffffffffffffffffn;
function mix(h) {
  h = ((h ^ (h >> 30n)) * 0xbf58476d1ce4e5b9n) & M;
  h = ((h ^ (h >> 27n)) * 0x94d049bb133111ebn) & M;
  return h ^ (h >> 31n);
}
const unit = (c, tag, k = 0) => Number(mix(hash64('g1', ...c, tag, k)) >> 11n) / 2 ** 53;
const normal = (c, tag, k) => Math.sqrt(-2 * Math.log(1 - unit(c, tag, 2 * k))) * Math.cos(2 * Math.PI * unit(c, tag, 2 * k + 1));
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export const cellOf = (pc) => pc.map((v) => Math.floor(v / CELL) + 0);

export function indexCatalogue(galaxies) {
  const index = new Map();
  for (const g of galaxies) {
    const k = key(cellOf(g.pos));
    if (!index.has(k)) index.set(k, []);
    index.get(k).push(g);
  }
  return index;
}

// the field: a gaussian at each corner of a FIELD-cell lattice, blended smoothly between them; with the blend's own
// variance (the sum of the weights' squares), so the lognormal over it has a mean of one wherever it is
function field(c) {
  const f = c.map((v) => v / FIELD);
  const base = f.map(Math.floor);
  const t = f.map((v, i) => v - base[i]).map((x) => x * x * (3 - 2 * x));
  let sum = 0;
  let variance = 0;
  for (let corner = 0; corner < 8; corner++) {
    const at = base.map((b, i) => b + ((corner >> i) & 1));
    const w = t.reduce((p, x, i) => p * (((corner >> i) & 1) ? x : 1 - x), 1);
    sum += w * normal(at, 'field', 0);
    variance += w * w;
  }
  return { g: sum, variance };
}

// how many: a Poisson draw on the shortfall (its normal above 60)
function countOf(c, lambda) {
  if (!(lambda > 0)) return 0;
  const u = unit(c, 'count');
  if (lambda > 60) return Math.max(0, Math.round(lambda + Math.sqrt(lambda) * normal(c, 'countn', 0)));
  let p = Math.exp(-lambda);
  let sum = p;
  let n = 0;
  while (u > sum && n < 1000) {
    n++;
    p *= lambda / n;
    sum += p;
  }
  return n;
}

const cache = new Map();
const KIND = ['Spiral galaxy', 'Spiral galaxy', 'Barred spiral galaxy', 'Elliptical galaxy', 'Lenticular galaxy', 'Irregular galaxy', 'Dwarf galaxy', 'Dwarf galaxy'];

export function cellGalaxies(c, index = new Map()) {
  const k = key(c);
  const known = index.get(k) ?? [];
  const memo = cache.get(k);
  if (memo && memo.index === index) return memo.list;
  const f = field(c);
  const weight = Math.exp(SIGMA * f.g - (SIGMA * SIGMA * f.variance) / 2);
  const n = countOf(c, PER_CELL * weight - known.length);
  const lo = c.map((v) => v * CELL + GAP / 2);
  const span = CELL - GAP;
  const groups = Array.from({ length: 1 + Math.floor(unit(c, 'groups') * 3) }, (_, g) => [0, 1, 2].map((i) => lo[i] + span * unit(c, 'group', g * 3 + i)));
  const list = [];
  for (let i = 0; i < n; i++) {
    for (let tryN = 0; tryN < 8; tryN++) {
      const draw = i * 8 + tryN;
      const grouped = unit(c, 'grouped', draw) < GROUPED;
      const g = groups[Math.floor(unit(c, 'which', draw) * groups.length)];
      const pos = [0, 1, 2].map((a) => {
        const v = grouped ? g[a] + GROUP * normal(c, 'off' + a, draw) : lo[a] + span * unit(c, 'at' + a, draw);
        return Math.min(lo[a] + span, Math.max(lo[a], v));
      });
      if (list.some((o) => dist(o.pos, pos) < GAP) || known.some((o) => dist(o.pos, pos) < GAP)) continue;
      const size = unit(c, 'size', i);
      list.push({
        id: idOf(c, list.length),
        pos,
        r: 2000 + 28000 * size * size, // 2 to 30 kpc across its radius, the small ones the most
        kind: KIND[Math.floor(unit(c, 'kind', i) * KIND.length)],
        generated: true,
        cell: [...c],
      });
      break;
    }
  }
  cache.set(k, { index, list });
  if (cache.size > 512) cache.delete(cache.keys().next().value);
  return list;
}

export function galaxiesNear(pc, radius, index = new Map()) {
  const lo = cellOf(pc.map((v) => v - radius));
  const hi = cellOf(pc.map((v) => v + radius));
  if ((hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1) > MOST_CELLS) throw new Error(`galaxiesNear: ${radius} pc spans too many cells`);
  const out = [];
  for (let x = lo[0]; x <= hi[0]; x++)
    for (let y = lo[1]; y <= hi[1]; y++)
      for (let z = lo[2]; z <= hi[2]; z++) {
        const c = [x, y, z];
        for (const g of [...(index.get(key(c)) ?? []), ...cellGalaxies(c, index)]) if (dist(g.pos, pc) <= radius) out.push(g);
      }
  return out.sort((a, b) => dist(a.pos, pc) - dist(b.pos, pc));
}

const ID = /^g1\.(-?\d+)\.(-?\d+)\.(-?\d+)\.(\d+)$/;

export function galaxyById(id, index = new Map()) {
  const m = typeof id === 'string' && ID.exec(id);
  if (!m) return undefined;
  const c = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (!c.every(Number.isSafeInteger)) return undefined;
  return cellGalaxies(c, index)[Number(m[4])];
}
