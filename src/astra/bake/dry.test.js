import { describe, expect, it } from 'vitest'
import { bakeWorld, bakeHash } from './world.js'
import tatooine from '../presets/tatooine.js'

// Tatooine: the row's base world (u1:mw:3360:6) at Tatooine's own radius.
const TATOOINE = { seed: 525.759765625, radiusKm: 5232, kind: 2, ocean: 0 }

describe('a dry world baked from its preset (Tatooine)', () => {
  const B = bakeWorld(TATOOINE, { N: 48, preset: tatooine })
  const { grid: g, tectonics: T } = B

  it('has no sea: every wash ends in a basin, and the basins are dry ground below the uplands', () => {
    let up = 0, upH = 0, low = 0, lowH = 0
    for (let k = 0; k < g.n; k++) {
      if (T.crust[k] === 0) { low++; lowH += B.h[k]; continue }
      up++; upH += B.h[k]
      // downhill, receiver by receiver, to a basin's floor
      let c = k
      for (let s = 0; s < g.n && T.crust[c] !== 0; s++) c = B.rec[c]
      expect(T.crust[c]).toBe(0)
    }
    expect(low / g.n).toBeGreaterThan(0.3)
    expect(lowH / low).toBeLessThan(upH / up - 300)
    expect(lowH / low).toBeGreaterThan(-2500)
  })

  it('tells a basin’s floor apart: chotts where washes come in, sand basins elsewhere', () => {
    let chott = 0, sand = 0
    for (let k = 0; k < g.n; k++) { if (B.chott[k]) chott++; if (B.sand[k] > 0.5) sand++ }
    expect(chott).toBeGreaterThan(0)
    expect(sand).toBeGreaterThan(chott)
    for (let k = 0; k < g.n; k++) if (B.chott[k] || B.sand[k]) expect(T.crust[k]).toBe(0)
  })

  it('keeps its tablelands: their tops near their height, their rims worn lower', () => {
    let n = 0, near = 0
    for (let k = 0; k < g.n; k++) if (T.plateau[k]) { n++; if (Math.abs(B.h[k] - T.top[k]) < 400) near++ }
    expect(n).toBeGreaterThan(20)
    expect(near / n).toBeGreaterThan(0.5)
  })

  it('bakes Tatooine to the bytes pinned for its preset and this baker', () => {
    expect(tatooine.version).toBe(1)
    // A change that moves this raises the preset's version or BAKER_VERSION.
    expect(bakeHash(bakeWorld(TATOOINE, { N: 24, preset: tatooine }).h)).toBe('3eb06fdd')
  })
})
