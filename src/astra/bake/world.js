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

export const STEPS = 300
export const DT = 1e5
export const K = 5e-7
export const FREEBOARD = 650
export const REBOUND = 8e6
export const ISOSTASY = 0.5
// A range can stand only so high before its own weight spreads it (the
// crust's strength: Everest's 8.8 km is near the limit): lift fades from
// COLLAPSE[0] to nothing at COLLAPSE[1], and a belt widens into a plateau.
export const COLLAPSE = [4500, 9000]

export function bakeWorld(world, { N = 256, steps = STEPS, dt = DT, K: k = K, grid = createGrid(N) } = {}) {
  const T = tectonicsOf(grid, world)
  const L = createLandscape(grid, world.radiusKm * 1000)
  L.h.set(T.h0)
  const U = new Float64Array(grid.n), took = new Float64Array(grid.n), spread = new Float64Array(grid.n)
  const { n, nbr, count } = grid
  for (let s = 0; s < steps; s++) {
    const t = s / steps
    for (let i = 0; i < grid.n; i++) {
      U[i] = T.U[i] + (t < T.until[i] ? T.Uold[i] : 0)
      const c = (L.h[i] - COLLAPSE[0]) / (COLLAPSE[1] - COLLAPSE[0])
      if (U[i] > 0 && c > 0) U[i] *= c >= 1 ? 0 : 1 - c * c * (3 - 2 * c)
      if (T.crust[i] === 1 && L.h[i] > 0 && L.h[i] < FREEBOARD) U[i] += (FREEBOARD - L.h[i]) / REBOUND
    }
    for (let i = 0; i < n; i++) took[i] = L.h[i] + U[i] * dt
    step(L, U, { K: k, dt, sea: 0 })
    for (let i = 0; i < n; i++) took[i] = T.crust[i] === 1 && L.h[i] > 0 && took[i] > L.h[i] ? took[i] - L.h[i] : 0
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n; i++) {
        let sum = took[i], c = 1
        for (let t = 0; t < count[i]; t++) { sum += took[nbr[i * 8 + t]]; c++ }
        spread[i] = sum / c
      }
      took.set(spread)
    }
    for (let i = 0; i < n; i++) if (T.crust[i] === 1 && L.h[i] < COLLAPSE[1]) L.h[i] += ISOSTASY * took[i]
  }
  const lake = settle(L, 0)
  return { world, grid, tectonics: T, h: L.h, A: L.A, rec: L.rec, lake }
}
