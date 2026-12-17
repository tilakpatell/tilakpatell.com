import { describe, expect, it } from 'vitest'
import { LEVELS, levelOf } from './quality.js'

describe('the quality levels', () => {
  it('every level keeps every feature: a sky table, steps, both shadows, an environment', () => {
    for (const l of Object.values(LEVELS)) {
      expect(l.lut[0]).toBeGreaterThan(0)
      expect(l.steps).toBeGreaterThanOrEqual(16)
      expect(l.shadowMap).toBeGreaterThanOrEqual(2048)
      expect(l.envSize).toBeGreaterThanOrEqual(128)
    }
  })

  it('a lower level never spends more than a higher one', () => {
    const order = ['ultra', 'high', 'mid', 'low'].map(levelOf)
    for (let i = 1; i < order.length; i++) {
      expect(order[i].steps).toBeLessThanOrEqual(order[i - 1].steps)
      expect(order[i].shadowMap).toBeLessThanOrEqual(order[i - 1].shadowMap)
      expect(order[i].lut[0]).toBeLessThanOrEqual(order[i - 1].lut[0])
    }
  })

  it('falls back to High', () => {
    expect(levelOf('nonsense')).toBe(LEVELS.high)
  })
})
