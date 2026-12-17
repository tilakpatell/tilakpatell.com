import { describe, expect, it } from 'vitest'
import { checkGround, crestGround, flatGround, slopeGround, solidsOf, stairGround } from './ground.js'

describe('the ground’s face', () => {
  it('passes the test grounds and names what a broken one lacks', () => {
    for (const g of [flatGround(), slopeGround(), stairGround(), crestGround()]) expect(checkGround(g)).toEqual([])
    expect(checkGround({ ...flatGround(), heightAt: 3 })).toContain('heightAt(x, z, near): a function')
    expect(checkGround({ ...flatGround(), underfoot: () => ({ kind: 'sand' }) })).toContain('underfoot(x, z): { kind, sink, grip } with sink and grip numbers')
    expect(checkGround(null)).toEqual(['ground: an object'])
  })

  it('gives a flat ground’s height and an upright normal', () => {
    const g = flatGround({ y: 2 })
    expect(g.heightAt(5, -3, 2)).toBe(2)
    expect(g.normalAt(5, -3, 2, [0, 0, 0])).toEqual([0, 1, 0])
    expect(g.underfoot(0, 0)).toEqual({ kind: 'rock', sink: 0, grip: 1 })
  })

  it('gives a slope that rises along +z at its angle, with its normal tilted back', () => {
    const g = slopeGround({ angle: Math.PI / 6 })
    expect(g.heightAt(0, 10, 0)).toBeCloseTo(10 * Math.tan(Math.PI / 6), 12)
    const n = g.normalAt(0, 0, 0, [0, 0, 0])
    expect(n[1]).toBeCloseTo(Math.cos(Math.PI / 6), 12)
    expect(n[2]).toBeCloseTo(-Math.sin(Math.PI / 6), 12)
  })

  it('gives a stair of treads, each a rise up, with flat treads', () => {
    const g = stairGround({ rise: 0.2, run: 0.3, from: 1 })
    expect(g.heightAt(0, 0.5, 0)).toBe(0)
    expect(g.heightAt(0, 1.1, 0)).toBeCloseTo(0.2, 12)
    expect(g.heightAt(0, 1.4, 0)).toBeCloseTo(0.4, 12)
    expect(g.normalAt(0, 1.1, 0, [0, 0, 0])).toEqual([0, 1, 0])
  })

  it('finds the solids near a point, nearest kinds alike, into the array it is handed', () => {
    const s = solidsOf([
      { kind: 'circle', x: 2, z: 0, r: 0.5 },
      { kind: 'box', x: 20, z: 0, hx: 1, hz: 1 },
      { kind: 'wall', ax: -1, az: 3, bx: 1, bz: 3 },
    ])
    const out = []
    expect(s.near(0, 0, 2, out)).toBe(1)
    expect(out[0].kind).toBe('circle')
    expect(s.near(0, 1, 2.5, out)).toBe(2)
    expect(s.near(19, 0, 0.1, out)).toBe(1)
    expect(out[0].kind).toBe('box')
  })
})
