import { describe, expect, it } from 'vitest'
import ref from './film.fixture.json'
import { developFrame, KNEE, meterLux, shoulder, whiteBalanceMatrix } from './film.js'

describe('the camera, against camera.py', () => {
  it('white-balances to Daylight 5,500 K as camera.py does', () => {
    const m = whiteBalanceMatrix(5500)
    m.forEach((row, i) => row.forEach((v, j) => expect(v).toBeCloseTo(ref.wb[i][j], 9)))
  })

  it('meters as camera.meter_lux does, in the sun and in the shade at sunset', () => {
    expect(meterLux(ref.info.noon, 1)).toBeCloseTo(ref.meterNoon, 6)
    expect(meterLux(ref.info.sunset, 0)).toBeCloseTo(ref.meterSunsetShade, 6)
  })

  it('develops Houdini frame pixels to the same sRGB within a thousandth', () => {
    for (const p of ref.pixels) {
      const at = (rgb, info, lit) => developFrame(rgb, info, lit)
      at(p.in, ref.info.noon, 1).forEach((v, c) => expect(Math.abs(v - p.noon[c])).toBeLessThan(1e-3))
      at(p.in, ref.info.morning, 1).forEach((v, c) => expect(Math.abs(v - p.morning[c])).toBeLessThan(1e-3))
      at(p.in.map((v) => v / 30), ref.info.sunset, 0).forEach((v, c) => expect(Math.abs(v - p.sunsetShade[c])).toBeLessThan(1e-3))
    }
  })

  it('keeps the shoulder smooth at the knee and below one', () => {
    expect(shoulder(KNEE)).toBe(KNEE)
    expect((shoulder(KNEE + 1e-6) - KNEE) / 1e-6).toBeCloseTo(1, 4)
    expect(shoulder(2)).toBeLessThan(1)
    expect(shoulder(100)).toBeLessThanOrEqual(1)
  })
})
