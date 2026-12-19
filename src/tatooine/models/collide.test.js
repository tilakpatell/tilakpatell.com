import { describe, expect, it } from 'vitest'
import { boxPlanes, planesToWorld, pushOut } from './collide.js'
import { composeInto } from './pack.js'
import { toAndFro } from './people.js'

describe('the person walks to and fro', () => {
  it('out along the path, then back', () => {
    expect(toAndFro(3, 8)).toEqual({ along: 3, back: false })
    expect(toAndFro(11, 8)).toEqual({ along: 5, back: true })
    expect(toAndFro(15, 8)).toEqual({ along: 1, back: true })
    expect(toAndFro(19, 8)).toEqual({ along: 3, back: false })
  })
})

// a house-sized box, 8 x 6 x 10 m, standing on the ground at the origin
const house = boxPlanes([0, 3, 0], [4, 3, 5])

describe('collision', () => {
  it('leaves a walker outside alone', () => {
    const r = pushOut([10, 0, 0], {}, [house])
    expect(r.pushed).toBe(false)
    expect(r.p).toEqual([10, 0, 0])
  })

  it('pushes a walker out through the nearest wall', () => {
    const r = pushOut([3.9, 0, 0], { radius: 0.3 }, [house])
    expect(r.pushed).toBe(true)
    expect(r.p[0]).toBeCloseTo(4.3, 5)
    expect(r.p[2]).toBe(0)
  })

  it('walks over what is lower than a step', () => {
    const kerb = boxPlanes([0, 0.1, 0], [1, 0.1, 1])
    expect(pushOut([0.5, 0, 0], {}, [kerb]).pushed).toBe(false)
  })

  it('a hull moved and turned with its instance stops the walker where it stands', () => {
    const e = composeInto(new Float32Array(16), 0, { p: [100, 50, -20], q: [0, Math.sin(Math.PI / 4), 0, Math.cos(Math.PI / 4)], s: [1, 1, 1] })
    const world = planesToWorld(house, e)
    // turned 90 degrees, the 10 m length runs along x: x 95..105, z -24..-16
    expect(pushOut([104, 50, -20], {}, [world]).pushed).toBe(true)
    const r = pushOut([100, 50, -16.1], { radius: 0.3 }, [world])
    expect(r.p[2]).toBeCloseTo(-15.7, 4)
    expect(pushOut([100, 50, -10], {}, [world]).pushed).toBe(false)
  })

  it('a scaled hull keeps its planes true', () => {
    const e = composeInto(new Float32Array(16), 0, { p: [0, 0, 0], q: [0, 0, 0, 1], s: [2, 1, 1] })
    const world = planesToWorld(house, e)
    expect(pushOut([7.9, 0, 0], {}, [world]).pushed).toBe(true)
    expect(pushOut([8.5, 0, 0], {}, [world]).pushed).toBe(false)
  })
})
