import { describe, expect, it } from 'vitest'
import { fbm, hash2, noised } from './noise.js'

describe('the ground detail noise', () => {
  it('hashes the same lattice point the same way, and spreads over [0, 1)', () => {
    expect(hash2(3, -7, 11)).toBe(hash2(3, -7, 11))
    let s = 0
    for (let i = 0; i < 4000; i++) {
      const v = hash2(i, i * 7 - 3, 5)
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
      s += v
    }
    expect(s / 4000).toBeCloseTo(0.5, 1)
  })
  it('gives a gradient that matches finite differences', () => {
    const o = [0, 0, 0], e = 1e-5
    for (const [x, z] of [[0.3, 0.7], [12.25, -3.5], [-101.9, 44.01]]) {
      noised(x, z, 9, o)
      const gx = (noised(x + e, z, 9)[0] - noised(x - e, z, 9)[0]) / (2 * e)
      const gz = (noised(x, z + e, 9)[0] - noised(x, z - e, 9)[0]) / (2 * e)
      expect(o[1]).toBeCloseTo(gx, 4)
      expect(o[2]).toBeCloseTo(gz, 4)
    }
  })
  it('is continuous in value and slope across lattice lines: no facets, no creases', () => {
    for (const z of [0.2, 5.6]) {
      const a = noised(4 - 1e-9, z, 1), b = noised(4 + 1e-9, z, 1)
      expect(a[0]).toBeCloseTo(b[0], 6)
      expect(a[1]).toBeCloseTo(b[1], 5)
    }
  })
  it('fades octaves finer than the footprint, and sums a gradient in metres', () => {
    const near = fbm(10, 20, 3, 64, 2, 8, 0.5, 0)
    const far = fbm(10, 20, 3, 64, 2, 8, 0.5, 40)
    expect(Math.abs(far[1])).toBeLessThan(Math.abs(near[1]) + 1)
    const e = 1e-4, o = fbm(10, 20, 3, 64, 2, 8, 0.5, 0)
    const gx = (fbm(10 + e, 20, 3, 64, 2, 8, 0.5)[0] - fbm(10 - e, 20, 3, 64, 2, 8, 0.5)[0]) / (2 * e)
    expect(o[1]).toBeCloseTo(gx, 3)
  })
})
