import { describe, expect, it } from 'vitest'
import { fly, lookDirection, viewFrom, VIEWS } from './view.js'

describe('the Tatooine view', () => {
  it('starts at the pan by default, at a standing eye, in High', () => {
    const v = viewFrom(new URLSearchParams(''))
    expect(v).toMatchObject({ ...VIEWS.pan, quality: 'high', pin: null, walk: false })
    expect(viewFrom(new URLSearchParams('walk=1')).walk).toBe(true)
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
    expect(viewFrom(new URLSearchParams('pin=storm&after=110')).after).toBe(110)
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

describe('walking on Tatooine', () => {
  const flat = () => [0, 0, 1, 0]
  // a slope rising to the north (-z) at `deg`
  const slope = (deg) => () => {
    const t = Math.tan((deg * Math.PI) / 180), k = 1 / Math.hypot(t, 1)
    return [0, 0, k, t * k]
  }
  it('walks at a person’s pace and runs with shift', async () => {
    const { walk, WALK } = await import('./view.js')
    const w = walk({ x: 0, z: 0, yaw: 0 }, new Set(['KeyW']), 1, flat)
    expect(-w.z).toBeCloseTo(WALK.pace, 5)
    const r = walk({ x: 0, z: 0, yaw: 0 }, new Set(['KeyW', 'ShiftLeft']), 1, flat)
    expect(-r.z).toBeCloseTo(WALK.run, 5)
  })
  it('is slow going uphill in sand', async () => {
    const { walk, WALK } = await import('./view.js')
    const up = walk({ x: 0, z: 0, yaw: 0 }, new Set(['KeyW']), 1, slope(20))
    expect(-up.z).toBeLessThan(WALK.pace * 0.6)
    expect(-up.z).toBeGreaterThan(0)
  })
  it('slides down a slip face steeper than the angle of repose, even standing still', async () => {
    const { walk } = await import('./view.js')
    const s = walk({ x: 0, z: 0, yaw: 0 }, new Set(), 1, slope(36))
    expect(s.z).toBeGreaterThan(0) // downhill is south (+z)
    const calm = walk({ x: 0, z: 0, yaw: 0 }, new Set(), 1, slope(20))
    expect(calm.z).toBe(0)
  })
  it('bobs the eye with the stride, and not at rest', async () => {
    const { walk, WALK } = await import('./view.js')
    const still = walk({ x: 0, z: 0, yaw: 0, stride: 0.25 }, new Set(), 0.1, flat)
    expect(still.bob).toBe(0)
    const going = walk({ x: 0, z: 0, yaw: 0, stride: 0 }, new Set(['KeyW']), WALK.stride / 4 / WALK.pace, flat)
    expect(going.bob).toBeCloseTo(WALK.bob, 5)
  })
})
