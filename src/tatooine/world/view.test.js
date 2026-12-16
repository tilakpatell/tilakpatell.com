import { describe, expect, it } from 'vitest'
import { fly, lookDirection, viewFrom, VIEWS } from './view.js'

describe('the Tatooine view', () => {
  it('starts at the pan by default, at a standing eye, in High', () => {
    const v = viewFrom(new URLSearchParams(''))
    expect(v).toMatchObject({ ...VIEWS.pan, quality: 'high', pin: null })
  })
  it('takes a named view and lets numbers override it, clamped', () => {
    const v = viewFrom(new URLSearchParams('view=km&yaw=45&pitch=-120&q=ultra'))
    expect(v.eye).toBe(1000)
    expect(v.yaw).toBe(45)
    expect(v.pitch).toBe(-89.9)
    expect(v.quality).toBe('ultra')
  })
  it('takes a proof moment it knows, and no other', () => {
    expect(viewFrom(new URLSearchParams('pin=sunset')).pin).toBe('sunset')
    expect(viewFrom(new URLSearchParams('pin=dawn')).pin).toBe(null)
  })
  it('takes a proof’s instant, and none by default so the sky runs on world time', () => {
    expect(viewFrom(new URLSearchParams('t=1800000000')).t).toBe(1800000000)
    expect(viewFrom(new URLSearchParams('')).t).toBe(null)
  })
  it('ignores a quality it does not know', () => {
    expect(viewFrom(new URLSearchParams('q=potato')).quality).toBe('high')
  })
  it('looks north at yaw 0 and east at yaw 90', () => {
    const n = lookDirection(0, 0), e = lookDirection(90, 0)
    expect(n[2]).toBeCloseTo(-1)
    expect(e[0]).toBeCloseTo(1)
  })
  it('flies forward along the look, faster the higher it is', () => {
    const low = fly({ x: 0, z: 0, eye: 2, yaw: 0 }, new Set(['KeyW']), 1)
    const high = fly({ x: 0, z: 0, eye: 1000, yaw: 0 }, new Set(['KeyW']), 1)
    expect(low[1]).toBeLessThan(0)
    expect(Math.abs(high[1])).toBeGreaterThan(Math.abs(low[1]) * 50)
  })
  it('never flies below the ground', () => {
    const [, , eye] = fly({ x: 0, z: 0, eye: 0.4, yaw: 0 }, new Set(['KeyQ']), 5)
    expect(eye).toBeGreaterThanOrEqual(0.3)
  })
})
