// A dune sea as a tile of heights, from its regime to metres: grown on a
// coarse grid by dunes.js until its pattern is mature, lifted onto a fine
// grid, smoothed, its slip faces cut on the fine grid (sculpt.js) so the
// brinks are sharp, and smoothed once more so no slab or row shows. Pure.

import { createSea, DIRS, grow } from './dunes.js'
import { blur, REPOSE_DEG, slipFaces } from './sculpt.js'

/**
 * The directions a regime's slip faces are cut along: its resultant, to the
 * nearest of the eight grid directions; for a regime with no resultant to
 * speak of (a star dune's winds), each of its strong winds.
 */
export function leeWinds(regime) {
  let x = 0, y = 0, total = 0
  for (const [d, w] of regime) (x += DIRS[d][0] * w), (y += DIRS[d][1] * w), (total += w)
  const strongest = Math.max(...regime.map(([, w]) => w))
  if (Math.hypot(x, y) < 0.35 * total) return regime.filter(([, w]) => w >= 0.5 * strongest).map(([d]) => DIRS[d])
  const a = Math.round(Math.atan2(y, x) / (Math.PI / 4)) * (Math.PI / 4)
  return [[Math.round(Math.cos(a)), Math.round(Math.sin(a))]]
}

/** Lift a coarse periodic grid onto one `up` times finer, bilinearly. */
export function upsample(src, n, up) {
  const N = n * up, out = new Float32Array(N * N)
  const w = (i) => ((i % n) + n) % n
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const gx = x / up, gy = y / up, ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy
      const a = src[w(iy) * n + w(ix)], b = src[w(iy) * n + w(ix + 1)], c = src[w(iy + 1) * n + w(ix)], d = src[w(iy + 1) * n + w(ix + 1)]
      out[y * N + x] = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy
    }
  }
  return out
}

/**
 * A sea's tile: { n, cell, h } in metres. `n` and `cell` are the coarse grid's;
 * the tile is n·up cells of cell/up metres. Two slabs a coarse cell is the
 * angle of repose. `spell`: sweeps each wind blows before the next.
 */
export function seaTile(regime, { n = 128, cell = 24, up = 4, sweeps = 1500, supply = 2, seed = 1, spell = 1 } = {}) {
  const sea = grow(createSea(n, supply, seed), regime, sweeps, { spell })
  const slab = (cell * Math.tan((REPOSE_DEG * Math.PI) / 180)) / 2
  const N = n * up, fine = cell / up
  let h = upsample(Float32Array.from(sea.h, (v) => v * slab), n, up)
  h = blur(blur(h, N, 2 * up), N, up)
  h = blur(blur(slipFaces(h, N, fine, leeWinds(regime)), N, 1), N, 1)
  return { n: N, cell: fine, h }
}
