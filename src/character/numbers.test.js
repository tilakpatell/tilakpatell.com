import { describe, expect, it } from 'vitest'
import { NUMBERS, TURN_RATE, jumpSpeed } from './numbers.js'

describe('the one set of numbers', () => {
  it('holds the design’s speeds, in metres a second', () => {
    expect(NUMBERS.speed).toEqual({ walk: 1.4, run: 3.4, sprint: 6 })
  })

  it('is frozen all the way down, so no ground changes it for another', () => {
    expect(Object.isFrozen(NUMBERS)).toBe(true)
    for (const v of Object.values(NUMBERS)) if (typeof v === 'object') expect(Object.isFrozen(v)).toBe(true)
    expect(() => {
      'use strict'
      NUMBERS.speed.walk = 9
    }).toThrow()
  })

  it('reaches 90% of a run within 0.3 s and stops from a run within 0.25 s', () => {
    const { accel, brake } = NUMBERS.weight
    expect((0.9 * NUMBERS.speed.run) / accel).toBeLessThanOrEqual(NUMBERS.weight.reach)
    expect(NUMBERS.speed.run / brake).toBeLessThanOrEqual(NUMBERS.weight.stop)
    expect(NUMBERS.speed.sprint / brake).toBeLessThanOrEqual(NUMBERS.weight.stopSprint)
    expect(NUMBERS.raised).toBe(2.4)
  })

  it('turns the body at 720° a second', () => {
    expect(TURN_RATE).toBeCloseTo(4 * Math.PI, 12)
  })

  it('jumps half a metre under true gravity', () => {
    const v = jumpSpeed()
    expect((v * v) / (2 * NUMBERS.body.gravity)).toBeCloseTo(0.5, 12)
  })

  it('keeps the body able to pass a 0.9 m door and not a 0.6 m gap', () => {
    expect(2 * NUMBERS.body.radius).toBeLessThan(0.9)
    expect(2 * NUMBERS.body.radius).toBeGreaterThan(0.6)
  })

  it('frames the camera as the design says', () => {
    const c = NUMBERS.camera
    expect(c.fov).toBeCloseTo((45 * Math.PI) / 180, 12)
    expect(c.distance).toBe(3.2)
    expect(c.shoulder).toBeGreaterThan(0)
    expect(c.aim.distance).toBe(1.6)
    expect(c.aim.fov).toBeCloseTo((38 * Math.PI) / 180, 12)
  })
})
