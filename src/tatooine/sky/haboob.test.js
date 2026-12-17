import { describe, expect, it } from 'vitest'
import { frontFromPin, haboobFront, stormHere } from './haboob.js'
import { STORM_WINDOW_H } from './weather.js'

const SEED = 'tatooine'
// the first storm in the clock's first hundred windows
function firstFront() {
  for (let h = 0; h < STORM_WINDOW_H * 100; h += 0.5) {
    const f = haboobFront(h * 3600, SEED)
    if (f) return { f, h }
  }
  return null
}

describe('a haboob', () => {
  it('comes now and then, as a front with a direction, a speed and a height', () => {
    const { f } = firstFront()
    expect(Math.hypot(f.dir[0], f.dir[1])).toBeCloseTo(1, 9)
    expect(f.speed).toBeGreaterThanOrEqual(10)
    expect(f.speed).toBeLessThanOrEqual(22)
    expect(f.height).toBeGreaterThanOrEqual(500)
    expect(f.height).toBeLessThanOrEqual(1600)
  })

  it('is the same front for every player', () => {
    const { h } = firstFront()
    expect(haboobFront(h * 3600, SEED)).toEqual(haboobFront(h * 3600, SEED))
  })

  it('sweeps across the land: a place downwind is reached later than one upwind', () => {
    const { f } = firstFront()
    const up = [-f.dir[0] * 5000, -f.dir[1] * 5000]
    const down = [f.dir[0] * 5000, f.dir[1] * 5000]
    const reached = (p) => {
      for (let t = f.tStart; t < f.tEnd; t += 10) if (stormHere(f, p[0], p[1], t) > 0.5) return t
      return Infinity
    }
    const a = reached(up)
    const b = reached(down)
    expect(a).toBeLessThan(b)
    // 10 km at the front's speed
    expect((b - a) * f.speed).toBeGreaterThan(8000)
    expect((b - a) * f.speed).toBeLessThan(12000)
  })

  it('has a sharp front: from clear air to the full storm inside a few hundred metres', () => {
    const { f } = firstFront()
    const t = f.tCross
    // at tCross the front stands at the origin
    expect(stormHere(f, f.dir[0] * 600, f.dir[1] * 600, t)).toBe(0)
    expect(stormHere(f, -f.dir[0] * 600, -f.dir[1] * 600, t)).toBeGreaterThan(0.95)
  })

  it('passes and leaves clear air behind it', () => {
    const { f } = firstFront()
    expect(stormHere(f, 0, 0, f.tEnd + 600)).toBe(0)
  })

  it('a proof pin stands the front a set distance upwind of the camera, coming at it', () => {
    const f = frontFromPin({ front: 2000 }, 1.8e9, [100, -50], [1, 0])
    expect(stormHere(f, 100, -50, 1.8e9)).toBe(0)
    expect(stormHere(f, 100 - 2500, -50, 1.8e9)).toBeGreaterThan(0.95)
    // it arrives in a couple of minutes
    expect(stormHere(f, 100, -50, 1.8e9 + 2000 / f.speed + 60)).toBeGreaterThan(0.5)
  })
})
