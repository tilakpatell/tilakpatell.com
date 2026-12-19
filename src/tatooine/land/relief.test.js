import { describe, expect, it } from 'vitest'
import { RELIEF_DEPTH_M, reliefDepths } from './relief.js'

describe('relief depths', () => {
  it('gives each layer its set depth, a fallback for the unknown', () => {
    expect(reliefDepths(['gravel', 'nope'])).toEqual([0.06, 0.03])
  })

  it('keeps every set between 5 mm and 20 cm', () => {
    for (const d of Object.values(RELIEF_DEPTH_M)) {
      expect(d).toBeGreaterThanOrEqual(0.005)
      expect(d).toBeLessThanOrEqual(0.2)
    }
  })
})
