import { describe, expect, it } from 'vitest'
import { inRange } from './check.js'
import { streetGain, streetWeights } from './street.js'

describe("Mos Eisley's street ground", () => {
  it('brings any scan to the street colour: chroma 1.22/0.72, luminance 0.27', () => {
    const mean = [0.2507, 0.176, 0.1145]
    const g = streetGain(mean, [1.22, 0.72], 0.27)
    const c = mean.map((v, i) => v * g[i])
    expect(0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]).toBeCloseTo(0.27, 4)
    expect(c[0] / c[1]).toBeCloseTo(1.22, 4)
    expect(c[2] / c[1]).toBeCloseTo(0.72, 4)
    expect(inRange(c, 'ground').ok).toBe(true)
  })

  it('weights the scans by their masks and heights, the base everywhere', () => {
    const scans = [{ mask: null }, { mask: 'trodden' }, { mask: 'wall' }]
    const bare = streetWeights(scans, {}, [0.5, 0.5, 0.5])
    expect(bare[0]).toBeGreaterThan(0.99)
    const trodden = streetWeights(scans, { trodden: 1 }, [0.5, 0.5, 0.5])
    expect(trodden[1]).toBeGreaterThan(trodden[0])
    // a higher grain of the same mask wins
    const high = streetWeights(scans, { trodden: 0.6, wall: 0.6 }, [0.5, 0.9, 0.1])
    expect(high[1]).toBeGreaterThan(high[2])
    expect(high.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 3)
  })
})
