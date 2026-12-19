import { describe, expect, it } from 'vitest'
import { byteWind, WIND_TOWARD, windFromBytes } from '../air/wind.js'
import { chart } from './chart.js'
import { MASK_SAMPLES, PLANET_SETS } from './planetSurface.js'
import { SAMPLES } from './tiles.js'
import { sampleWind, v003Surface } from './v003Surface.js'

// one tile everywhere, each half plane a constant: weatherWear is packV003's (varnish, ledge, wind speed, wear_dust)
const SIZE = 4
const plane = (rgba, width = SIZE / 2) => Uint8Array.from({ length: width ** 2 * 4 }, (_, i) => rgba[i % 4])
const tileOf = (extra = {}) => ({
  size: SIZE, address: { level: 0, face: 0, row: 0, column: 0 },
  masks0: plane([200, 30, 20, 10]), masks1: plane([40, 50, 60, 70]),
  weatherWear: plane([90, 80, 110, 33]), horizonAO: plane([255, 250, 128, 128]),
  categoricalId: new Uint8Array(SIZE ** 2).fill(0x31), ...extra,
})

const points = new Float64Array(SAMPLES ** 2 * 2)
const frame = chart()
const read = (tile, heights, step) => v003Surface(SIZE, () => tile)(points, 0, frame, heights, step)
const at = (buffer, pixel) => [...buffer.slice(pixel * 4, pixel * 4 + 4)]

describe('the packed planet surface', () => {
  it('passes all four wear channels through from a version 4 tile, and the fresh breaks with them', () => {
    const { weather, masks } = read(tileOf({ wear: plane([12, 140, 77, 64]) }))
    const pixelCount = MASK_SAMPLES ** 2
    // wear_dust, wear_streak, wear_drift, varnish: none of them zeroed
    expect(at(weather, 0)).toEqual([12, 140, 77, 90])
    expect(at(weather, pixelCount - 1)).toEqual([12, 140, 77, 90])
    // deposit, fresh, shelter, bed
    expect(at(masks, 2 * pixelCount)).toEqual([70, 64, 0, 0])
    expect(masks).toHaveLength(pixelCount * PLANET_SETS.length * 4)
  })

  it('keeps a version 3 tile as it was: its dust and varnish, and no streaks or drift it never carried', () => {
    const { weather, masks } = read(tileOf())
    const pixelCount = MASK_SAMPLES ** 2
    expect(at(weather, 5)).toEqual([33, 0, 0, 90])
    expect(at(masks, 0)).toEqual([200, 50, 10, 30])
    expect(at(masks, pixelCount)).toEqual([60, 40, 80, 90])
    expect(at(masks, 3 * pixelCount)).toEqual([20, 0, 0, 110])
  })

  it('carries a version 4 tile’s own winds', () => {
    const { wind } = read(tileOf({ wind: plane([20, 230, 128, 255]) }))
    expect(at(wind, 7)).toEqual([20, 230, 128, 255])
  })

  it('falls back to the region’s wind, toward 70°, turned along the contour where the ground slopes', () => {
    const flat = read(tileOf()).wind
    const w = windFromBytes(flat[0], flat[1])
    expect(w[0]).toBeCloseTo(WIND_TOWARD[0], 1)
    expect(w[1]).toBeCloseTo(WIND_TOWARD[1], 1)
    expect(at(flat, 0).slice(2)).toEqual(at(flat, 0).slice(0, 2))
    // a slope rising to the east at 1 in 1: the wind's eastward push is turned along the contour (north-south)
    const heights = Float32Array.from({ length: SAMPLES ** 2 }, (_, q) => (q % SAMPLES) * 2)
    const steep = read(tileOf(), heights, 2).wind
    const s = windFromBytes(steep[40], steep[41])
    expect(Math.abs(s[0])).toBeLessThan(Math.abs(WIND_TOWARD[0]))
    expect(Math.hypot(...s)).toBeCloseTo(1, 5)
    expect(byteWind(steep[41])).toBeGreaterThan(0)
  })

  it('reads the slope from the height grid by central differences, clamped at its edges', () => {
    const heights = new Float32Array(SAMPLES ** 2)
    expect(sampleWind(heights, 2, 0, 0)).toEqual([WIND_TOWARD[0], WIND_TOWARD[1]])
    expect(sampleWind(null, 0, 3, 3)).toEqual([WIND_TOWARD[0], WIND_TOWARD[1]])
    const ridge = Float32Array.from({ length: SAMPLES ** 2 }, (_, q) => Math.floor(q / SAMPLES) * 3)
    const w = sampleWind(ridge, 1, SAMPLES - 1, 10)
    expect(Math.abs(w[1])).toBeLessThan(Math.abs(WIND_TOWARD[1]))
  })
})
