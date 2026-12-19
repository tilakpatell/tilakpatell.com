import { describe, expect, it } from 'vitest'
import { checkGround } from '../../character/ground.js'
import { faceOf, UNDERFOOT } from './face.js'

// a ground as Tatooine's land hands it: sample(x, z, out) → [h, nx, ny, nz]; share(name, x, z)
const tilted = (shares = {}) => ({
  sample: (x, z, out = [0, 0, 0, 0]) => {
    const k = 1 / Math.hypot(0.25, 1)
    out[0] = 10 + 0.25 * z
    out[1] = 0
    out[2] = k
    out[3] = -0.25 * k
    return out
  },
  share: (name) => shares[name] ?? 0,
})

describe('Tatooine’s land as the character’s ground', () => {
  it('is a ground the character takes', () => {
    expect(checkGround(faceOf(tilted()))).toEqual([])
  })

  it('hands on the height and the normal as the land has them', () => {
    const f = faceOf(tilted())
    expect(f.heightAt(3, 4, 0)).toBe(11)
    const n = f.normalAt(3, 4, 11, [0, 0, 0])
    expect(n[1]).toBeCloseTo(1 / Math.hypot(0.25, 1), 12)
    expect(n[2]).toBeLessThan(0)
  })

  it('says what is underfoot from the land’s classes: sand, rock or hard ground', () => {
    expect(faceOf(tilted({ sand: 0.8 })).underfoot(0, 0)).toBe(UNDERFOOT.sand)
    expect(faceOf(tilted({ sandstone: 0.7 })).underfoot(0, 0)).toBe(UNDERFOOT.rock)
    expect(faceOf(tilted({ softRock: 0.6 })).underfoot(0, 0)).toBe(UNDERFOOT.rock)
    expect(faceOf(tilted({ reg: 1 })).underfoot(0, 0)).toBe(UNDERFOOT.hard)
    expect(UNDERFOOT.sand.grip).toBeCloseTo(Math.tan((32 * Math.PI) / 180), 12)
  })
})
