// Where every tree and shrub stands, on planet-fixed cells: the same plants in
// a cell for every player and at every level. A level changes only how far it
// draws them and as what (a mesh, an impostor, the crowns' colour in the ground
// past a couple of kilometres), never which plants there are.
//
//   plantsInCell(fieldsFn, cell, seed) → [{kind, dir, height, crown, yaw, rank, id}]
//     fieldsFn: fields.js's (dir, footprint, out) → the life fields
//     cell: {key: [face, i, j] (integers, unique on the planet), dirAt(u, v, out) → the
//       unit direction at (u, v) ∈ [0, 1]² across the cell, sizeM: its side in metres}
//     the engine hands its own cubeface.js cells; any planet-fixed lattice works.
//   KINDS: what each kind is (tree or not), for the drawing to choose its models.
//
// For the engine's plant pass (src/astra/planet/, the engine lead's DECISION on #3001,
// 7778014737), a lattice cell's plants as typed arrays a worker moves:
//   plantLevel(R, metres = 8) → the lattice level whose spacing is nearest (named by spacing)
//   scatterCell(world, life, face, L, X, Y, seat) → {count, centre: Float64Array(3) (metres from the
//     planet's centre, on the ground), positions: Float32Array(3·count) (each plant's foot less the
//     centre, seated on lattice.js's groundAt), species: Uint8Array (index into KIND_NAMES),
//     scale (height, m), crown (radius, m), yaw, rank: Float32Array, id: Uint32Array}
//     world: the engine's {R, heightFn, seed}; life: fields.js's lifeFields for it; seat(dir) → metres
//     over the datum where a foot stands (lattice.js's groundAt unless the engine hands its cached ground)
//   A plant: kind; dir (unit, on the planet: its foot); height and crown (radius) in metres;
//   yaw (0…1 of a turn); rank (0…1, a stable order to thin by, or to fade in by);
//   id (a 32-bit integer, the plant's own seed for its model, its lean, its colour).
//
// Density: a cell stands round(stems a hectare × its area × the cover here ÷ the stand's
// share) trees, so stands hold their forest's stems and clearings none; each in a slot of
// a 4 × 4 grid jittered within its slot (stratified), so trees never pile up. Crowns are
// sized so that crowns at this density cover the canopy (with the overlap real crowns have).
// Only + − × ÷ and sqrt and integer hashes: deterministic as the fields are.

import { BIOMES } from './biomefield.js';
import { W_KEYS } from './fields.js';
import { groundAt, latticeDir, spacing } from '../planet/lattice.js';

const { floor, max, min, sqrt } = Math;

export const KINDS = Object.freeze({
  conifer: { tree: true }, broadleaf: { tree: true }, tropical: { tree: true }, acacia: { tree: true },
  shrub: { tree: false }, dwarfShrub: { tree: false },
});

// The tree kinds each biome grows, as shares (needles, broad leaves, tropical, acacia).
const TREES = {
  boreal: [0.88, 0.12, 0, 0], temperate: [0.28, 0.72, 0, 0], rainforest: [0, 0.1, 0.9, 0],
  savanna: [0, 0.1, 0, 0.9], wetland: [0.35, 0.65, 0, 0], grassland: [0.2, 0.6, 0, 0.2],
  tundra: [1, 0, 0, 0], alpine: [1, 0, 0, 0], desert: [0, 0, 0, 1], ice: [1, 0, 0, 0],
};
const TREE_KINDS = ['conifer', 'broadleaf', 'tropical', 'acacia'];
export const KIND_NAMES = Object.freeze(Object.keys(KINDS));
// A crown's width to its height by kind, for shrubs only (a tree's crown comes from its stand).
const SLOTS = 4;

