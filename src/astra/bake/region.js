// A region refined inside a coarser ground: a square tile on the plane
// tangent to the world at its centre, M x M cells, its rim held at the
// coarser ground and drained across, worn by the same stream power
// (erode.js) while each step lifts it back toward the coarser ground at
// long wavelengths, which are set back exactly at the end. So the region keeps the coarse bake's shapes (its ranges,
// its plateaus, its valleys' runs) and its rivers cut what the coarser
// texels could not hold: ridgelines, spurs, valleys that join downstream.
// The same tile refined again inside itself gives the next finer level.
//
// read(x, y, z) gives the coarser ground's height in metres at a unit
// direction (baked.js's sampler, or another region's reader). sea: the sea's
// level (-1e9 on a dry world, whose tile drains across its held rim alone).
// caprock(x, y, z) → 0..1: where the coarser bake's tablelands are (their
// caprock wears at strata.hard of the rock round it). strata: layered rock,
// { period, share, hard }: a hard bed `share` of every `period` metres of
// height wears at `hard` of the soft beds between, so a cut through them steps
// into cliffs and benches (canyon country). Both null for one rock.
import { createLandscape, step } from './erode.js'

function hash(i, j, s) {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ s
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

// The tile's frame: its centre c and two axes on the ground there.
export function frameAt(c) {
  const l = Math.sqrt(c[0] * c[0] + c[1] * c[1] + c[2] * c[2])
  const n = [c[0] / l, c[1] / l, c[2] / l]
  let e1 = [-n[2], 0, n[0]]
  let m = Math.sqrt(e1[0] * e1[0] + e1[2] * e1[2])
  if (m < 1e-9) { e1 = [1, 0, 0]; m = 1 }
  e1 = [e1[0] / m, 0, e1[2] / m]
  const e2 = [n[1] * e1[2] - n[2] * e1[1], n[2] * e1[0] - n[0] * e1[2], n[0] * e1[1] - n[1] * e1[0]]
  return { n, e1, e2 }
}

export function refineRegion(read, { centre, sizeM, M, radiusM, steps = 250, dt = 1e4, K = 6e-5, hold = 0.1, reach = 12, seed = 1, jitter = 0.45, rough = 0.3, sea = 0, caprock = null, strata = null }) {
  const { n: c, e1, e2 } = frameAt(centre)
  const cell = sizeM / M, n = M * M
  const pos = new Float64Array(n * 3), area = new Float64Array(n).fill((cell / radiusM) * (cell / radiusM))
  const nbr = new Int32Array(n * 8), count = new Uint8Array(n)
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    // Each cell's point moved by up to `jitter` of a cell (a hash, so the
    // same everywhere): on a regular lattice a river may only run in eight
    // directions and the land combs into parallel channels (the D8 grain);
    // on jittered points the steepest neighbour turns freely, as on the
    // random points of Cordonnier et al. 2016.
    const ji = i < 2 || j < 2 || i >= M - 2 || j >= M - 2 ? 0 : jitter
    const a = ((i + 0.5 + ji * (2 * hash(i, j, seed + 11) - 1)) / M - 0.5) * sizeM / radiusM
    const b = ((j + 0.5 + ji * (2 * hash(i, j, seed + 23) - 1)) / M - 0.5) * sizeM / radiusM
    const k = j * M + i
    const x = c[0] + a * e1[0] + b * e2[0], y = c[1] + a * e1[1] + b * e2[1], z = c[2] + a * e1[2] + b * e2[2]
    const l = Math.sqrt(x * x + y * y + z * z)
    pos[k * 3] = x / l; pos[k * 3 + 1] = y / l; pos[k * 3 + 2] = z / l
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue
      const ii = i + di, jj = j + dj
      if (ii >= 0 && jj >= 0 && ii < M && jj < M) nbr[k * 8 + count[k]++] = jj * M + ii
    }
  }
  const grid = { N: M, n, per: n, pos, area, nbr, count }
  const L = createLandscape(grid, radiusM)
  const coarse = new Float64Array(n)
  L.fixed = new Uint8Array(n)
  for (let k = 0; k < n; k++) {
    const i = k % M, j = (k / M) | 0
    coarse[k] = read(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2])
    // A cell's worth of roughness, so the first rivers have somewhere to start.
    L.h[k] = coarse[k] + (hash(i, j, seed) - 0.5) * rough * cell
    if (i < 2 || j < 2 || i >= M - 2 || j >= M - 2) { L.fixed[k] = 1; L.h[k] = coarse[k] }
  }
  const U = new Float64Array(n), want = blur(coarse, M, reach), got = new Float64Array(n)
  const cap = new Float64Array(n)
  if (caprock) for (let k = 0; k < n; k++) cap[k] = caprock(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2])
  if (caprock || strata) L.hard = new Float64Array(n).fill(1)
  for (let s = 0; s < steps; s++) {
    if (L.hard) for (let k = 0; k < n; k++) {
      let r = 1
      if (strata) {
        // where the texel stands in its bed: a hard bed is the top `share` of each period
        const p = L.h[k] / strata.period, f = p - Math.floor(p)
        if (f > 1 - strata.share) r = strata.hard
      }
      if (caprock) r *= 1 - (1 - (strata ? strata.hard : 0.25)) * cap[k]
      L.hard[k] = r
    }
    step(L, U, { K, dt, sea })
    // Lift back toward the coarser ground at long wavelengths only.
    got.set(L.h)
    const low = blur(got, M, reach)
    for (let k = 0; k < n; k++) if (!L.fixed[k]) L.h[k] += hold * (want[k] - low[k])
  }
  // Then the long wavelengths set back exactly: the tile is the coarser
  // ground's shape, at its height, plus the rivers' detail inside it.
  got.set(L.h)
  const low = blur(got, M, reach)
  for (let k = 0; k < n; k++) if (!L.fixed[k]) L.h[k] += want[k] - low[k]
  return { M, sizeM, cell, frame: { c, e1, e2 }, radiusM, h: L.h, A: L.A, coarse }
}

