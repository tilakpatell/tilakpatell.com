import { describe, expect, it } from 'vitest'
import { createSea, grow, inShadow, mass, REGIMES, REPOSE, rng, steepest } from './dunes.js'

const n = 48

describe('the dune sea', () => {
  it('draws the same numbers from the same seed', () => {
    const a = rng(7), b = rng(7)
    for (let i = 0; i < 10; i++) expect(a()).toBe(b())
  })
  it('keeps its sand: a move lifts one slab and lays one', () => {
    const sea = createSea(n, 3, 11)
    const before = mass(sea)
    grow(sea, REGIMES.barchan, 4)
    expect(mass(sea)).toBe(before)
  })
  it('never stands steeper than the angle of repose', () => {
    const sea = grow(createSea(n, 4, 12), REGIMES.star, 6)
    expect(steepest(sea)).toBeLessThanOrEqual(REPOSE)
  })
  it('grows the same sea from the same seed, for every player', () => {
    const a = grow(createSea(n, 3, 5), REGIMES.linear, 3)
    const b = grow(createSea(n, 3, 5), REGIMES.linear, 3)
    expect(Array.from(a.h)).toEqual(Array.from(b.h))
  })
  it('puts a cell behind a crest in its shadow, and one before it in the wind', () => {
    const sea = createSea(16, 0, 1)
    sea.h[8 * 16 + 5] = 6 // a crest at x = 5
    expect(inShadow(sea, 6, 8, 0)).toBe(true) // just downwind (east)
    expect(inShadow(sea, 4, 8, 0)).toBe(false) // upwind
  })
  it('under one wind, grows a train of crests across it', () => {
    const sea = grow(createSea(n, 3, 21), REGIMES.barchan, 200)
    let crests = 0
    for (let x = 0; x < n; x++) {
      const v = sea.h[20 * n + x], l = sea.h[20 * n + ((x + n - 1) % n)], r = sea.h[20 * n + ((x + 1) % n)]
      if (v >= 4 && v > l && v >= r) crests++
    }
    expect(crests).toBeGreaterThanOrEqual(1)
    expect(crests).toBeLessThan(n / 4)
  })
})

describe('the slump', () => {
  it('relaxes a column to the angle of repose across the axes, keeping its sand', async () => {
    const { relax } = await import('./dunes.js')
    const sea = createSea(9, 0, 1)
    sea.h[4 * 9 + 4] = 12
    relax(sea)
    expect(mass(sea)).toBe(12)
    expect(steepest(sea)).toBeLessThanOrEqual(REPOSE)
    // the axes take the sand: a diagonal neighbour stands no higher than an axis one
    expect(sea.h[3 * 9 + 3]).toBeLessThanOrEqual(sea.h[3 * 9 + 4])
  })
})
