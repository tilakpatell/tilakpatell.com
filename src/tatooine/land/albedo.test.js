import { describe, expect, it } from 'vitest'
import { ALBEDO, GROUND_MEAN_ALBEDO, MEASURED, ROCK_BEDS, luminance, saturation } from './albedo.js'

// Sentinel-2's p10 and p90 for each measured surface (the ground-truth lane's targets.json)
const SPREAD = {
  sand: [[0.465, 0.292, 0.174], [0.523, 0.315, 0.185]],
  hardpan: [[0.373, 0.244, 0.145], [0.439, 0.283, 0.185]],
  saltCrust: [[0.311, 0.231, 0.163], [0.357, 0.265, 0.194]],
  rock: [[0.219, 0.14, 0.099], [0.383, 0.27, 0.184]],
  varnish: [[0.207, 0.12, 0.079], [0.316, 0.218, 0.14]],
}

describe('Tatooine ground albedo', () => {
  it('meters the landing view at the measured ground: a mean of 0.26 to 0.33', () => {
    expect(GROUND_MEAN_ALBEDO).toBeGreaterThan(0.26)
    expect(GROUND_MEAN_ALBEDO).toBeLessThan(0.33)
  })
  it('keeps the sand, the plain, the crust, the rock and the varnish inside their measured spread', () => {
    for (const [k, [lo, hi]] of Object.entries(SPREAD)) {
      MEASURED[k].forEach((v, i) => {
        expect(v).toBeGreaterThanOrEqual(lo[i])
        expect(v).toBeLessThanOrEqual(hi[i])
      })
    }
  })
  it('keeps every ground warm (red over green over blue) and never grey, and a physical reflectance', () => {
    for (const c of [...Object.values(ALBEDO), ...Object.values(ROCK_BEDS)]) {
      expect(c[0]).toBeGreaterThan(c[1])
      expect(c[1]).toBeGreaterThan(c[2])
      expect(saturation(c)).toBeGreaterThan(0.25)
      for (const v of c) expect(v).toBeGreaterThan(0.03), expect(v).toBeLessThan(0.8)
    }
  })
  it('steps the sandstone beds inside the rocky sites’ spread, and the varnish darker than the stone', () => {
    const [lo, hi] = SPREAD.rock
    for (const k of ['pale', 'median', 'rust', 'purple']) {
      expect(ROCK_BEDS[k][0]).toBeGreaterThanOrEqual(lo[0] - 0.01)
      expect(ROCK_BEDS[k][0]).toBeLessThanOrEqual(hi[0])
    }
    expect(luminance(ROCK_BEDS.varnishDense)).toBeLessThan(luminance(ROCK_BEDS.varnishThin))
    expect(luminance(ROCK_BEDS.varnishThin)).toBeLessThan(luminance(ROCK_BEDS.purple))
  })
  it('makes the far dune cores the darker, redder sand', () => {
    expect(luminance(ALBEDO.oldSand)).toBeLessThan(luminance(ALBEDO.sand))
    expect(saturation(ALBEDO.oldSand)).toBeGreaterThan(saturation(ALBEDO.sand))
  })
})
