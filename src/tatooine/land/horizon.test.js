import { describe, expect, it } from 'vitest'
import { azimuthOf, byteHorizon, horizonByte, horizonToward, sunThrough } from './horizon.js'

describe('the land shadowing itself', () => {
  it('measures azimuth clockwise from north: north 0, east 90, south 180, west 270', () => {
    expect(azimuthOf(0, -1)).toBeCloseTo(0)
    expect(azimuthOf(1, 0)).toBeCloseTo(90)
    expect(azimuthOf(0, 1)).toBeCloseTo(180)
    expect(azimuthOf(-1, 0)).toBeCloseTo(270)
  })
  it('reads the horizon between its eight directions', () => {
    const a = [0, 10, 20, 30, 40, 50, 60, 70]
    expect(horizonToward(a, 90)).toBeCloseTo(20) // east is h2
    expect(horizonToward(a, 22.5)).toBeCloseTo(5)
    expect(horizonToward(a, 337.5)).toBeCloseTo(35) // between NW (70) and N (0)
  })
  it('hides a sun under the horizon toward it, shows one above, and fades across its disc', () => {
    // a canyon wall 20° high to the west, open elsewhere
    const a = [0, 0, 0, 0, 0, 0, 20, 0]
    const west = (deg) => [-Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180), 0]
    expect(sunThrough(a, ...west(10))).toBe(0)
    expect(sunThrough(a, ...west(30))).toBe(1)
    expect(sunThrough(a, ...west(20))).toBeCloseTo(0.5)
    const east = [Math.cos(0.17), Math.sin(0.17), 0] // 10° up in the east: open
    expect(sunThrough(a, ...east)).toBe(1)
  })
  it('keeps a horizon angle to within half a degree through a byte', () => {
    for (const d of [-10, -3.3, 0, 12.7, 45, 80]) expect(Math.abs(byteHorizon(horizonByte(d)) - d)).toBeLessThan(0.2)
  })
})
