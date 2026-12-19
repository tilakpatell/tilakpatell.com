import { describe, expect, it } from 'vitest'
import { createWindVorticles } from './vorticles.js'
import { combineShimmer } from './shimmer.js'

describe('wind vorticles ring buffer', () => {
  it('adds swirl and slipstream velocity near active speeder wakes and dust devils', () => {
    const v = createWindVorticles()
    v.push({ kind: 'speeder', x: 0, y: 1, z: 0, vx: -6, vy: 1.5, vz: 0, radius: 8, height: 6, spin: 5, strength: 1, ttl: 2 })
    v.syncAtmosphere({
      devils: [{ x: 30, z: 0, radius: 5, height: 100, strength: 1, spin: 1 }],
      groundHeight: () => 0,
    })
    v.step(0.05)

    const out = [0, 0, 0]
    v.sampleWindAndVorticles(2, 1.5, 0, [1, 0, 0], out)
    expect(out[0]).not.toBe(1) // wake slipstream alters horizontal wind
    expect(out[1]).toBeGreaterThan(0) // updraft present
    expect(Math.abs(out[2])).toBeGreaterThan(0.5) // tangential swirl present

    // Far away point sees only base wind
    const far = [0, 0, 0]
    v.sampleWindAndVorticles(500, 1.5, 500, [3, 0, -2], far)
    expect(far).toEqual([3, 0, -2])
  })

  it('expires transient wake vorticles cleanly after ttl', () => {
    const v = createWindVorticles()
    v.push({ x: 0, y: 0, z: 0, vx: 5, radius: 6, strength: 1, ttl: 0.5 })
    expect(v.step(0.05)).toBe(1)
    for (let i = 0; i < 10; i++) v.step(0.1)
    expect(v.count).toBe(0)
  })
})

describe('heat shimmer combiner', () => {
  it('combines desert ground shimmer and speeder heat while attenuating during a storm', () => {
    expect(combineShimmer(1, 0.8, 0)).toBeGreaterThan(1)
    expect(combineShimmer(1, 0.8, 0)).toBeLessThanOrEqual(1.4)
    expect(combineShimmer(1, 0, 1)).toBe(0)
    expect(combineShimmer(0.5, 0.8, 1)).toBeGreaterThan(0) // speeder turbine exhaust still shimmers faintly
  })
})
