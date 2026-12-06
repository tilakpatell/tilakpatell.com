// A generated planet's wonders: the strange things that make one world
// unlike its siblings from the air. Each planet picks a few of the kinds
// below by its own seed, weighted by its family (an ice world leans to
// crystal and needles, a forest to fungi and fallen giants' bones, a lava
// world to vents and obsidian), always the one its exotic touch asks for,
// each kind in the planet's own colours and at a scale of its own; a gas
// giant has no ground, so only what floats. They stand on a grid of cells
// round the ship, a cell's few placed from the cell's own seed, so a wonder
// is where it was on every visit and for every pilot. The fifty named
// worlds have their own canon look and none of this.
//
// Pure: runs in Node and in a worker; a plan is plain data.
//
//   WONDER_KINDS[kind] → { name, float, foot (a standing kind's: the radius it covers, of its
//     size), size: [lo, hi] m, lift: [lo, hi] m (a floater's height over the ground), glow,
//     families: { family: weight } }
//   CELL → metres: the grid's cell
//   hasWonders(spec) → whether a planet has them (a generated one: it has a sky of its own)
//   wondersOf(spec) → { seed, kinds: [{ kind, colour, glow, scale, perCell }] } | null
//   wondersIn(plan, i, j) → [{ kind, x, z, yaw, size, lift, tilt, seed }]: cell (i, j)'s, the
//     same every call
//   seatOf(w, heightAt, sea = -Infinity) → the height its foot stands at (a floater's: the ground
//     or the sea under it), or null where it can't stand
//   SEAT → { sink, slant, ring }: how a standing wonder sits
//   solidsOf(w) → [{ x, z, y0, y1, r }]: upright cylinders round what can be flown into
//     (an arch's two legs and its crown, not the gap under it), heights over its foot

import { seeded } from '../../seeded.js';

export const CELL = 1400;

const ALL = { rock: 1, ice: 1, desert: 1, forest: 1, lava: 1, ocean: 1 };
export const WONDER_KINDS = {
  arch: { name: 'A stone arch', float: false, foot: 0.55, size: [70, 220], glow: false, families: { rock: 3, desert: 4, ice: 1, ocean: 2, lava: 1, forest: 1 } },
  crystal: { name: 'A crystal grove', float: false, foot: 0.25, size: [25, 80], glow: true, families: { ice: 4, rock: 2, desert: 1, lava: 1 } },
  bones: { name: 'The bones of a giant', float: false, foot: 0.6, size: [90, 240], glow: false, families: { desert: 4, rock: 2, ice: 2, forest: 2, ocean: 1 } },
  henge: { name: 'A ring of standing stones', float: false, foot: 0.45, size: [40, 90], glow: false, families: { ...ALL, forest: 3, rock: 2 } },
  fungus: { name: 'Giant fungi', float: false, foot: 0.45, size: [18, 55], glow: true, families: { forest: 5, ocean: 2, rock: 1, lava: 1 } },
  vent: { name: 'A steaming vent', float: false, foot: 0.5, size: [30, 70], glow: true, families: { lava: 5, ice: 2, rock: 2, ocean: 1 } },
  needle: { name: 'An obsidian needle', float: false, foot: 0.12, size: [70, 200], glow: false, families: { lava: 4, rock: 3, ice: 2, desert: 2 } },
  colonnade: { name: 'Fallen columns', float: false, foot: 0.5, size: [30, 70], glow: false, families: { desert: 3, rock: 2, forest: 2, ocean: 2 } },
  orb: { name: 'A drifting light', float: true, size: [8, 26], lift: [40, 160], glow: true, families: { ...ALL, gas: 4, ringed: 4, forest: 2 } },
  isle: { name: 'A floating isle', float: true, size: [50, 160], lift: [120, 380], glow: false, families: { ...ALL, gas: 5, ringed: 5, forest: 2, ocean: 3 } },
};

// the kinds an exotic world always has one of
const EXOTIC_KIND = { crystal: 'crystal', glowing: 'orb', floating: 'isle', spires: 'needle' };

const SALT = 0x5bd1e995;
const between = (rnd, [a, b]) => a + rnd() * (b - a);

export const hasWonders = (spec) => Boolean(spec && spec.sky && spec.seed != null && spec.type);

function hexOf(s, fallback) {
  return /^#[0-9a-f]{6}$/i.test(String(s ?? '')) ? String(s).toLowerCase() : fallback;
}
// a colour moved toward another by k, as hex
function mix(a, b, k) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
}

// a planet's colours for a kind: the rock for stone, the accent for what grows or glows, bone pale
function colourOf(kind, palette) {
  const rock = hexOf(palette?.rock, '#7a7066');
  const accent = hexOf(palette?.accent, '#8fb0c8');
  const high = hexOf(palette?.high, '#c8c0b0');
  switch (kind) {
    case 'crystal':
    case 'orb':
      return { colour: mix(accent, '#ffffff', 0.25), glow: accent };
    case 'fungus':
      return { colour: accent, glow: mix(accent, '#ffffff', 0.4) };
    case 'vent':
      return { colour: mix(rock, '#000000', 0.35), glow: '#ff7a2a' };
    case 'bones':
      return { colour: mix(high, '#efe6d4', 0.6), glow: null };
    case 'needle':
      return { colour: mix(rock, '#0a0a12', 0.75), glow: null };
    case 'isle':
      return { colour: rock, glow: null, top: hexOf(palette?.low, '#6a7a4a') };
    default:
      return { colour: mix(rock, high, 0.2), glow: null };
  }
}

