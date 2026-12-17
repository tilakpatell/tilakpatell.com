import { describe, expect, it } from 'vitest'
import { lambertPhase, MOONS, moonPositions } from './moons.js'
import { skyTime, TATOOINE_DAY_S } from './clock.js'

const at = (t) => moonPositions(t, skyTime(t, 'tatooine'))

describe('the three moons', () => {
  it('are Ghomrassen, Guermessa and Chenini', () => {
    expect(MOONS.map((m) => m.name)).toEqual(['Ghomrassen', 'Guermessa', 'Chenini'])
  })

  it('a full Lambert sphere is 1, a new one 0', () => {
    expect(lambertPhase(0)).toBeCloseTo(1, 9)
    expect(lambertPhase(Math.PI)).toBeCloseTo(0, 9)
  })

  it('a full Ghomrassen lights the desert about as our full moon does (0.1 to 0.4 lux)', () => {
    let best = 0
    for (let d = 0; d < 30; d += 0.05) best = Math.max(best, at(1.8e9 + d * TATOOINE_DAY_S)[0].illuminanceLux)
    expect(best).toBeGreaterThan(0.1)
    expect(best).toBeLessThan(0.4)
  })

  it('go through their phases over their months', () => {
    const lit = []
    for (let d = 0; d < 24; d += 1) lit.push(at(1.8e9 + d * TATOOINE_DAY_S)[0].illumination)
    expect(Math.max(...lit)).toBeGreaterThan(0.9)
    expect(Math.min(...lit)).toBeLessThan(0.1)
  })

  it('give unit directions and the same sky to everyone', () => {
    const a = at(1.8e9)
    for (const m of a) expect(Math.hypot(...m.direction)).toBeCloseTo(1, 9)
    expect(at(1.8e9)).toEqual(a)
  })
})
