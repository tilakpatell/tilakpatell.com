import { describe, expect, it } from 'vitest'
import tatooine from './tatooine.js'

describe('Tatooine’s preset', () => {
  it('is a dry world: no ocean, old basins dry below the uplands', () => {
    expect(tatooine.sea.none).toBe(true)
    expect(tatooine.sea.basins).toBeGreaterThan(0)
    expect(tatooine.sea.basins).toBeLessThan(1)
    const [lo, hi] = tatooine.sea.floor
    expect(lo).toBeLessThan(hi)
    expect(hi).toBeLessThan(0)
  })
  it('is versioned, frozen, and has tablelands and arid rivers', () => {
    expect(Number.isInteger(tatooine.version)).toBe(true)
    expect(Object.isFrozen(tatooine)).toBe(true)
    expect(tatooine.plateaus.share).toBeGreaterThan(0)
    expect(tatooine.erosion.K).toBeLessThan(5e-7)
    for (const h of tatooine.heroes) expect(h).toEqual(expect.objectContaining({ name: expect.any(String), lat: expect.any(Number), lon: expect.any(Number), km: expect.any(Number) }))
  })
})
