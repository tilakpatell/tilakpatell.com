// What grows on the grounds, by the MegaKit’s names (public/kit/naturemega/
// index.json, Quaternius, CC0): a table of rows, each on one kind of ground
// (land.js’s cover: the forest, the moor, the lawn, the lakeside, the steep,
// the strand), placed a cell at a time by a pure rule and drawn through the
// kit’s instanced pools (lib/three/kitScatter over kitNodes), one pool a
// model and tint for the whole of the grounds, each cell’s items under its
// own key. Few models, each in its tint: a pool is a draw a level, and
// the grounds’ draws are counted.
//
//   ROWS: [{ model, on, per100, clump, spread, scale, slope, tint, kind, reach, sink, meshy }]
//     meshy: { name, scale }: on mid and up, the grounds' own model of that name (MESHY_PACK) in the kit's place
//     on: 'forest' | 'moor' | 'lawn' | 'lakeside' | 'steep' | 'strand' (the ground it grows on,
//       its density weighted by how much of that ground a point is)
//     per100: items a hundred square metres of it; kind 'grass': dropped on low, halved on mid
//     reach: how far its pool draws it (its far stand-ins to there), by tier
//   CLEAR: [{ at, r } | { at, rx, rz, turn } | { line, r }]: where nothing grows (the castle, the pitch, the
//     buildings, the bridges’ lines), from the places
//   placementsFor(land, i, j, { tier }) → [{ model, pack?, x, y, z, yaw, scale, tint }] (pure, seeded by the cell)
//   createScatter({ kitFor, tier }) → kitScatter’s, its pools’ reach from the rows
//   rngOf(seed) → () → 0…1
//   TREES: { model: { height, crown } } the kit’s trees’ heights and crowns’ radii at scale 1 (its index.json’s)
//   treesIn(land, i, j, { tier }) → [{ x, z, top, r, base, trunk }]: a cell’s trees as a broom meets them: the crown
//     from `base` up to `top`, `r` wide; under it a trunk `trunk` wide (pure: play/air.js)

import { createKitScatter } from '../../../lib/three/kitScatter';
import { PLACES, placeById } from '../rules/places';
import { BRIDGES } from './castle/plan';
import { CELL, cellRect } from './ground';
import { LAKE } from './terrain';

