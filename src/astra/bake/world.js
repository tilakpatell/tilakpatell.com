// A world baked: its plates' boundaries lift it (tectonics.js) while its
// rivers wear it (erode.js), for a span of geological time, on the grid of N
// texels a face (grid.js). Heights are metres from the sea's level.
//
// The run is STEPS steps of DT years (30 million years by default): young
// belts are lifted all the while and stand high and sharp; old ones are
// lifted for the first part only (tectonics.js's phase) and are worn low and
// round by the end. The erodibility K sets how high a belt stands for its
// lift (a peak stands near the lift over K, as the stream-power law has it).
// A continent floats: thick light crust stands high on the mantle, and as its
// surface is worn the crust under it rises again (isostasy). The bake gives
// back ISOSTASY of what the rivers took from the continents each step, spread
// over the neighbours (the crust bends, it does not rise texel by texel), so
// worn belts keep their roots and stand for a long time as old ranges; and
// lifts low continental ground toward its freeboard, FREEBOARD metres, over
// REBOUND years, so plains stand a few hundred metres up.
import { createGrid } from './grid.js'
import { tectonicsOf } from './tectonics.js'
import { createLandscape, step, settle } from './erode.js'
import { sampler } from './baked.js'

// The baker's version: part of every bake's key. Any change that moves a
// single byte of any world's bake raises it (world.test.js pins the hash).
export const BAKER_VERSION = 1
export const STEPS = 300
export const DT = 1e5
export const K = 5e-7
export const FREEBOARD = 650
export const REBOUND = 8e6
export const ISOSTASY = 0.5
export const CAPROCK = 0.25
// A range can stand only so high before its own weight spreads it (the
// crust's strength: Everest's 8.8 km is near the limit): lift fades from
// COLLAPSE[0] to nothing at COLLAPSE[1], and a belt widens into a plateau.
export const COLLAPSE = [4500, 9000]

// Coarse to fine: the whole run on a grid of at most COARSE a face, then each
// finer grid (twice the last) starts from the coarser ground read smoothly
// (baked.js's sampler) and runs REFINE more steps at the end of the run,
// lifted by its own plates read finer, so its rivers cut the valleys the
// coarser texels could not hold (Cordonnier et al. 2016 refine the same way).
export const COARSE = 128
// Stream power's relief grows with the grid's resolution at a fixed K (a
// texel's channel head is steeper the smaller the texel): measured on Pelara
// at K 5e-7, the land's 90th-percentile height was 1,224 m at 128 a face,
// 1,635 m at 256 and 2,153 m at 512, about 1.33 times a doubling. So each
// level's K is K times (N/512)^(1/4) (two square roots, nothing an engine may
// round its own way), holding every level to 512's hypsometry.
export const kOf = (k, N) => k * Math.sqrt(Math.sqrt(N / 512))
export const REFINE = 30
export const REFINE_K = 0.3

// preset: a world's hand-set preset (src/astra/presets/), or null. A dry
// world (preset.sea.none) has no sea: its old basins are the base level every
// wash drains to (held, not worn: they fill rather than cut), and after the
// run their floors are told apart: a chott (salt flat) where washes come in,
// sand (a Dune Sea's floor, its depth growing from the basin's edge) where the
// basin is broad and far from them. Its tablelands are held at their height
// while their rims wear back. preset.erosion.K replaces K.
export function bakeWorld(world, { N = 256, steps = STEPS, refine = REFINE, coarse = COARSE, dt = DT, K: kIn = K, refineK = REFINE_K, preset = null } = {}) {
  const k = preset && preset.erosion && preset.erosion.K != null ? preset.erosion.K : kIn
  let size = N
  while (size > coarse) size >>= 1
  let grid = createGrid(size), T = tectonicsOf(grid, world, preset)
  let L = createLandscape(grid, world.radiusKm * 1000)
  L.h.set(T.h0)
  run(L, T, grid, 0, 1, steps, dt, kOf(k, size))
  while (size < N) {
    const read = sampler(size, Float32Array.from(L.h))
    size <<= 1
    grid = createGrid(size); T = tectonicsOf(grid, world, preset)
    L = createLandscape(grid, world.radiusKm * 1000)
    for (let i = 0; i < grid.n; i++) L.h[i] = read(grid.pos[i * 3], grid.pos[i * 3 + 1], grid.pos[i * 3 + 2])
    run(L, T, grid, 1 - refine / steps, 1, refine, dt, kOf(k, size) * refineK)
  }
  const sea = T.dry ? -1e9 : 0
  const lake = settle(L, sea)
  const out = { world, grid, tectonics: T, h: L.h, A: L.A, rec: L.rec, lake }
  if (T.dry) Object.assign(out, basinFloors(grid, T, L))
  return out
}

