import { describe, expect, it } from 'vitest'
import { heatAt } from './heat.js'

const sky = (dayFraction, direct, windSpeed = 3) => ({ time: { dayFraction }, illuminance: { direct, sky: direct * 0.12 }, weather: { windSpeed } })

describe('the heat over the sand', () => {
  it('runs the sand at 60 to 80 °C under a still noon, and shimmers strongly', () => {
    const h = heatAt(sky(0.5, 125000))
    expect(h.sandC).toBeGreaterThan(60)
    expect(h.sandC).toBeLessThan(80)
    expect(h.shimmer).toBeGreaterThan(0.6)
  })

  it('has no shimmer at night', () => {
    const h = heatAt(sky(0.02, 0))
    expect(h.shimmer).toBe(0)
    expect(h.sandC).toBeCloseTo(h.airC, 6)
  })

  it('wind mixes it away', () => {
    expect(heatAt(sky(0.5, 125000, 14)).shimmer).toBeLessThan(heatAt(sky(0.5, 125000, 2)).shimmer * 0.6)
  })

  it('is weak under a low sun', () => {
    expect(heatAt(sky(0.7, 15000)).shimmer).toBeLessThan(0.15)
  })
})
