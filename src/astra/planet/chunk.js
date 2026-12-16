// One chunk of the planet's ground: node (face, L, i, j) of the quadtree,
// (N + 1)² vertices of level L's lattice (./lattice.js), made in a worker and
// drawn as is (docs/superpowers/specs/2026-12-16-astra-planet-engine-
// design.md, section 2).
//
// Each vertex carries two places:
//   P, its own: the level-L lattice point at its height;
//   T, its morph target: the parent level's surface there. An even vertex
//     (both lattice numbers even) is a parent point, so T is the parent's own
//     sample; a vertex odd in one number sits midway along a parent cell's
//     side, and one odd in both midway along the parent cell's cut (X, Y) to
//     (X+2, Y+2), so T is the midpoint of the two parent points there.
// Drawn at P + k·(T − P), k from the distance from the eye to T (morphK):
// at k = 1 a chunk is exactly its parent's triangles, so it meets a coarser
// neighbour with no crack and is swapped for its parent with no pop.
//
// Both are written relative to the chunk's centre (its middle lattice
// point, kept in float64) as float32: a chunk on a 6,000 km
// world near the eye is a few metres across, so its float32 numbers are good
// to a micrometre; the centre less the eye is made in float64 each frame
// (./origin.js). Normals come from the lattice's neighbours, one ring past
// the chunk's edge (over a face's edge the face's own coordinates run on past
// ±1: the same ground, a hair differently spaced).
//
// Pure: runs in Node and in a worker.
//
//   buildChunk(world, face, L, i, j) → { key, face, level, i, j, centre: [x, y, z] (metres, float64),
//     position, target, normal, targetNormal (Float32Array, (N+1)²·3; position and target from the centre),
//     hmin, hmax (metres), boxMin, boxMax ([x, y, z] float64: every P and T inside), samples,
//     (each array is the (N+1)² grid, then RIM skirt vertices: ./mesh.js's gridIndex draws both),
//     tileOrigin: the centre modulo TILE metres, made in float64 (the ground's grain is anchored to the planet by it:
//     the ground layers' tilePosition = tileOrigin + the vertex, exact to microns, every material's period dividing TILE) }
//   TILE → 4096 metres
//   morphK(d, range, mu) → 0…1: how far a vertex at d metres from the eye is morphed, in a level whose
//     range is `range` (morphing over its last 1 − mu)
//   drawnVertex(chunk, index, eye, range, mu, out) → out [x, y, z]: where a vertex is drawn, in float64
//     from the chunk's own float32 numbers (the vertex shader's twin)

import { nodeKey } from './cubeface.js';
import { N, pointAt, spacing } from './lattice.js';

export const VERTS = N + 1;
// the skirt: one vertex under each of the chunk's 4N edge vertices, after the grid's (N+1)², hung SKIRT cells
// down along the radial. It fills the hairline a rasterizer leaves where two chunks' float32 edges meet
// (seen as single sky pixels on the GPU, 16 Dec); it lies under the ground, so it is seen only through such a crack
export const SKIRT = 0.5;
export const RIM = 4 * N;
// the edge, walked once round counter-clockwise from (0, 0): (x, y) of rim vertex k
export function rimAt(k) {
  if (k < N) return [k, 0];
  if (k < 2 * N) return [N, k - N];
  if (k < 3 * N) return [3 * N - k, N];
  return [0, 4 * N - k];
}
export const TILE = 4096;
const wrap = (x) => x - TILE * Math.floor(x / TILE);

export function morphK(d, range, mu) {
  if (!(range < Infinity)) return 0;
  const k = (d - mu * range) / ((1 - mu) * range);
  return k <= 0 ? 0 : k >= 1 ? 1 : k;
}

// level L's lattice over the node and one point past each edge, as float64
// positions (metres from the planet's centre) and heights
function grid(world, face, L, X0, n) {
  const w = n + 3;
  const pos = new Float64Array(w * w * 3), h = new Float64Array(w * w);
  const p = [0, 0, 0];
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
    const o = y * w + x;
    h[o] = pointAt(world, face, L, X0[0] + x - 1, X0[1] + y - 1, p);
    pos[o * 3] = p[0]; pos[o * 3 + 1] = p[1]; pos[o * 3 + 2] = p[2];
  }
  return { pos, h, w };
}

// the outward normal at grid point (x, y) from its four neighbours
function normalAt(g, x, y, out, o) {
  const { pos, w } = g;
  const r = ((y + 1) * w + x + 2) * 3, l = ((y + 1) * w + x) * 3;
  const u = ((y + 2) * w + x + 1) * 3, d = (y * w + x + 1) * 3;
  const ax = pos[r] - pos[l], ay = pos[r + 1] - pos[l + 1], az = pos[r + 2] - pos[l + 2];
  const bx = pos[u] - pos[d], by = pos[u + 1] - pos[d + 1], bz = pos[u + 2] - pos[d + 2];
  const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
  const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
  out[o] = nx / len; out[o + 1] = ny / len; out[o + 2] = nz / len;
}

