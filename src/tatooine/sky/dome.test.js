import { describe, expect, it } from 'vitest'
import { decodeDome, domePixel, fillHoles, equirectDirection, halfToFloat, harmonicsDome, repackDome, sh9Radiance, turnDirection } from './dome.js'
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

  it('turns the dome clockwise from north and adds it in, scaled', () => {
    const w = 64, h = 32
    const half = new Uint16Array(w * h * 4)
    for (let j = 14; j < 18; j++) for (let i = 14; i < 18; i++) half[(j * w + i) * 4] = 0x3c00
    // the east light turned a quarter clockwise looks from the south (+z), three's u 0.75
    const out = repackDome(half, w, h, 128, 64, 0.5, Math.PI / 2)
    expect(out[(32 * 128 + 96) * 4]).toBeGreaterThan(0.25)
    expect(out[(32 * 128 + 64) * 4]).toBe(0)
    repackDome(decodeDome(half), w, h, 128, 64, 0.5, Math.PI / 2, out)
    expect(out[(32 * 128 + 96) * 4]).toBeGreaterThan(0.5)
  })

  it('turns a direction as it turns the dome', () => {
    // south, the setting turned a quarter clockwise, reads the setting's east
    const d = turnDirection([0, 0, 1], Math.PI / 2)
    expect(d[0]).toBeCloseTo(1, 12)
    expect(d[1]).toBeCloseTo(0, 12)
    expect(d[2]).toBeCloseTo(0, 12)
    const [x] = domePixel([0, 0, 1], 512, 256, Math.PI / 2)
    expect(x).toBeCloseTo(domePixel([1, 0, 0], 512, 256)[0], 9)
  })

  it("fills the export's black holes round a sun along their row", () => {
    const w = 8, h = 4
    const d = new Float32Array(w * h * 4)
    for (let i = 0; i < w; i++) d.fill(i < 3 || i > 5 ? 10 + i : 0, i * 4, i * 4 + 3)
    for (let i = 0; i < w; i++) d.fill(5, (w + i) * 4, (w + i) * 4 + 3)
    d[(w + 2) * 4] = Infinity
    expect(fillHoles(d, w, h)).toBe(4)
    expect([3, 4, 5].map((i) => d[i * 4 + 1])).toEqual([13, 14, 15])
    expect(d[(w + 2) * 4]).toBe(5)
  })

  it('turns the harmonics sky with its suns', () => {
    const sh = V003.settings.noon.sh9
    // noon's suns stand south; turned a quarter clockwise they stand west (-x), three's u 0
    const out = harmonicsDome(sh, 64, 32, 1, Math.PI / 2)
    expect(out[(20 * 64 + 0) * 4 + 1]).toBeGreaterThan(out[(20 * 64 + 32) * 4 + 1])
  })
})
