import { describe, expect, it } from 'vitest'
import { blackbodyColor, filteredSun, luminance } from './spectrum.js'

describe('colour from the spectrum', () => {
  it('makes D65-like daylight (6500 K) nearly white', () => {
    const c = blackbodyColor(6504)
    expect(c[0] / c[2]).toBeGreaterThan(0.85)
    expect(c[0] / c[2]).toBeLessThan(1.2)
    expect(luminance(c)).toBeCloseTo(1, 6)
  })

  it('makes Tatoo I yellow-white and Tatoo II clearly orange', () => {
    const one = blackbodyColor(5900)
    const two = blackbodyColor(4600)
    expect(one[0]).toBeGreaterThan(one[2])
    expect(one[2] / one[0]).toBeGreaterThan(0.7)
    expect(two[2] / two[0]).toBeLessThan(0.55)
    expect(two[0]).toBeGreaterThan(two[1])
    expect(two[1]).toBeGreaterThan(two[2])
  })

  it('reddens a sun seen through air that scatters blue away', () => {
    const clear = filteredSun(5900, () => 1)
    const thick = filteredSun(5900, (nm) => Math.exp(-0.6 * (550 / nm) ** 4))
    expect(clear.fraction).toBeCloseTo(1, 6)
    expect(thick.fraction).toBeLessThan(0.6)
    expect(thick.color[2] / thick.color[0]).toBeLessThan(clear.color[2] / clear.color[0] * 0.6)
  })
})
