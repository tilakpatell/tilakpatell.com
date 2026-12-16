import { describe, expect, it } from 'vitest'
import { LEAF, lodLevels, morphOf, reach, selectPatches } from './lod.js'

const ROOT = 65536

const area = (ps) => ps.reduce((s, p) => s + p[2] * p[2], 0)

describe("the ground's level of detail", () => {
  for (const cam of [[0, 2, 0], [3170.5, 150, -812.25], [-30000, 5000, 30000]]) {
    it(`tiles the whole root with no gap or overlap, from ${cam.join(', ')}`, () => {
      const ps = selectPatches(cam, ROOT, [-20, 200])
      expect(area(ps)).toBeCloseTo(ROOT * ROOT, -2)
      // no two patches overlap
      const sorted = [...ps].sort((a, b) => a[0] - b[0] || a[1] - b[1])
      for (let i = 0; i < sorted.length; i++) {
        for (let j = i + 1; j < Math.min(sorted.length, i + 40); j++) {
          const [ax, az, as] = sorted[i], [bx, bz, bs] = sorted[j]
          const overlap = ax < bx + bs && bx < ax + as && az < bz + bs && bz < az + as
          expect(overlap).toBe(false)
        }
      }
    })
  }
  it('draws the finest patches at the camera, 0.25 m apart on a 64-cell patch', () => {
    const ps = selectPatches([1.5, 2, 1.5], ROOT, [-20, 200])
    expect(Math.min(...ps.map((p) => p[2]))).toBe(LEAF)
    expect(LEAF / 64).toBe(0.25)
  })
  it('keeps neighbours within one level of each other, so the morph closes every edge', () => {
    const ps = selectPatches([200, 3, -75], ROOT, [-20, 200])
    for (const a of ps) {
      for (const b of ps) {
        const touch = a[0] <= b[0] + b[2] && b[0] <= a[0] + a[2] && a[1] <= b[1] + b[2] && b[1] <= a[1] + a[2]
        if (touch) expect(Math.abs(a[3] - b[3])).toBeLessThanOrEqual(1)
      }
    }
  })
  it('morphs fully onto the parent grid by the end of a level’s reach', () => {
    expect(morphOf(0, 3)).toBe(0)
    expect(morphOf(reach(3), 3)).toBe(1)
    expect(lodLevels(ROOT)).toBe(12)
  })
})
