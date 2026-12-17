import { describe, expect, it } from 'vitest'
import { lifeNear, RANGE } from './herds.js'

const T = 1_800_000_000
const day = { hour: 13, shimmer: 0.7, storm: 0 }

describe('life on Tatooine', () => {
  it('is the same for every player', () => {
    expect(lifeNear(T, 'tatooine', [0, 0], day)).toEqual(lifeNear(T, 'tatooine', [0, 0], day))
  })

  it('has banthas in herds and birds in the sky on a hot day, somewhere within a few kilometres', () => {
    const kinds = new Set()
    for (let k = 0; k < 20; k++) for (const a of lifeNear(T + k * 3600, 'tatooine', [k * 5000, 0], day)) kinds.add(a.kind)
    expect(kinds.has('bantha')).toBe(true)
    expect(kinds.has('carrion-bird')).toBe(true)
    expect(kinds.has('dewback')).toBe(true)
  })

  it('keeps every animal at a distance it reads at, never under the camera', () => {
    for (let k = 0; k < 10; k++) {
      for (const a of lifeNear(T + k * 1000, 'tatooine', [100, -300], day)) {
        const d = Math.hypot(a.x - 100, a.z + 300)
        expect(d).toBeGreaterThanOrEqual(RANGE[a.kind][0])
        expect(d).toBeLessThanOrEqual(RANGE[a.kind][1])
      }
    }
  })

  it('shelters in a storm', () => {
    expect(lifeNear(T, 'tatooine', [0, 0], { ...day, storm: 0.9 })).toEqual([])
  })

  it('moves smoothly: a herd drifts a little in a minute, a bird glides on its ring', () => {
    const a = lifeNear(T, 'tatooine', [0, 0], day)
    const b = lifeNear(T + 2, 'tatooine', [0, 0], day)
    for (const x of a) {
      const y = b.find((z) => z.id === x.id)
      if (!y) continue
      const step = Math.hypot(y.x - x.x, y.z - x.z)
      expect(step).toBeLessThan(x.kind === 'carrion-bird' ? 30 : 2)
    }
  })

  it('keeps off ground the land rules out', () => {
    const none = lifeNear(T, 'tatooine', [0, 0], { ...day, allowed: (kind) => kind === 'carrion-bird' })
    expect(none.every((a) => a.kind === 'carrion-bird')).toBe(true)
  })
})
