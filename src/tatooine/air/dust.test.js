import { describe, expect, it } from 'vitest'
import { dustDevils, saltation, SALTATION_THRESHOLD } from './dust.js'

describe('blowing sand', () => {
  it('lies still below the threshold and streams harder with the cube of the wind past it', () => {
    expect(saltation(SALTATION_THRESHOLD - 0.1)).toBe(0)
    expect(saltation(8)).toBeGreaterThan(0)
    expect(saltation(12) / saltation(9)).toBeGreaterThan(2.5)
    expect(saltation(20)).toBeCloseTo(1, 6)
    expect(saltation(40)).toBe(1)
  })
})

describe('dust devils', () => {
  const hot = { shimmer: 0.9 }
  const calm = { windSpeed: 3, wind: [1, 0, 0] }
  const count = (heat, weather) => {
    let n = 0
    for (let t = 1.8e9; t < 1.8e9 + 6 * 3600; t += 300) n += dustDevils(t, 'tatooine', heat, weather, [0, 0]).length
    return n
  }

  it('rise on hot, still afternoons', () => {
    expect(count(hot, calm)).toBeGreaterThan(20)
  })

  it('never in cool air or a strong wind', () => {
    expect(count({ shimmer: 0.1 }, calm)).toBe(0)
    expect(count(hot, { windSpeed: 12, wind: [1, 0, 0] })).toBe(0)
  })

  it('are the same for every player, and look the same from two nearby places', () => {
    const a = dustDevils(1.8e9 + 1234, 'tatooine', hot, calm, [0, 0])
    expect(dustDevils(1.8e9 + 1234, 'tatooine', hot, calm, [0, 0])).toEqual(a)
    const b = dustDevils(1.8e9 + 1234, 'tatooine', hot, calm, [500, 0], 8000)
    for (const d of a) expect(b.some((e) => e.x === d.x && e.z === d.z)).toBe(true)
  })

  it('are a few metres to fifteen across and up to 300 m tall, and drift with the wind', () => {
    for (let t = 1.8e9; t < 1.8e9 + 3600; t += 60) {
      for (const d of dustDevils(t, 'tatooine', hot, calm, [0, 0])) {
        expect(d.radius).toBeGreaterThanOrEqual(3)
        expect(d.radius).toBeLessThanOrEqual(15)
        expect(d.height).toBeLessThanOrEqual(300)
        expect(d.strength).toBeGreaterThanOrEqual(0)
        expect(d.strength).toBeLessThanOrEqual(1)
      }
    }
  })
})