// the forest’s pines dark (the kit’s are a cartoon green), their bark a cold
// brown; the moor’s heather in its late purple, its grass straw; the
// lakeside’s birches white-barked over green; the stones a warm grey
// (the kit’s pines wear the common tree’s bark, its giant pine a bark of its own: both browned, or a pine’s
// trunk stood out the common tree’s orange)
const PINES = { Leaves_Pine: { recolour: '#1c3020' }, Leaves_GiantPine: { recolour: '#1a2c1e' }, Bark_Pine: { recolour: '#5a4a3c' }, Bark_NormalTree: { recolour: '#5a4a3c' } };
// (a lone pine out on the lawn or the moor in the full light: the forest’s near-black read as a hole in the
// view from where you start, its fronds’ undersides black; a pine’s green, still dark, still cold)
const LONE_PINE = { Leaves_Pine: { recolour: '#2f4a2e' }, Bark_NormalTree: { recolour: '#76604c' } };
// (the bushes wear other models’ leaves in the kit’s file: the common bush the twisted tree’s, an autumn red,
// the large one the giant pine’s; a tint keyed 'Leaves' missed them both, and every bush in the forest and
// on the moor stood out a cartoon red)
const UNDER = { Leaves_TwistedTree: { recolour: '#26381f' }, Leaves_GiantPine: { recolour: '#26381f' } };
const HEATHER = { Leaves_TwistedTree: { recolour: '#6a3a5c' } };
// (the lawn’s flowers a meadow’s, pale and small among their leaves, not the kit’s red and yellow)
const MEADOW = { Leaves: { recolour: '#4a6630' }, Flowers: { recolour: '#d8d2b8' } };
const STRAW = { Grass: { recolour: '#8a8456' } };
const LAWN = { Grass: { recolour: '#5e7a38' } };
const BIRCH = { Leaves_Birch: { recolour: '#6f8a3e' } };
const OAK = { Leaves_NormalTree: { recolour: '#3e5a2a' }, Bark_NormalTree: { recolour: '#5a4c3e' } };
const STONE = { Rocks: { recolour: '#5e5950' } };
// The lone trees of the grounds' own (made with Meshy, cut into public/kit/hogwarts-trees/ by
// scripts/hogwarts-trees.mjs) in place of the kit's, on mid and up: the oak on the lawn and by the lake, the Scots
// pine out on the moor (on the open lawn in front of the castle its tall bare trunk stood a pole in the view).
// `name` the model, `scale` it to the kit tree it stands in for: the oak as tall, the pine lower, so its crown
// stands where the kit pine's did and not on a pole over it. `clear`: metres (at its scale) it keeps off the worn
// ways and the grounds' places, so no crown hangs over a path or stands on where a walk starts or a view is
// taken (there the kit's stands, smaller). Low keeps the kit's (lighter, and low only gets cheaper).
export const MESHY_PACK = 'hogwarts-trees';
const SCOTS_PINE = { name: 'ScotsPine', scale: (10 / 12) * 0.62, clear: 3 };
const OLD_OAK = { name: 'OldOak', scale: 7.02 / 9, clear: 6.5 };
const PLACE_SPOTS = PLACES.filter((p) => p.at && p.kind !== 'castle').map((p) => p.at);
// whether the grounds' own tree may stand here at this scale: off the worn ways and the places by its clearance
const roomFor = (land, own, x, z, scale) => {
  const r = own.clear * scale;
  if (land.pathAt(x, z) < r) return false;
  return !PLACE_SPOTS.some(([px, pz]) => (x - px) ** 2 + (z - pz) ** 2 < (r + 10) ** 2);
};

// the kit’s rocks’ footprints (metres from the middle at scale 1, a little inside their radius)
const ROCK_FOOT = { Rock_Medium_1: 1.5, Rock_Medium_2: 1.4, Rock_Big_1: 2.4, Rock_Big_2: 2.8 };

