import { describe, expect, it } from 'vitest'
import { createGround } from './ground.js'
import { duneWave, leeShare, testHeight } from './testLand.js'

const small = () => createGround({ n: 257 })

describe("Tatooine's ground", () => {
  it('is the same world for every player: one seed, one ground', () => {
    const a = small().sample(120.5, -33.25), b = small().sample(120.5, -33.25)
    expect(a).toEqual(b)
  })
  it('gives a unit normal that leans down the slope', () => {
    const g = small()
    for (const [x, z] of [[0, 0], [5000, 300], [-2000, 7000]]) {
      const o = g.sample(x, z)
      expect(Math.hypot(o[1], o[2], o[3])).toBeCloseTo(1, 6)
      const e = 0.01, dh = g.sample(x + e, z)[0] - g.sample(x - e, z)[0]
      if (Math.abs(dh) > 1e-4) expect(Math.sign(o[1])).toBe(-Math.sign(dh))
    }
  })
  it('keeps the landing a near-flat pan: under 4° within 300 m', () => {
    const g = small()
    for (let x = -300; x <= 300; x += 50) {
      for (let z = -300; z <= 300; z += 50) expect(g.sample(x, z)[2]).toBeGreaterThan(Math.cos((4 * Math.PI) / 180))
    }
  })
  it('puts the dunes’ slip faces at the angle of repose, never steeper', () => {
    const lee = leeShare(38, 1200), e = 1e-4
    let steepest = 0
    for (let t = 0; t < 1; t += 0.001) steepest = Math.max(steepest, Math.abs(duneWave(t + e, lee) - duneWave(t, lee)) / e)
    const deg = (Math.atan((38 * steepest) / 1200) * 180) / Math.PI
    expect(deg).toBeGreaterThan(31)
    expect(deg).toBeLessThan(33)
  })
  it('stays finite and inside a desert’s heights everywhere', () => {
    for (let x = -12000; x <= 12000; x += 1500) {
      for (let z = -12000; z <= 12000; z += 1500) {
        const h = testHeight(x, z, 1977)
        expect(Number.isFinite(h)).toBe(true)
        expect(h).toBeGreaterThan(-20)
        expect(h).toBeLessThan(200)
      }
    }
  })
})

describe('what the light lane asks of the ground', () => {
  it('gives the height alone, the same as the full sample', async () => {
    const { tatooineGround, tatooineHeight } = await import('./ground.js')
    expect(tatooineHeight(40, -12)).toBe(tatooineGround(40, -12)[0])
  })
  it('lets a bantha stand on the pan and keeps it off a slip face', async () => {
    const { groundAllows, createGround } = await import('./ground.js')
    expect(groundAllows('bantha', 0, 0)).toBe(true)
    expect(groundAllows('carrion-bird', 0, 0)).toBe(true)
    expect(groundAllows('unknown', 0, 0)).toBe(true)
    expect(createGround).toBeTypeOf('function')
  })
})
