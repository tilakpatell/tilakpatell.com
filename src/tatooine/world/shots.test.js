import { describe, expect, it } from 'vitest'
import { ALIASES, shotCamera, STUBS, yawPitch } from './shots.js'
import { originFor } from './origin.js'

describe('the shot cameras', () => {
  it('finds the four judged shots by their aliases and any camera by its name', () => {
    for (const [alias, name] of Object.entries(ALIASES)) expect(shotCamera(alias)).toBe(STUBS[name])
    expect(shotCamera('far')).toBe(STUBS.far)
    expect(shotCamera('nowhere')).toBeNull()
    expect(shotCamera(null)).toBeNull()
  })

  it('turns a forward into view.js yaw and pitch (yaw 0 north, 90 east)', () => {
    expect(yawPitch([0, 0, -1]).yaw).toBeCloseTo(0)
    expect(yawPitch([1, 0, 0]).yaw).toBeCloseTo(90)
    expect(yawPitch([0, -1, 0]).pitch).toBeCloseTo(-90)
  })
})

describe('the drawing origin', () => {
  it('snaps to whole cells, so a shader position stays within half a cell', () => {
    expect(originFor([5380, 107.6, -1560])).toEqual([5120, 0, -2048])
    const p = [-14000, 38000, 48000]
    originFor(p).forEach((o, i) => expect(Math.abs(p[i] - o)).toBeLessThanOrEqual(512))
  })
})
