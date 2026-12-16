import { describe, expect, it } from 'vitest'
import { aerial, visibility } from './aerial.js'
import { airParams } from '../sky/air.js'

const hue = ([r, g, b]) => {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  if (max === min) return 0
  let h
  if (max === r) h = ((g - b) / (max - min)) % 6
  else if (max === g) h = (b - r) / (max - min) + 2
  else h = (r - g) / (max - min) + 4
  return ((h * 60) + 360) % 360
}
const sun = { direction: [0, 0.9, -0.436], light: [100000, 95000, 85000] }
const opts = (aod = 0.1, absorption = 0.07) => ({ air: airParams({ aod, absorption }), suns: [sun], second: [2000, 2200, 2600] })
// a red-brown rock lit at noon, in the same units
const rock = [0.35 * 30000, 0.22 * 30000, 0.14 * 30000]
const view = [0, -0.05, -0.9987]

describe('aerial perspective near the ground', () => {
  it('leaves a thing inside 100 m its own colour, within 10% of hue (the bar, 7774508180)', () => {
    const a = aerial(rock, 100, view, opts())
    // 10% of the hue circle
    expect(Math.abs(hue(a.color) - hue(rock))).toBeLessThan(36)
    expect(a.transmittance[1]).toBeGreaterThan(0.98)
  })

  it('on a clear day lets mountains 20 km off show, bluer and paler', () => {
    const a = aerial(rock, 20000, view, opts())
    expect(a.transmittance[1]).toBeGreaterThan(0.1)
    expect(a.transmittance[1]).toBeLessThan(0.6)
    expect(a.color[2] / a.color[0]).toBeGreaterThan(rock[2] / rock[0])
  })

  it('in a sandstorm hides everything past a few hundred metres, in brown', () => {
    const storm = opts(14, 0.25)
    const v = visibility(storm.air)
    expect(v).toBeGreaterThan(150)
    expect(v).toBeLessThan(800)
    const a = aerial([0, 0, 0], 2000, view, { ...storm, suns: [{ ...sun, light: [3000, 2200, 1200] }] })
    expect(a.color[0]).toBeGreaterThan(a.color[2])
  })
})

describe('inside a haboob', () => {
  it('a full storm leaves about 50 m of sight, and a thing 200 m off is gone in brown', () => {
    // inside a storm the diffuse light is already reddened by its load
    const o = { ...opts(), second: [3000, 2200, 1200], storm: 0.08 }
    const at50 = aerial(rock, 50, view, o).transmittance[1]
    expect(at50).toBeGreaterThan(0.005)
    expect(at50).toBeLessThan(0.05)
    const far = aerial(rock, 200, view, o)
    expect(far.transmittance[1]).toBeLessThan(1e-6)
    expect(far.color[0]).toBeGreaterThan(far.color[2])
  })
})
