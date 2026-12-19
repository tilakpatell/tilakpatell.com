import { describe, expect, it } from 'vitest'
import {
  bearingXZ, byteWind, bytesFromWind, REGION_WIND, steerWind, WIND_TOWARD, windByte, windFromBytes, windShadow, windward,
} from './wind.js'

describe('the sand-moving wind near the ground', () => {
  it('blows from 250° toward 70°, east-north-east in the stage frame (x east, z south)', () => {
    expect((REGION_WIND.fromDeg + 180) % 360).toBe(REGION_WIND.towardDeg)
    expect(WIND_TOWARD[0]).toBeCloseTo(0.9397, 4)
    expect(WIND_TOWARD[1]).toBeCloseTo(-0.342, 4)
    expect(bearingXZ(0)[1]).toBeCloseTo(-1, 9)
    expect(bearingXZ(90)[0]).toBeCloseTo(1, 9)
  })

  it('is turned along the contour on a slope, more on a steeper one, and left alone on the flat', () => {
    expect(steerWind(WIND_TOWARD, 0, 0)).toEqual([...WIND_TOWARD])
    // ground rising to the east
    const gentle = steerWind(WIND_TOWARD, 0.2, 0)
    const steep = steerWind(WIND_TOWARD, 1.5, 0)
    expect(gentle[0]).toBeLessThan(WIND_TOWARD[0])
    expect(steep[0]).toBeLessThan(gentle[0])
    for (const w of [gentle, steep]) expect(Math.hypot(...w)).toBeCloseTo(1, 9)
    // a wind already along the contour is not turned
    const along = steerWind([0, 1], 1, 0)
    expect(along[0]).toBeCloseTo(0, 9)
    expect(along[1]).toBeCloseTo(1, 9)
  })

  it('codes each component as (v + 1) / 2 of a byte, east and north, as wind.png', () => {
    expect(windByte(-1)).toBe(0)
    expect(windByte(1)).toBe(255)
    expect(byteWind(windByte(0.3))).toBeCloseTo(0.3, 2)
    const [e, n] = bytesFromWind(WIND_TOWARD)
    expect(byteWind(n)).toBeGreaterThan(0)
    const back = windFromBytes(e, n)
    expect(back[0]).toBeCloseTo(WIND_TOWARD[0], 2)
    expect(back[1]).toBeCloseTo(WIND_TOWARD[1], 2)
    expect(windFromBytes(128, 127)).toBeNull()
  })

  it('finds the lee behind a rise upwind, and none on open ground or upwind of it', () => {
    // a 6 m wall running north-south at x = 0, the wind blowing east past it
    const wall = (x) => (Math.abs(x) < 1 ? 6 : 0)
    const east = [1, 0]
    expect(windShadow(() => 0, 5, 5, east)).toBe(0)
    expect(windShadow((x) => wall(x), 3.5, 0, east)).toBeGreaterThan(0.9)
    expect(windShadow((x) => wall(x), -4, 0, east)).toBe(0)
  })

  it('says which faces meet the wind: the west-south-west side worn, the east-north-east side in the lee', () => {
    expect(windward(-WIND_TOWARD[0], -WIND_TOWARD[1])).toBeCloseTo(1, 9)
    expect(windward(WIND_TOWARD[0], WIND_TOWARD[1])).toBeCloseTo(-1, 9)
    expect(windward(0, 0)).toBe(0)
  })
})
