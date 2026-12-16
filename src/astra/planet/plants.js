// The new engine's plant pass, its pure part (the DECISION, #3001 7778014737;
// docs/superpowers/specs/2026-12-16-astra-planet-engine-design.md, section 7):
// which blocks of plants to have, and a block's plants gathered from the
// climate lane's scatter (src/astra/climate/scatter.js's scatterCell), handed
// in, so the engine imports nothing of another lane's.
//
// A plant cell is a cell of the lattice's plant level (the level nearest 8 m,
// the scatter's plantLevel). A block is the quadtree node at that level: its
// N × N lattice cells, the plant cells, are made in one worker job (as a
// ground chunk of that level is), each plant's foot
// re-based from its cell's centre to the block's (in float64, then float32),
// so a block's instances are drawn about one float64 centre, as a chunk's
// vertices are (./origin.js). Blocks are kept to the ring the plants are
// drawn in, culled by the view and the horizon as the ground is.
//
// Pure: runs in Node and in a worker.
//
//   plantBlocks({ eye, R, level, reach, planes, horizon, slack }) → [{ face, level, i, j, distance }], nearest first:
//     the nodes at `level` (the plant level) with any part within `reach` metres of the eye (slack: metres of
//     relief a node's box allows)
//   gatherBlock(scatter, face, level, i, j) → { key, centre: [x, y, z] float64, count, positions (Float32Array,
//     each foot less the centre), species, scale, crown, yaw, rank, id }: the block's cells, scattered and joined
//     scatter(face, L, X, Y) → scatterCell's answer for one plant cell (its world and life already bound)

import { dirOf, nodeKey } from './cubeface.js';
import { N, latticeDir } from './lattice.js';
import { boxDistance } from './select.js';

// a node's box: its corners, edge middles and middle at R ± slack (slack: the world's relief, generous)
function nodeBox(face, L, i, j, R, slack) {
  const m = 2 ** L, min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity], d = [0, 0, 0];
  // the sphere bulges between the nine points: a node spans at most about 1.2·(π/2)/2^L radians a side
  const theta = (1.2 * Math.PI) / 2 / m;
  slack += (R * theta * theta) / 2;
  for (let v = 0; v <= 2; v++) for (let u = 0; u <= 2; u++) {
    dirOf(face, (2 * i + u - m) / m, (2 * j + v - m) / m, d);
    for (const r of [R - slack, R + slack]) for (let a = 0; a < 3; a++) {
      min[a] = Math.min(min[a], d[a] * r);
      max[a] = Math.max(max[a], d[a] * r);
    }
  }
  return { min, max };
}

const outside = (min, max, planes) => planes?.some(([nx, ny, nz, dd]) => nx * (nx >= 0 ? max[0] : min[0]) + ny * (ny >= 0 ? max[1] : min[1]) + nz * (nz >= 0 ? max[2] : min[2]) + dd < 0);

export function plantBlocks({ eye, R, level, reach, planes = null, horizon = 0, slack = 20e3 }) {
  const out = [];
  const e2 = eye[0] * eye[0] + eye[1] * eye[1] + eye[2] * eye[2];
  const over = horizon && e2 > horizon * horizon ? Math.sqrt(e2 - horizon * horizon) : Infinity;
  const visit = (face, L, i, j) => {
    const { min, max } = nodeBox(face, L, i, j, R, slack);
    const dist = boxDistance(min, max, eye);
    if (dist > reach || outside(min, max, planes)) return;
    if (dist > over + reach) return;
    if (L === level) { out.push({ face, level: L, i, j, distance: dist }); return; }
    for (let q = 0; q < 4; q++) visit(face, L + 1, 2 * i + (q & 1), 2 * j + (q >> 1));
  };
  for (let f = 0; f < 6; f++) visit(f, 0, 0, 0);
  return out.sort((a, b) => a.distance - b.distance);
}

export function gatherBlock(scatter, face, level, i, j) {
  const cells = [];
  let count = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const c = scatter(face, level, i * N + x, j * N + y);
    if (c.count) { cells.push(c); count += c.count; }
  }
  // the block's centre: its middle lattice point's direction, at the first plant cell's height
  const mid = latticeDir(face, level, i * N + N / 2, j * N + N / 2);
  const R = cells.length ? Math.hypot(...cells[0].centre) : 0;
  const centre = [mid[0] * R, mid[1] * R, mid[2] * R];
  const positions = new Float32Array(count * 3), species = new Uint8Array(count);
  const scale = new Float32Array(count), crown = new Float32Array(count), yaw = new Float32Array(count), rank = new Float32Array(count);
  const id = new Uint32Array(count);
  let o = 0;
  for (const c of cells) {
    for (let p = 0; p < c.count; p++, o++) {
      for (let a = 0; a < 3; a++) positions[o * 3 + a] = c.centre[a] - centre[a] + c.positions[p * 3 + a];
      species[o] = c.species[p]; scale[o] = c.scale[p]; crown[o] = c.crown[p]; yaw[o] = c.yaw[p]; rank[o] = c.rank[p]; id[o] = c.id[p];
    }
  }
  return { key: nodeKey(face, level, i, j), face, level, i, j, centre, count, positions, species, scale, crown, yaw, rank, id };
}