export const ROWS = [
  // the Forbidden Forest: pines close and dark, a giant among them now and then, ferns and dark bushes under
  { model: 'Pine_2', on: 'forest', per100: 0.4, clump: 3, spread: 7, scale: [1.3, 1.9], slope: 1.1, tint: PINES, reach: 'forest' },
  { model: 'Pine_5', on: 'forest', per100: 0.42, clump: 3, spread: 6, scale: [1.5, 2.2], slope: 1.1, tint: PINES, reach: 'forest' },
  { model: 'GiantPine_3', on: 'forest', per100: 0.09, clump: 1, spread: 1, scale: [1.1, 1.5], slope: 0.8, tint: PINES, reach: 'forest' },
  { model: 'Fern_1', on: 'forest', per100: 0.9, clump: 5, spread: 4, scale: [0.9, 1.5], slope: 1, kind: 'grass' },
  { model: 'Bush_Common', on: 'forest', per100: 0.22, clump: 3, spread: 4, scale: [0.9, 1.5], slope: 1, tint: UNDER },
  // by the lake: birches and oaks, a bush or two
  { model: 'Birch_3', on: 'lakeside', per100: 0.16, clump: 3, spread: 8, scale: [0.9, 1.3], slope: 0.8, tint: BIRCH },
  { model: 'CommonTree_1', on: 'lakeside', per100: 0.08, clump: 2, spread: 9, scale: [1.1, 1.6], slope: 0.7, tint: OAK, meshy: OLD_OAK },
  { model: 'Bush_Large', on: 'lakeside', per100: 0.06, clump: 2, spread: 5, scale: [0.8, 1.2], slope: 0.7, tint: UNDER },
  // the lawns: grass and a few flowers, a lone oak here and there
  // (tussocks in the lawn, knee-high at most: at their full size among the fine blades they stood like reeds)
  { model: 'Grass_Common_Short', on: 'lawn', per100: 2.2, clump: 6, spread: 3, scale: [0.3, 0.6], slope: 0.6, kind: 'grass', tint: LAWN },
  { model: 'Flower_7_Group', on: 'lawn', per100: 0.05, clump: 3, spread: 4, scale: [0.4, 0.6], slope: 0.5, kind: 'grass', tint: MEADOW },
  { model: 'CommonTree_1', on: 'lawn', per100: 0.014, clump: 1, spread: 1, scale: [1.3, 1.9], slope: 0.6, tint: OAK, meshy: OLD_OAK },
  { model: 'Birch_3', on: 'lawn', per100: 0.012, clump: 3, spread: 7, scale: [0.9, 1.3], slope: 0.7, tint: BIRCH },
  { model: 'Pine_4', on: 'lawn', per100: 0.006, clump: 2, spread: 6, scale: [1.2, 1.7], slope: 0.9, tint: LONE_PINE },
  // the moor: heather in clumps, straw-coloured grass, boulders
  { model: 'Bush_Common', on: 'moor', per100: 1.2, clump: 6, spread: 5, scale: [0.6, 1.1], slope: 1, tint: HEATHER },
  { model: 'Grass_Wispy_Short', on: 'moor', per100: 0.8, clump: 5, spread: 4, scale: [0.8, 1.2], slope: 1, kind: 'grass', tint: STRAW },
  { model: 'Rock_Big_1', on: 'moor', per100: 0.012, clump: 2, spread: 6, scale: [0.7, 1.4], slope: 1.4, tint: STONE },
  { model: 'Pine_4', on: 'moor', per100: 0.008, clump: 3, spread: 9, scale: [1.1, 1.6], slope: 1, tint: LONE_PINE, meshy: SCOTS_PINE },
  // the steep: rocks out of the slopes (the crag’s cliffs, the knolls’ flanks)
  // (and crags: the kit’s big rocks two and three times over, sunk into the cliffs, so a cliff has a broken face)
  { model: 'Rock_Medium_1', on: 'steep', per100: 0.35, clump: 3, spread: 4, scale: [1.2, 2.8], slope: 2, tint: STONE, sink: 0.12 },
  { model: 'Rock_Big_1', on: 'steep', per100: 0.06, clump: 2, spread: 6, scale: [1.8, 3.6], slope: 2, tint: STONE, sink: 0.35 },
  { model: 'Rock_Big_2', on: 'steep', per100: 0.05, clump: 2, spread: 6, scale: [1.8, 3.4], slope: 2, tint: STONE, sink: 0.35 },
  // the strand: pebbles and a stone or two at the water
  { model: 'Rock_Medium_1', on: 'strand', per100: 0.08, clump: 2, spread: 3, scale: [0.4, 0.9], slope: 1, tint: STONE },
  { model: 'Pebble_Round_1', on: 'strand', per100: 1.2, clump: 6, spread: 3, scale: [0.8, 1.6], slope: 1, kind: 'grass', tint: STONE },
];

// the kit’s trees at scale 1 (public/kit/hogwarts/index.json’s height and radius; the test holds them to it):
// how tall, and how wide the crown a broom flies into
export const TREES = {
  Birch_3: { height: 12.93, crown: 5.21 },
  CommonTree_1: { height: 7.02, crown: 3.14 },
  GiantPine_3: { height: 12.82, crown: 8.78 },
  Pine_2: { height: 7.14, crown: 3.88 },
  Pine_4: { height: 10, crown: 3.95 },
  Pine_5: { height: 8.49, crown: 4.47 },
  // (and the grounds' own, public/kit/hogwarts-trees/index.json's)
  ScotsPine: { height: 12, crown: 4.27 },
  OldOak: { height: 9, crown: 6.51 },
};