export function buildChunk(world, face, L, i, j) {
  const fine = grid(world, face, L, [i * N, j * N], N);
  const half = N / 2;
  const coarse = L > 0 ? grid(world, face, L - 1, [i * half, j * half], half) : null;
  // the centre: the node's middle lattice point, at its height, so the
  // float32 numbers about it are as small as the chunk
  const mid = ((half + 1) * fine.w + half + 1) * 3;
  const centre = [fine.pos[mid], fine.pos[mid + 1], fine.pos[mid + 2]];

  const count = VERTS * VERTS + RIM;
  const position = new Float32Array(count * 3), target = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3), targetNormal = new Float32Array(count * 3);
  const P = [0, 0, 0], T = [0, 0, 0];
  const boxMin = [Infinity, Infinity, Infinity], boxMax = [-Infinity, -Infinity, -Infinity];
  let hmin = Infinity, hmax = -Infinity;
  const cn = new Float64Array(6);
  const coarseAt = (cx, cy, o) => { const q = ((cy + 1) * coarse.w + cx + 1) * 3; T[0] += coarse.pos[q]; T[1] += coarse.pos[q + 1]; T[2] += coarse.pos[q + 2]; normalAt(coarse, cx, cy, cn, o); };

  for (let y = 0; y < VERTS; y++) for (let x = 0; x < VERTS; x++) {
    const v = y * VERTS + x, o = v * 3, q = ((y + 1) * fine.w + x + 1) * 3;
    P[0] = fine.pos[q]; P[1] = fine.pos[q + 1]; P[2] = fine.pos[q + 2];
    const hP = fine.h[(y + 1) * fine.w + x + 1];
    hmin = Math.min(hmin, hP); hmax = Math.max(hmax, hP);
    normalAt(fine, x, y, normal, o);
    if (!coarse) {
      T[0] = P[0]; T[1] = P[1]; T[2] = P[2];
      targetNormal[o] = normal[o]; targetNormal[o + 1] = normal[o + 1]; targetNormal[o + 2] = normal[o + 2];
    } else {
      // (x, y) and the chunk's first point share parity (i·N is even)
      const ox = x & 1, oy = y & 1, cx = x >> 1, cy = y >> 1;
      T[0] = T[1] = T[2] = 0;
      if (!ox && !oy) coarseAt(cx, cy, 0);
      else {
        // the two parent points it sits between: along a side, or along the cell's cut
        coarseAt(cx, cy, 0);
        coarseAt(cx + ox, cy + oy, 3);
        T[0] /= 2; T[1] /= 2; T[2] /= 2;
        cn[0] += cn[3]; cn[1] += cn[4]; cn[2] += cn[5];
      }
      const l = Math.sqrt(cn[0] * cn[0] + cn[1] * cn[1] + cn[2] * cn[2]);
      targetNormal[o] = cn[0] / l; targetNormal[o + 1] = cn[1] / l; targetNormal[o + 2] = cn[2] / l;
      const rT = Math.sqrt(T[0] * T[0] + T[1] * T[1] + T[2] * T[2]) - world.R;
      hmin = Math.min(hmin, rT); hmax = Math.max(hmax, rT);
    }
    for (let a = 0; a < 3; a++) {
      position[o + a] = P[a] - centre[a];
      target[o + a] = T[a] - centre[a];
      boxMin[a] = Math.min(boxMin[a], P[a], T[a]);
      boxMax[a] = Math.max(boxMax[a], P[a], T[a]);
    }
  }
  // the skirt, under the rim, morphing as its rim vertex does
  const drop = SKIRT * spacing(world.R, L);
  for (let k = 0; k < RIM; k++) {
    const [x, y] = rimAt(k);
    const from = (y * VERTS + x) * 3, o = (VERTS * VERTS + k) * 3;
    for (const [src, dst] of [[position, position], [target, target]]) {
      const px = centre[0] + src[from], py = centre[1] + src[from + 1], pz = centre[2] + src[from + 2];
      const l = Math.sqrt(px * px + py * py + pz * pz), f = (l - drop) / l;
      dst[o] = px * f - centre[0]; dst[o + 1] = py * f - centre[1]; dst[o + 2] = pz * f - centre[2];
      boxMin[0] = Math.min(boxMin[0], px * f); boxMin[1] = Math.min(boxMin[1], py * f); boxMin[2] = Math.min(boxMin[2], pz * f);
      boxMax[0] = Math.max(boxMax[0], px * f); boxMax[1] = Math.max(boxMax[1], py * f); boxMax[2] = Math.max(boxMax[2], pz * f);
    }
    for (let a = 0; a < 3; a++) { normal[o + a] = normal[from + a]; targetNormal[o + a] = targetNormal[from + a]; }
  }
  return {
    key: nodeKey(face, L, i, j), face, level: L, i, j, centre,
    position, target, normal, targetNormal, hmin, hmax, boxMin, boxMax,
    samples: fine.w * fine.w + (coarse ? coarse.w * coarse.w : 0),
    tileOrigin: [wrap(centre[0]), wrap(centre[1]), wrap(centre[2])],
  };
}

export function drawnVertex(chunk, index, eye, range, mu, out = [0, 0, 0]) {
  const o = index * 3, c = chunk.centre;
  const tx = c[0] + chunk.target[o], ty = c[1] + chunk.target[o + 1], tz = c[2] + chunk.target[o + 2];
  const k = morphK(Math.hypot(tx - eye[0], ty - eye[1], tz - eye[2]), range, mu);
  for (let a = 0; a < 3; a++) {
    const p = chunk.position[o + a], t = chunk.target[o + a];
    out[a] = c[a] + p + k * (t - p);
  }
  return out;
}