function weighted(rnd, entries) {
  const sum = entries.reduce((s, [, w]) => s + w, 0);
  let r = rnd() * sum;
  for (const e of entries) {
    r -= e[1];
    if (r <= 0) return e[0];
  }
  return entries[entries.length - 1][0];
}

export function wondersOf(spec) {
  if (!hasWonders(spec)) return null;
  const rnd = seeded((Number(spec.seed) | 0) ^ SALT);
  const family = spec.soft ? (spec.type === 'ringed' ? 'ringed' : 'gas') : spec.type;
  const fits = Object.entries(WONDER_KINDS)
    .map(([k, v]) => [k, v.families[family] ?? 0])
    .filter(([k, w]) => w > 0 && (!spec.soft || WONDER_KINDS[k].float));
  if (!fits.length) return null;
  const want = spec.soft ? 2 : 3 + Math.floor(rnd() * 2);
  const kinds = [];
  const must = EXOTIC_KIND[spec.exotic];
  if (must && fits.some(([k]) => k === must)) kinds.push(must);
  let left = fits.filter(([k]) => !kinds.includes(k));
  while (kinds.length < want && left.length) {
    const k = weighted(rnd, left);
    kinds.push(k);
    left = left.filter(([x]) => x !== k);
  }
  return {
    seed: (Number(spec.seed) | 0) ^ SALT,
    kinds: kinds.map((kind, i) => ({
      kind,
      ...colourOf(kind, spec.palette),
      // (each planet's of a kind its own size, and the first it picked the commonest)
      scale: Math.round(between(rnd, [0.7, 1.5]) * 100) / 100,
      perCell: Math.round((i === 0 ? between(rnd, [0.9, 1.6]) : between(rnd, [0.35, 0.9])) * (WONDER_KINDS[kind].float ? 1.4 : 1) * 100) / 100,
    })),
  };
}

// a cell's own seed, from the plan's and the cell's place
const cellSeed = (seed, i, j) => (Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1) ^ seed) | 0;

export function wondersIn(plan, i, j) {
  if (!plan) return [];
  const rnd = seeded(cellSeed(plan.seed, i, j));
  const out = [];
  for (const k of plan.kinds) {
    const t = WONDER_KINDS[k.kind];
    // (perCell's whole part always, its fraction by chance)
    const n = Math.floor(k.perCell) + (rnd() < k.perCell % 1 ? 1 : 0);
    for (let m = 0; m < n; m++) {
      const size = Math.round(between(rnd, t.size) * k.scale * 10) / 10;
      out.push({
        kind: k.kind,
        x: Math.round((i + 0.08 + rnd() * 0.84) * CELL * 10) / 10,
        z: Math.round((j + 0.08 + rnd() * 0.84) * CELL * 10) / 10,
        yaw: rnd() * Math.PI * 2,
        size,
        lift: t.float ? Math.round(between(rnd, t.lift)) : 0,
        tilt: t.float ? 0 : (rnd() - 0.5) * 0.12,
        seed: (rnd() * 0xffffffff) | 0,
      });
    }
  }
  return out;
}

// How a standing wonder sits: on the lowest ground its footprint covers (the middle and `ring`
// points round at its foot), sunk `sink` of its size, so no edge hangs over a slope; the high
// side is buried instead. Where the footprint's ground falls more than `slant` of its size the
// burying would swallow it, and where any of it is in the sea it would stand in water: there it
// isn't placed at all.
export const SEAT = { sink: 0.04, slant: 0.25, ring: 8 };

export function seatOf(w, heightAt, sea = -Infinity) {
  const t = WONDER_KINDS[w.kind];
  const mid = heightAt(w.x, w.z);
  if (!Number.isFinite(mid)) return null;
  if (t.float) return Math.max(mid, sea);
  let low = mid;
  let high = mid;
  const r = t.foot * w.size;
  for (let k = 0; k < SEAT.ring; k++) {
    const a = (k / SEAT.ring) * Math.PI * 2;
    const h = heightAt(w.x + Math.cos(a) * r, w.z + Math.sin(a) * r);
    if (!Number.isFinite(h)) return null;
    low = Math.min(low, h);
    high = Math.max(high, h);
  }
  if (low < sea + 1 || high - low > SEAT.slant * w.size) return null;
  return low - SEAT.sink * w.size;
}

// what can be hit, as upright cylinders over the wonder's foot (its lift added)
export function solidsOf(w) {
  const s = w.size;
  const at = (dx, dz) => [w.x + Math.cos(w.yaw) * dx + Math.sin(w.yaw) * dz, w.z - Math.sin(w.yaw) * dx + Math.cos(w.yaw) * dz];
  const one = (r, y0, y1, dx = 0, dz = 0) => {
    const [x, z] = at(dx, dz);
    return { x, z, y0: w.lift + y0, y1: w.lift + y1, r };
  };
  switch (w.kind) {
    case 'arch':
      // (its legs at ±half its span, and its crown over the gap: the gap is flown through)
      return [one(s * 0.11, 0, s * 0.42, s * 0.5), one(s * 0.11, 0, s * 0.42, -s * 0.5), one(s * 0.3, s * 0.4, s * 0.56)];
    case 'needle':
      return [one(s * 0.08, 0, s)];
    case 'crystal':
      return [one(s * 0.35, 0, s * 0.8)];
    case 'fungus':
      return [one(s * 0.5, s * 0.6, s), one(s * 0.12, 0, s * 0.6)];
    case 'vent':
      return [one(s * 0.5, 0, s * 0.3)];
    case 'isle':
      return [one(s * 0.45, -s * 0.5, s * 0.12)];
    case 'orb':
      return [one(s * 0.5, -s * 0.5, s * 0.5)];
    default:
      // (bones, stones and columns are low and open: flown through or over)
      return [];
  }
}
