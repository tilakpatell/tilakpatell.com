import { describe, expect, it } from 'vitest'
import { domePixel, equirectDirection, halfToFloat, repackDome, sh9Radiance } from './dome.js'
import V003 from './v003.json'

describe("Houdini's dome in three's layout", () => {
  it('reads halves', () => {
    expect(halfToFloat(0x3c00)).toBe(1)
    expect(halfToFloat(0xc000)).toBe(-2)
    expect(halfToFloat(0x7bff)).toBe(65504)
  })

  it('finds the zenith in row 0 and north in column 0, east a quarter round', () => {
    expect(domePixel([0, 1, 0], 512, 256)[1]).toBeCloseTo(-0.5)
    expect(domePixel([0, 0, -1], 512, 256)).toEqual([-0.5, 127.5])
    expect(domePixel([1, 0, 0], 512, 256)[0]).toBeCloseTo(127.5)
  })

  it('puts each Houdini pixel where three looks for it', () => {
    // a dome lit only in its east quarter of the horizon band
    const w = 64, h = 32
    const half = new Uint16Array(w * h * 4)
    for (let j = 14; j < 18; j++) for (let i = 14; i < 18; i++) half[(j * w + i) * 4] = 0x3c00
    const out = repackDome(half, w, h, 128, 64)
    // three's equirect: u 0.5 looks along +x (east)
    const east = equirectDirection(0.5, 0.5)
    expect(east[0]).toBeCloseTo(1)
    expect(out[(32 * 128 + 64) * 4]).toBeGreaterThan(0.5)
    expect(out[(32 * 128 + 0) * 4]).toBe(0)
  })

  it('gives a sky from its harmonics brighter toward the noon suns than away', () => {
    const sh = V003.settings.noon.sh9
    const toward = sh9Radiance(sh, [0, 0.5, 0.866])
    const away = sh9Radiance(sh, [0, 0.5, -0.866])
    expect(toward[1]).toBeGreaterThan(away[1])
  })
})