// A box blur of radius r cells, twice across and twice down (near a
// Gaussian), clamped at the tile's edge.
function blur(src, M, r) {
  let a = Float64Array.from(src), b = new Float64Array(src.length)
  for (let pass = 0; pass < 2; pass++) for (const across of [true, false]) {
    for (let line = 0; line < M; line++) {
      let sum = 0
      const at = t => { const q = t < 0 ? 0 : t >= M ? M - 1 : t; return across ? a[line * M + q] : a[q * M + line] }
      for (let t = -r; t <= r; t++) sum += at(t)
      for (let t = 0; t < M; t++) {
        if (across) b[line * M + t] = sum / (2 * r + 1); else b[t * M + line] = sum / (2 * r + 1)
        sum += at(t + r + 1) - at(t - r)
      }
    }
    const tmp = a; a = b; b = tmp
  }
  return a
}

// The region's ground at a direction: the cubic B-spline over its cells (as
// baked.js reads a bake: no facet a cell wide), clamped at its rim, for
// refining the next tile inside it.
export function regionReader(R) {
  const { M, sizeM, radiusM, h, frame: { c, e1, e2 } } = R
  const wts = (t, w) => {
    const s = 1 - t
    w[0] = s * s * s / 6; w[1] = (3 * t * t * t - 6 * t * t + 4) / 6
    w[2] = (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6; w[3] = t * t * t / 6
  }
  const wu = [0, 0, 0, 0], wv = [0, 0, 0, 0]
  const at = (i, j) => h[(j < 0 ? 0 : j >= M ? M - 1 : j) * M + (i < 0 ? 0 : i >= M ? M - 1 : i)]
  return (x, y, z) => {
    const d = x * c[0] + y * c[1] + z * c[2]
    const u = ((x * e1[0] + y * e1[1] + z * e1[2]) / d) * radiusM / sizeM + 0.5
    const v = ((x * e2[0] + y * e2[1] + z * e2[2]) / d) * radiusM / sizeM + 0.5
    const fx = u * M - 0.5, fy = v * M - 0.5
    const i = Math.floor(fx), j = Math.floor(fy)
    wts(fx - i, wu); wts(fy - j, wv)
    let sum = 0
    for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) sum += wu[a] * wv[b] * at(i - 1 + a, j - 1 + b)
    return sum
  }
}