function mix(a, b, c, d) {
  let h = Math.imul(a ^ 0x2545f491, 0x9e3779b1) ^ Math.imul(b, 0x85ebca77) ^ Math.imul(c, 0xc2b2ae3d) ^ Math.imul(d, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return (h ^ (h >>> 16)) >>> 0;
}
const unit = (h) => h / 4294967296;

const fields = {}, at = [0, 0, 0];

export function plantsInCell(fieldsFn, cell, seed) {
  const [f, i, j] = cell.key, s = seed | 0, size = cell.sizeM;
  cell.dirAt(0.5, 0.5, at);
  fieldsFn(at, size, fields);
  const out = [];
  if (fields.canopyMean <= 0 && fields.shrub <= 0) return out;
  const area = size * size;
  // The biome a tree is drawn from, by its weights, and the stand's crown radius.
  const stems = fields.stems, mean = fields.canopyMean;
  const crown = stems > 0 && mean > 0 ? 1.12 * sqrt(mean * 1e4 / (3.141592653589793 * stems)) : 0;
  const local = mean > 0 ? fields.canopy / mean : 0;
  const expect = stems * area / 1e4 * local;
  const shrubs = fields.shrub * area / 9; // a shrub's crown about 1.7 m across
  const h0 = mix(f, i, j, s);
  const nTrees = floor(expect) + (unit(h0) < expect - floor(expect) ? 1 : 0);
  const nShrubs = floor(shrubs) + (unit(mix(h0, 7, f, s)) < shrubs - floor(shrubs) ? 1 : 0);
  const total = min(SLOTS * SLOTS, nTrees + nShrubs);
  // A shuffled order of the cell's slots, so the plants spread over it.
  const order = [];
  for (let k = 0; k < SLOTS * SLOTS; k++) order.push(k);
  for (let k = SLOTS * SLOTS - 1; k > 0; k--) { const r = mix(h0, k, 31, s) % (k + 1), t = order[k]; order[k] = order[r]; order[r] = t; }
  for (let n = 0; n < total; n++) {
    const id = mix(h0, n, 101, s);
    const slot = order[n], su = slot % SLOTS, sv = floor(slot / SLOTS);
    const u = (su + 0.1 + 0.8 * unit(mix(id, 1, 0, 0))) / SLOTS, v = (sv + 0.1 + 0.8 * unit(mix(id, 2, 0, 0))) / SLOTS;
    const dir = cell.dirAt(u, v, [0, 0, 0]);
    const isTree = n < nTrees;
    let kind, height, r;
    if (isTree) {
      // a biome by its weights, then a kind by that biome's shares
      let pick = unit(mix(id, 3, 0, 0)), biome = 'temperate';
      for (let b = 0; b < BIOMES.length; b++) { pick -= fields[W_KEYS[b]]; if (pick < 0) { biome = BIOMES[b]; break; } }
      let q = unit(mix(id, 4, 0, 0)), k = 0;
      const shares = TREES[biome];
      while (k < 3 && q >= shares[k]) { q -= shares[k]; k++; }
      kind = TREE_KINDS[k];
      // heights from 55 % to 115 % of the stand's, shorter at its edge
      height = fields.treeHeight * (0.55 + 0.6 * unit(mix(id, 5, 0, 0))) * (1 - 0.25 * fields.edge);
      r = crown * (0.8 + 0.4 * unit(mix(id, 6, 0, 0))) * (kind === 'conifer' ? 0.75 : 1);
    } else {
      kind = fields.w_tundra + fields.w_alpine > 0.5 ? 'dwarfShrub' : 'shrub';
      height = kind === 'dwarfShrub' ? 0.25 + 0.35 * unit(mix(id, 5, 0, 0)) : 0.6 + 1.6 * unit(mix(id, 5, 0, 0));
      r = height * (0.5 + 0.3 * unit(mix(id, 6, 0, 0)));
    }
    out.push({ kind, dir, height, crown: max(0.2, r), yaw: unit(mix(id, 8, 0, 0)), rank: unit(mix(id, 9, 0, 0)), id });
  }
  return out;
}

export function plantLevel(R, metres = 8) {
  let L = 0;
  while (spacing(R, L + 1) > metres || metres - spacing(R, L + 1) < spacing(R, L) - metres) L++;
  return L;
}

export function scatterCell(world, life, face, L, X, Y, seat = (dir) => groundAt(world, dir)) {
  const R = world.R;
  const cell = {
    key: [face, X, Y],
    dirAt: (u, v, out = [0, 0, 0]) => latticeDir(face, L, X + u, Y + v, out),
    sizeM: spacing(R, L),
  };
  const plants = plantsInCell(life.fieldsFn, cell, world.seed);
  const d = latticeDir(face, L, X + 0.5, Y + 0.5), rc = R + seat(d);
  const centre = Float64Array.of(d[0] * rc, d[1] * rc, d[2] * rc), n = plants.length;
  const positions = new Float32Array(3 * n), species = new Uint8Array(n), scale = new Float32Array(n);
  const crown = new Float32Array(n), yaw = new Float32Array(n), rank = new Float32Array(n), id = new Uint32Array(n);
  for (let k = 0; k < n; k++) {
    const p = plants[k], r = R + seat(p.dir);
    positions[3 * k] = p.dir[0] * r - centre[0];
    positions[3 * k + 1] = p.dir[1] * r - centre[1];
    positions[3 * k + 2] = p.dir[2] * r - centre[2];
    species[k] = KIND_NAMES.indexOf(p.kind); scale[k] = p.height; crown[k] = p.crown;
    yaw[k] = p.yaw; rank[k] = p.rank; id[k] = p.id;
  }
  return { count: n, centre, positions, species, scale, crown, yaw, rank, id };
}
