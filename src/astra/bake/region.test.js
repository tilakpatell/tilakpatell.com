import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { refineRegion, regionReader, frameAt } from './region.js'

const R = 6.6e6
// A coarse ground: a range 2.5 km high and 26 km across, through the tile.
const coarse = (x) => 2000 + 2500 * Math.max(0, 1 - Math.abs(x / 0.002))
const centre = [0, 0, 1]

describe('a region refined inside a coarser ground', () => {
  const T = refineRegion(coarse, { centre, sizeM: 40e3, M: 64, radiusM: R, steps: 40 })

  it('holds its rim at the coarser ground', () => {
    for (let i = 0; i < T.M; i++) expect(T.h[i]).toBe(T.coarse[i])
  })

  it('keeps the coarser ground’s shape and height, and carves detail inside it', () => {
    let mean = 0, coarseMean = 0, rough = 0
    for (let k = 0; k < T.h.length; k++) { mean += T.h[k]; coarseMean += T.coarse[k]; rough += Math.abs(T.h[k] - T.coarse[k]) }
    mean /= T.h.length; coarseMean /= T.h.length; rough /= T.h.length
    // one blur's restore at the end: the mean within 120 m on a range 2.5 km high
    expect(Math.abs(mean - coarseMean)).toBeLessThan(120)
    expect(rough).toBeGreaterThan(5)
  })

  it('reads back its own cells, and the same tile twice is the same bytes', () => {
    const read = regionReader(T), { n, e1, e2 } = frameAt(centre)
    const k = 32 * T.M + 32, a = ((32.5) / T.M - 0.5) * T.sizeM / R
    const p = [n[0] + a * (e1[0] + e2[0]), n[1] + a * (e1[1] + e2[1]), n[2] + a * (e1[2] + e2[2])]
    const l = Math.hypot(...p)
    // the B-spline reads a cell near its own height (it smooths, never overshoots)
    expect(Math.abs(read(p[0] / l, p[1] / l, p[2] / l) - T.h[k])).toBeLessThan(200)
    const again = refineRegion(coarse, { centre, sizeM: 40e3, M: 64, radiusM: R, steps: 40 })
    expect(Array.from(again.h)).toEqual(Array.from(T.h))
  })

  it('decides nothing with a function engines may round differently', () => {
    const src = readFileSync(new URL('./region.js', import.meta.url), 'utf8')
    expect(src).not.toMatch(/Math\.(sin|cos|tan|asin|acos|atan|atan2|exp|log|pow|cbrt|hypot)\b|\*\*/)
  })
})
