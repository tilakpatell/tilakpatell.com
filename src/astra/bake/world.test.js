import { describe, expect, it } from 'vitest'
import { bakeWorld } from './world.js'

const WORLD = { seed: 4242.5, radiusKm: 6000, kind: 1, ocean: 0.68 }

describe('a world baked: its plates lift it and its rivers wear it', () => {
  const B = bakeWorld(WORLD, { N: 32, steps: 150 })

  it('keeps about the world’s share of ocean', () => {
    let sea = 0, all = 0
    for (let k = 0; k < B.grid.n; k++) { all += B.grid.area[k]; if (B.h[k] <= 0) sea += B.grid.area[k] }
    expect(Math.abs(sea / all - WORLD.ocean)).toBeLessThan(0.08)
  })

  it('stands real mountains and real deeps: peaks of 3 to 9.5 km, trenches past 6 km', () => {
    let hi = -Infinity, lo = Infinity
    for (let k = 0; k < B.grid.n; k++) { hi = Math.max(hi, B.h[k]); lo = Math.min(lo, B.h[k]) }
    expect(hi).toBeGreaterThan(3000)
    expect(hi).toBeLessThan(9500)
    expect(lo).toBeLessThan(-6000)
  })

  it('drains its land to the sea: no texel of land is a pit', () => {
    for (let k = 0; k < B.grid.n; k++) {
      if (B.h[k] <= 0) continue
      let lower = false
      for (let t = 0; t < B.grid.count[k]; t++) if (B.h[B.grid.nbr[k * 8 + t]] < B.h[k]) lower = true
      expect(lower).toBe(true)
    }
  })

  it('is the same world every time', () => {
    const again = bakeWorld(WORLD, { N: 32, steps: 150 })
    expect(Array.from(again.h)).toEqual(Array.from(B.h))
  })

  it('refines coarse to fine: a finer bake starts from the coarser and keeps its land and its drainage', async () => {
    const { COARSE } = await import('./world.js')
    expect(COARSE).toBeGreaterThanOrEqual(256)
    const coarse = bakeWorld(WORLD, { N: 32, steps: 60 })
    const fine = bakeWorld(WORLD, { N: 64, steps: 60, refine: 20, coarse: 32 })
    const share = B2 => { let s = 0, a = 0; for (let k = 0; k < B2.grid.n; k++) { a += B2.grid.area[k]; if (B2.h[k] > 0) s += B2.grid.area[k] } return s / a }
    expect(fine.grid.N).toBe(64)
    expect(Math.abs(share(fine) - share(coarse))).toBeLessThan(0.08)
    for (let k = 0; k < fine.grid.n; k++) {
      if (fine.h[k] <= 0) continue
      let lower = false
      for (let t = 0; t < fine.grid.count[k]; t++) if (fine.h[fine.grid.nbr[k * 8 + t]] < fine.h[k]) lower = true
      expect(lower).toBe(true)
    }
  })
})
