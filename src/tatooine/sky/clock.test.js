import { describe, expect, it } from 'vitest'
import { TATOOINE_DAY_S, skyTime, hash01, smoothNoise1 } from './clock.js'

describe('the shared clock', () => {
  it('runs a 23 hour local day', () => {
    expect(TATOOINE_DAY_S).toBe(23 * 3600)
  })

  it('gives every player the same time from the same instant and seed', () => {
    const a = skyTime(1_800_000_000, 'tatooine')
    const b = skyTime(1_800_000_000, 'tatooine')
    expect(a).toEqual(b)
  })

  it('moves the time of day forward and wraps at the end of the day', () => {
    const a = skyTime(1_800_000_000, 7)
    const b = skyTime(1_800_000_000 + TATOOINE_DAY_S / 4, 7)
    const d = (b.dayFraction - a.dayFraction + 1) % 1
    expect(d).toBeCloseTo(0.25, 9)
    expect(b.day * TATOOINE_DAY_S + b.dayFraction * TATOOINE_DAY_S)
      .toBeCloseTo(a.day * TATOOINE_DAY_S + a.dayFraction * TATOOINE_DAY_S + TATOOINE_DAY_S / 4, 3)
    expect(a.dayFraction).toBeGreaterThanOrEqual(0)
    expect(a.dayFraction).toBeLessThan(1)
  })

  it('lets a pinned time of day override the clock (for proofs)', () => {
    expect(skyTime(123, 1, { hour: 11.5 }).hour).toBeCloseTo(11.5, 9)
  })

  it('has a seeded hash in [0, 1) and a smooth noise', () => {
    for (let i = 0; i < 200; i++) {
      const h = hash01(i, 'x')
      expect(h).toBeGreaterThanOrEqual(0)
      expect(h).toBeLessThan(1)
    }
    expect(hash01(3, 'a')).not.toBe(hash01(3, 'b'))
    // smooth: neighbours a small step apart differ by little
    for (let x = 0; x < 20; x += 0.37) {
      expect(Math.abs(smoothNoise1(x, 5) - smoothNoise1(x + 0.001, 5))).toBeLessThan(0.01)
    }
  })
})