// how far each pool draws its items (its far stand-ins out to here), by tier:
// the forest’s pines out to where the canopy (canopy.js) takes over
export const REACH = { forest: { low: 170, mid: 220, high: 260, ultra: 320 } };
// (and the near bands: a pine’s whole model only close, its LOD1 to here)
export const BANDS = { forest: { low: [20, 70], mid: [28, 90], high: [34, 100], ultra: [45, 140] } };

const at = (id) => placeById(id).at;
export const CLEAR = [
  { at: [-6, -46], rx: 122, rz: 84, turn: 0.12 }, // the castle on its crag’s top (its slopes grow trees)
  { at: at('pitch'), r: 105 },
  { at: at('greenhouses'), r: 36 },
  { at: [-254, -238], r: 28 }, // the hut, the patch and the paddock
  { at: at('paddock'), r: 22 },
  { at: at('willow'), r: 22 },
  { at: at('stone-circle'), r: 24 },
  { at: [-30, -266], r: 16 }, // the Owlery
  { at: [-25, 54], r: 16 }, // the boathouse
  { at: at('station'), r: 42 },
  { at: at('hogsmeade'), r: 80 },
  { at: at('clearing'), r: 16 },
  { line: [BRIDGES.viaduct.from, BRIDGES.viaduct.to], r: 9 },
  { line: [BRIDGES.covered.from, BRIDGES.covered.to], r: 7 },
];
const cleared = (x, z) =>
  CLEAR.some((c) => {
    if (c.rx) {
      const k = Math.cos(c.turn ?? 0);
      const s = Math.sin(c.turn ?? 0);
      const u = (x - c.at[0]) * k + (z - c.at[1]) * s;
      const v = -(x - c.at[0]) * s + (z - c.at[1]) * k;
      return (u / c.rx) ** 2 + (v / c.rz) ** 2 < 1;
    }
    if (c.at) return (x - c.at[0]) ** 2 + (z - c.at[1]) ** 2 < c.r * c.r;
    const [a, b] = c.line;
    const dx = b[0] - a[0];
    const dz = b[2] - a[2];
    const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz)));
    return (x - a[0] - dx * t) ** 2 + (z - a[2] - dz * t) ** 2 < c.r * c.r;
  });

