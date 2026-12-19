// Where loose stones lie: a few boulders and handfuls of scree on each 96 m
// cell's slopes round the walker, the same for everyone (the seed and the
// cell), perched only where they hold. A stone at rest on a slope stays at
// rest until it is shoved; the Force, a walker or a falling neighbour sets it
// rolling, and then the slope's own physics takes it down. Pure.
import { hash01 } from '../sky/clock.js'
import { G, slopeOf, surfaceOf } from './surfacePhysics.js'
import { BODY_KINDS } from './tatooinePhysicsWorld.js'

export const LOOSE_CELL = 96

/**
 * Whether a body of `kind` rests on a slope of `slopeDeg` over class `id`:
 * it must neither slide (tan θ under the smaller μs) nor roll, which a round
 * one does once 5/7 g sin θ beats its rolling hold, (Crr + angularity/2) g
 * cos θ. `margin` degrees of spare grip.
 */
export function restsOn(kind, id, slopeDeg, margin = 3) {
  const k = BODY_KINDS[kind] ?? BODY_KINDS.boulder
  const s = surfaceOf(id)
  const slide = Math.atan(Math.min(s.muS, k.muS)) / (Math.PI / 180)
  const roll = Math.atan((7 / 5) * (s.rolling + k.angularity * 0.5)) / (Math.PI / 180)
  return slopeDeg + margin < Math.min(slide, roll)
}

/**
 * The loose bodies of one cell: `{ kind, p, size, variant, slopeDeg }` each,
 * seated on the ground. `ground(x, z, out)` → [h, nx, ny, nz].
 */
export function planLooseCell(ci, cj, { seed = 1977, ground, surfaceAt, tries = 22, cell = LOOSE_CELL, minSlope = 9 }) {
  const out = []
  const g = [0, 0, 0, 0]
  for (let k = 0; k < tries; k++) {
    const key = ((ci * 73856093) ^ (cj * 19349663) ^ (k * 83492791)) | 0
    const x = (ci + hash01(key, `${seed}:loose-x`)) * cell
    const z = (cj + hash01(key, `${seed}:loose-z`)) * cell
    ground(x, z, g)
    const slope = slopeOf(g[2])
    if (slope < minSlope) continue
    const id = surfaceAt(x, z)
    if (surfaceOf(id).name === 'mud') continue
    const kind = hash01(key, `${seed}:loose-kind`) < 0.62 ? 'boulder' : 'debris'
    if (!restsOn(kind, id, slope)) continue
    const size = kind === 'boulder' ? 0.6 + 1.4 * hash01(key, `${seed}:loose-size`) : 0.22 + 0.3 * hash01(key, `${seed}:loose-size`)
    const r = size * 0.42
    out.push({ kind, p: [x + g[1] * r, g[0] + g[2] * r + 0.01, z + g[3] * r], size, variant: hash01(key, `${seed}:loose-v`) < 0.5 ? 0 : 1, slopeDeg: slope, surface: id })
  }
  return out
}

/** The steepest a body of `kind` can sit on class `id`, degrees, by restsOn's rule (no margin). */
export const holdAngle = (kind, id) => {
  let lo = 0, hi = 89
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2
    if (restsOn(kind, id, mid, 0)) lo = mid
    else hi = mid
  }
  return lo
}

/** How long a skid from `speed` (m/s) takes to stop on class `id`, in seconds: a Coulomb skid on the flat, v / (μk g). */
export const skidTime = (id, speed) => speed / (surfaceOf(id).muK * G)
