import { describe, expect, it } from 'vitest'
import { brighterThan, skyRotation, starCatalogue, starLux, toWorld } from './stars.js'
import { LATITUDE_DEG } from './suns.js'

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

describe('the stars', () => {
  const stars = starCatalogue('tatooine')

  it('are the same for every player', () => {
    expect(starCatalogue('tatooine', 50)).toEqual(starCatalogue('tatooine', 50))
  })

  it('count by magnitude as a real naked-eye sky does', () => {
    const bright = stars.filter((s) => s.magnitude < 1).length
    const third = stars.filter((s) => s.magnitude < 3).length
    expect(bright).toBeGreaterThan(5)
    expect(bright).toBeLessThan(40)
    expect(third).toBeGreaterThan(brighterThan(3) * 0.7)
    expect(third).toBeLessThan(brighterThan(3) * 1.3)
  })

  it('give a magnitude-zero star about 2.5 microlux', () => {
    expect(starLux(0)).toBeCloseTo(2.54e-6, 9)
    expect(starLux(5) / starLux(0)).toBeCloseTo(0.01, 6)
  })

  it('turn about a pole that stands still at the latitude, in the north', () => {
    const pole = toWorld([0, 0, 1], skyRotation(1000))
    expect(toWorld([0, 0, 1], skyRotation(50000))).toEqual(pole)
    expect((Math.asin(pole[1]) * 180) / Math.PI).toBeCloseTo(LATITUDE_DEG, 6)
    expect(pole[2]).toBeLessThan(0)
  })

  it('keep their angles to each other (a rotation, not a mirror)', () => {
    const m = skyRotation(777)
    const a = toWorld(stars[0].dir, m)
    const b = toWorld(stars[1].dir, m)
    expect(dot(a, b)).toBeCloseTo(dot(stars[0].dir, stars[1].dir), 9)
    const ex = toWorld([1, 0, 0], m)
    const ey = toWorld([0, 1, 0], m)
    const ez = toWorld([0, 0, 1], m)
    const cross = [ex[1] * ey[2] - ex[2] * ey[1], ex[2] * ey[0] - ex[0] * ey[2], ex[0] * ey[1] - ex[1] * ey[0]]
    expect(dot(cross, ez)).toBeCloseTo(1, 9)
  })

  it('rise in the east and set in the west, as the suns do', () => {
    // an equator star when it stands high in the south moves westward (−x)
    for (let t = 0; t < 82800; t += 600) {
      const m = skyRotation(t)
      const p = toWorld([1, 0, 0], m)
      if (p[1] > 0.3 && Math.abs(p[0]) < 0.3) {
        const q = toWorld([1, 0, 0], skyRotation(t + 300))
        expect(q[0]).toBeLessThan(p[0])
      }
    }
  })
})
