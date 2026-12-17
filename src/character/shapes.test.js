import { describe, expect, it } from 'vitest'
import { closestOn, rayHit } from './shapes.js'

describe('the solids’ shapes, seen from above', () => {
  const out = [0, 0]

  it('finds the nearest point of a circle, a box and a wall', () => {
    expect(closestOn({ kind: 'circle', x: 0, z: 0, r: 1 }, 3, 0, out)).toBeCloseTo(2, 12)
    expect(out).toEqual([1, 0])
    expect(closestOn({ kind: 'box', x: 0, z: 0, hx: 1, hz: 2 }, 3, 3, out)).toBeCloseTo(Math.hypot(2, 1), 12)
    expect(out).toEqual([1, 2])
    expect(closestOn({ kind: 'wall', ax: -1, az: 0, bx: 1, bz: 0 }, 0.5, 2, out)).toBeCloseTo(2, 12)
    expect(out).toEqual([0.5, 0])
    expect(closestOn({ kind: 'wall', ax: -1, az: 0, bx: 1, bz: 0 }, 3, 0, out)).toBeCloseTo(2, 12)
  })

  it('reads a box turned by its yaw', () => {
    const d = closestOn({ kind: 'box', x: 0, z: 0, hx: 2, hz: 0.5, yaw: Math.PI / 2 }, 0, 3, out)
    expect(d).toBeCloseTo(1, 9)
  })

  it('gives a negative distance from inside a circle or a box', () => {
    expect(closestOn({ kind: 'circle', x: 0, z: 0, r: 1 }, 0.5, 0, out)).toBeCloseTo(-0.5, 12)
    expect(closestOn({ kind: 'box', x: 0, z: 0, hx: 1, hz: 1 }, 0.8, 0, out)).toBeCloseTo(-0.2, 12)
    expect(out[0]).toBeCloseTo(1, 12)
  })

  it('finds where a ray first comes within a distance of a solid', () => {
    expect(rayHit({ kind: 'wall', ax: -5, az: 2, bx: 5, bz: 2 }, 0, 0, 0, 1, 10, 0)).toBeCloseTo(2, 9)
    expect(rayHit({ kind: 'wall', ax: -5, az: 2, bx: 5, bz: 2 }, 0, 0, 0, 1, 10, 0.25)).toBeCloseTo(1.75, 9)
    expect(rayHit({ kind: 'circle', x: 0, z: 4, r: 1 }, 0, 0, 0, 1, 10, 0)).toBeCloseTo(3, 9)
    expect(rayHit({ kind: 'box', x: 0, z: 4, hx: 1, hz: 1 }, 0, 0, 0, 1, 10, 0)).toBeCloseTo(3, 9)
    expect(rayHit({ kind: 'circle', x: 5, z: 4, r: 1 }, 0, 0, 0, 1, 10, 0)).toBe(Infinity)
    expect(rayHit({ kind: 'circle', x: 0, z: 40, r: 1 }, 0, 0, 0, 1, 10, 0)).toBe(Infinity)
  })
})