// Steps from the share `from` of the run to `to`, each dt years.
function run(L, T, grid, from, to, steps, dt, k) {
  const { n, nbr, count } = grid
  const sea = T.dry ? -1e9 : 0
  if (T.dry) { L.fixed = new Uint8Array(n); for (let i = 0; i < n; i++) if (T.crust[i] === 0) L.fixed[i] = 1 }
  // A tableland's caprock wears at CAPROCK of the rock round it: its top
  // stays flat and its rim, the softer beds under it, retreats as a cliff.
  if (T.plateau && T.plateau.includes(1)) { L.hard = new Float64Array(n).fill(1); for (let i = 0; i < n; i++) if (T.plateau[i]) L.hard[i] = CAPROCK }
  const U = new Float64Array(n), took = new Float64Array(n), spread = new Float64Array(n)
  for (let s = 0; s < steps; s++) {
    const t = from + (to - from) * s / steps
    for (let i = 0; i < n; i++) {
      U[i] = T.U[i] + (t < T.until[i] ? T.Uold[i] : 0)
      const c = (L.h[i] - COLLAPSE[0]) / (COLLAPSE[1] - COLLAPSE[0])
      if (U[i] > 0 && c > 0) U[i] *= c >= 1 ? 0 : 1 - c * c * (3 - 2 * c)
      if (T.crust[i] === 1 && L.h[i] > 0 && L.h[i] < FREEBOARD) U[i] += (FREEBOARD - L.h[i]) / REBOUND
      // A tableland is lifted toward its height and no further (no belt and
      // no rebound raises it past it): its top stays flat while the rivers
      // cut its rims.
      if (T.plateau && T.plateau[i]) U[i] = L.h[i] < T.top[i] ? 2 * (T.top[i] - L.h[i]) / REBOUND : 0    }
    for (let i = 0; i < n; i++) took[i] = L.h[i] + U[i] * dt
    step(L, U, { K: k, dt, sea })
    for (let i = 0; i < n; i++) took[i] = T.crust[i] === 1 && L.h[i] > sea && took[i] > L.h[i] ? took[i] - L.h[i] : 0
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n; i++) {
        let sum = took[i], c = 1
        for (let t = 0; t < count[i]; t++) { sum += took[nbr[i * 8 + t]]; c++ }
        spread[i] = sum / c
      }
      took.set(spread)
    }
    for (let i = 0; i < n; i++) if (T.crust[i] === 1 && L.h[i] < COLLAPSE[1] && !(T.plateau && T.plateau[i])) L.h[i] += ISOSTASY * took[i]
  }
}

// A bake's heights as one 32-bit FNV-1a hash of their float64 bits: two
// machines that baked the same world agree on it to the bit.
export function bakeHash(h) {
  const u = new Uint32Array(Float64Array.from(h).buffer)
  let x = 2166136261
  for (let i = 0; i < u.length; i++) x = Math.imul(x ^ u[i], 16777619)
  return (x >>> 0).toString(16).padStart(8, '0')
}

// A dry world's basin floors, told apart after the run: how far each floor
// texel lies from the basin's edge, which take washes in (inlets), a chott
// next to an inlet that drains more than CHOTT_CELLS texels, and sand
// elsewhere, its depth (0..1 of SAND_M) growing over SAND_KM from the edge.
export const CHOTT_CELLS = 8
export const SAND_M = 200
export const SAND_KM = 300
function basinFloors(grid, T, L) {
  const { n, nbr, count } = grid
  const floor = T.crust, inflow = new Float64Array(n)
  for (let i = 0; i < n; i++) if (floor[i] === 1 && L.rec[i] !== i && floor[L.rec[i]] === 0) inflow[L.rec[i]] += L.A[i]
  const walk = (seed) => {
    const hops = new Int32Array(n).fill(-1), queue = new Int32Array(n)
    let head = 0, tail = 0
    for (let i = 0; i < n; i++) if (floor[i] === 0 && seed(i)) { hops[i] = 0; queue[tail++] = i }
    while (head < tail) {
      const c = queue[head++]
      for (let t = 0; t < count[c]; t++) { const q = nbr[c * 8 + t]; if (floor[q] === 0 && hops[q] < 0) { hops[q] = hops[c] + 1; queue[tail++] = q } }
    }
    return hops
  }
  const edge = walk(i => { for (let t = 0; t < count[i]; t++) if (floor[nbr[i * 8 + t]] === 1) return true; return false })
  let cell = 0
  for (let i = 0; i < n; i++) cell += L.cell[i]
  cell /= n
  const inlet = walk(i => inflow[i] > CHOTT_CELLS * cell)
  const texelKm = L.radiusM * 1.5707963267948966 / grid.N / 1000
  const chott = new Float32Array(n), sand = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    if (floor[i] !== 0) continue
    if (inlet[i] >= 0 && inlet[i] <= 1) chott[i] = 1
    else sand[i] = Math.min(1, (edge[i] < 0 ? SAND_KM : edge[i] * texelKm) / SAND_KM)
  }
  return { chott, sand, inflow }
}
