// Tatooine's ground: the height field (slice 1's test land, the bake from
// slice 2) plus the detail the vertices carry, the same sum the shader
// draws. tatooineGround(x, z) is what everything that stands on the ground
// asks: the other lanes' assets, dust devils and life (#3001, the land's
// design). Pure.

import { createField, sampleField } from './field.js'
import { fbm } from './noise.js'
import { testHeight } from './testLand.js'

export const TATOOINE_SEED = 1977
export const REGION = 24576 // metres across the land's field

// The detail in the vertices: from 24 m down to 0.75 m. Finer detail is
// in the fragment's normal alone (DETAIL_FINE).
export const DETAIL = Object.freeze({ top: 24, amp: 0.22, octaves: 6, gain: 0.5 })
export const DETAIL_FINE = Object.freeze({ top: 0.75, amp: 0.012, octaves: 5, gain: 0.55 })

export function createGround({ seed = TATOOINE_SEED, n = 2049, size = REGION } = {}) {
  const field = createField(n, size)
  const half = size / 2
  for (let j = 0; j < n; j++) {
    const z = -half + j * field.cell
    for (let i = 0; i < n; i++) field.data[j * n + i] = testHeight(-half + i * field.cell, z, seed)
  }
  const f = [0, 0, 0], d = [0, 0, 0]
  /** out = [height, nx, ny, nz]: the ground's height in metres and its unit normal. */
  const sample = (x, z, out = [0, 0, 0, 0], footprint = 0) => {
    sampleField(field, x, z, f)
    fbm(x, z, seed, DETAIL.top, DETAIL.amp, DETAIL.octaves, DETAIL.gain, footprint, d)
    const gx = f[1] + d[1], gz = f[2] + d[2], k = 1 / Math.hypot(gx, 1, gz)
    out[0] = f[0] + d[0]
    out[1] = -gx * k
    out[2] = k
    out[3] = -gz * k
    return out
  }
  return { seed, field, sample }
}

let world = null
/** The world's one ground, made once and shared by the drawing and everything that stands on it. */
export function groundWorld() {
  world ??= createGround()
  return world
}

/** The world's ground at (x, z): out = [height, nx, ny, nz]. The same for every player. */
export function tatooineGround(x, z, out = [0, 0, 0, 0]) {
  return groundWorld().sample(x, z, out)
}
