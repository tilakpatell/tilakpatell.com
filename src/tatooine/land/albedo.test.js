import { describe, expect, it } from 'vitest'
import { ALBEDO, GROUND_MEAN_ALBEDO, luminance, saturation } from './albedo.js'

describe('Tatooine ground albedo', () => {
  it('keeps the landing view pale: a mean of 0.45 to 0.55', () => {
    expect(GROUND_MEAN_ALBEDO).toBeGreaterThan(0.45)
    expect(GROUND_MEAN_ALBEDO).toBeLessThan(0.55)
  })
  it('keeps the pan, the sand and the gully rock low in saturation', () => {
    for (const k of ['hardpan', 'sand', 'softRock']) expect(saturation(ALBEDO[k])).toBeLessThan(0.42)
  })
  it('keeps every colour a physical reflectance', () => {
    for (const c of Object.values(ALBEDO)) for (const v of c) expect(v).toBeGreaterThan(0.1), expect(v).toBeLessThan(0.8)
  })
  it('makes the far dune cores the darker, redder sand', () => {
    expect(luminance(ALBEDO.oldSand)).toBeLessThan(luminance(ALBEDO.sand))
    expect(saturation(ALBEDO.oldSand)).toBeGreaterThan(saturation(ALBEDO.sand))
  })
})
