import { describe, expect, it } from 'vitest'
import { SUNS, sunPositions, separationDeg } from './suns.js'

const len = (v) => Math.hypot(v[0], v[1], v[2])
const angle = (a, b) => (Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * 180) / Math.PI

describe('the two suns', () => {
  it('are Tatoo I, the larger yellow-white one, and Tatoo II, the smaller orange one', () => {
    expect(SUNS).toHaveLength(2)
    const [one, two] = SUNS
    expect(one.name).toBe('Tatoo I')
    expect(two.name).toBe('Tatoo II')
    expect(one.temperatureK).toBeGreaterThan(two.temperatureK)
    expect(one.angularRadiusDeg).toBeGreaterThan(two.angularRadiusDeg)
    expect(one.illuminanceLux).toBeGreaterThan(two.illuminanceLux)
  })

  it('give unit directions, highest near local noon', () => {
    const noon = sunPositions({ dayFraction: 0.5, day: 10, yearFraction: 0 })
    const morning = sunPositions({ dayFraction: 0.35, day: 10, yearFraction: 0 })
    for (const s of noon) expect(len(s.direction)).toBeCloseTo(1, 9)
    expect(noon[0].elevationDeg).toBeGreaterThan(morning[0].elevationDeg)
    expect(noon[0].elevationDeg).toBeGreaterThan(50)
  })

  it('rise in the east and set in the west (x is east, -z is north)', () => {
    const morning = sunPositions({ dayFraction: 0.3, day: 0, yearFraction: 0 })[0]
    const evening = sunPositions({ dayFraction: 0.7, day: 0, yearFraction: 0 })[0]
    expect(morning.direction[0]).toBeGreaterThan(0)
    expect(evening.direction[0]).toBeLessThan(0)
  })

  it('are a few degrees apart, as in the films, and the separation drifts slowly by day', () => {
    for (let day = 0; day < 120; day += 7) {
      const [a, b] = sunPositions({ dayFraction: 0.5, day, yearFraction: 0 })
      const sep = angle(a.direction, b.direction)
      expect(sep).toBeGreaterThan(1.4)
      expect(sep).toBeLessThan(4.2)
      expect(sep).toBeCloseTo(separationDeg(day), 0)
    }
  })

  it('set one after the other: Tatoo II first, so a binary sunset happens every evening', () => {
    // scan the evening for each sun crossing the horizon
    const set = [null, null]
    for (let f = 0.6; f < 0.9; f += 0.0001) {
      const p = sunPositions({ dayFraction: f, day: 3, yearFraction: 0.2 })
      for (let k = 0; k < 2; k++) if (set[k] === null && p[k].elevationDeg < 0) set[k] = f
    }
    expect(set[1]).not.toBeNull()
    expect(set[0]).not.toBeNull()
    expect(set[1]).toBeLessThan(set[0])
    // a few minutes to a quarter of an hour apart
    const minutes = (set[0] - set[1]) * 23 * 60
    expect(minutes).toBeGreaterThan(4)
    expect(minutes).toBeLessThan(25)
  })
})