// mulberry32
export function rngOf(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const share = (row, tier) => (row.kind === 'grass' ? (tier === 'low' ? 0 : tier === 'mid' ? 0.5 : 1) : tier === 'low' ? 0.6 : 1);

// how much of a row’s ground a point is (0…1)
function groundOf(on, cv, h, shore) {
  switch (on) {
    case 'forest':
      return cv.forest;
    case 'moor':
      return cv.moor * (1 - cv.rock);
    case 'lawn':
      return cv.lawn * (1 - cv.shore) * (h > 1.5 ? 1 : 0);
    case 'lakeside':
      return cv.lawn * (shore > 4 && shore < 70 ? 1 - shore / 70 : 0);
    case 'steep':
      return cv.rock;
    case 'strand':
      return h > LAKE + 0.15 ? cv.shore : 0;
    default:
      return 0;
  }
}

export function placementsFor(land, i, j, { tier = 'high', rows = ROWS } = {}) {
  const [x0, z0, x1, z1] = cellRect(i, j);
  const rng = rngOf(7919 * (i + 1) + 104729 * (j + 1));
  const out = [];
  const cv = {};
  for (const row of rows) {
    // (every tier walks the full count, drawing the same numbers in the same order, and a lower tier keeps only the
    // first share of it: so mid and low are thinned subsets of high, and every row after one thinned stands where
    // it does on high. When the count itself was thinned, every later row's numbers shifted, and a tree stood on mid
    // where high had none, in the middle of the arrival's view down the path)
    const count = Math.round((row.per100 * CELL * CELL) / 100);
    const kept = Math.round(count * share(row, tier));
    const clump = Math.max(1, row.clump ?? 1);
    const spread = row.spread ?? 4;
    const [s0, s1] = row.scale ?? [1, 1];
    for (let n = 0; n < count; n += clump) {
      if (n >= kept) {
        // (past the share: its numbers drawn and let go, nothing read off the land)
        for (let k = 0; k < 3 + 4 * Math.min(clump, count - n); k++) rng();
        continue;
      }
      const cx = x0 + rng() * (x1 - x0);
      const cz = z0 + rng() * (z1 - z0);
      // (a clump is kept or not by the ground under its middle, so a wood’s edge is ragged, not thinned)
      land.coverAt(cx, cz, cv);
      const hc = land.heightAt(cx, cz);
      const weight = groundOf(row.on, cv, hc, land.shoreAt(cx, cz));
      const keep = rng() < weight;
      for (let k = 0; k < clump && n + k < count; k++) {
        const a = rng() * Math.PI * 2;
        const r = Math.sqrt(rng()) * spread;
        const yaw = rng() * Math.PI * 2;
        const scale = s0 + rng() * (s1 - s0);
        if (!keep || n + k >= kept) continue;
        const x = cx + Math.cos(a) * r;
        const z = cz + Math.sin(a) * r;
        if (x < x0 || x >= x1 || z < z0 || z >= z1) continue;
        const h = land.heightAt(x, z);
        if (h < LAKE + 0.2) continue;
        if (land.pathAt(x, z) < (row.kind === 'grass' ? 0.6 : 2.2)) continue;
        if (row.on !== 'strand' && row.on !== 'steep' && cleared(x, z)) continue;
        if (land.slopeAt(x, z) > (row.slope ?? 0.7)) continue;
        // (a rock sits on the lowest ground under its footprint, so its downhill side is never in
        // the air, and a crag’s rock is sunk a share of its height into the slope besides, so it
        // stands out of it and not on it)
        let y = h;
        const foot = ROCK_FOOT[row.model];
        if (foot) for (let q = 0; q < 6; q++) y = Math.min(y, land.heightAt(x + Math.cos(q * 1.047) * foot * scale, z + Math.sin(q * 1.047) * foot * scale));
        const own = row.meshy && tier !== 'low' && roomFor(land, row.meshy, x, z, scale) ? row.meshy : null;
        if (own) out.push({ model: own.name, pack: MESHY_PACK, x, y: y - 0.12, z, yaw, scale: scale * own.scale, tint: null });
        else out.push({ model: row.model, x, y: y - 0.12 - (row.sink ?? 0) * scale * 3, z, yaw, scale, tint: row.tint ?? null });
      }
    }
  }
  return out;
}

// (a crown starts this share of the way up its tree: under it, only the trunk is in the way)
export const CROWN_FROM = 0.4;

// A cell’s trees as solids for the broom: the top of each crown over the ground it stands on and its radius
// (a little inside the kit’s, which takes in the branches’ tips), placed as the pools place them.
export function treesIn(land, i, j, { tier = 'high' } = {}) {
  return placementsFor(land, i, j, { tier })
    .filter((it) => TREES[it.model])
    .map((it) => {
      const h = TREES[it.model].height * it.scale;
      return { x: it.x, z: it.z, top: it.y + h, r: TREES[it.model].crown * it.scale * 0.8, base: it.y + h * CROWN_FROM, trunk: 0.45 * it.scale };
    });
}

export function createScatter({ kitFor, tier = 'high' } = {}) {
  const reachOf = new Map(ROWS.filter((r) => r.reach).map((r) => [r.model, r.reach]));
  return createKitScatter({
    kitFor,
    tier,
    name: 'hogwarts:scatter',
    poolOptions: (model) => {
      const kind = reachOf.get(model);
      if (!kind) return {};
      return { reach: REACH[kind]?.[tier] ?? REACH[kind].high, bands: BANDS[kind]?.[tier] ?? BANDS[kind].high };
    },
  });
}
