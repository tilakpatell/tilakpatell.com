import { describe, expect, it } from 'vitest'
import { REGIMES } from './dunes.js'
import { slopes } from './sculpt.js'
import { leeWinds, seaTile, upsample } from './seas.js'

describe('a dune sea as a tile', () => {
  it('cuts a one-wind sea downwind, a two-wind sea along their resultant, a star sea along each wind', () => {
    expect(leeWinds(REGIMES.barchan)).toEqual([[1, 0]])
    expect(leeWinds(REGIMES.linear)).toEqual([[1, -1]])
    expect(leeWinds(REGIMES.star).length).toBe(6)
  })
  it('lifts a coarse grid onto a finer one, keeping its samples', () => {
    const f = upsample(Float32Array.from([0, 4, 8, 12]), 2, 2)
    expect(f.length).toBe(16)
    expect(f[0]).toBe(0)
    expect(f[2]).toBe(4)
    expect(f[1]).toBeCloseTo(2)
  })
  it('grows the same tile from the same seed, its faces no steeper than repose', () => {
    const o = { n: 24, cell: 24, up: 2, sweeps: 60, supply: 2, seed: 4 }
    const a = seaTile(REGIMES.barchan, o), b = seaTile(REGIMES.barchan, o)
    expect(Array.from(a.h)).toEqual(Array.from(b.h))
    expect(a.n).toBe(48)
    expect(a.cell).toBe(12)
    expect(slopes(a.h, a.n, a.cell, [1, 0]).down).toBeLessThanOrEqual(33)
  })
})
