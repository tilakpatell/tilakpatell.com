import { describe, expect, it } from 'vitest'
import { solidsOf } from './ground.js'
import { meet, newMeeting } from './meet.js'
import { closestOn } from './shapes.js'
import { NUMBERS } from './numbers.js'

const R = NUMBERS.body.radius
const p = [0, 0]
const gap = (rows, x, z) => Math.min(...rows.map((s) => closestOn(s, x, z, p)))

// walks the body from (x, z) by (vx, vz) m/s for `seconds` at 60 frames a second,
// returning where it ends and the least clearance it had from every solid
function walk(rows, x, z, vx, vz, seconds, feet = 0) {
  const solids = solidsOf(rows), m = newMeeting()
  let least = Infinity
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    meet(x, z, vx / 60, vz / 60, R, solids, feet, m)
    x = m.x
    z = m.z
    least = Math.min(least, gap(rows, x, z))
  }
  return { x, z, least, m }
}

describe('the body against the solids', () => {
  const wall = { kind: 'wall', ax: -10, az: 2, bx: 10, bz: 2 }

  it('slides along a wall it walks into at a slant, kept a radius off it', () => {
    const { x, z, least } = walk([wall], 0, 0, 2, 2, 3)
    expect(z).toBeCloseTo(2 - R, 3)
    expect(x).toBeGreaterThan(5.5)
    expect(least).toBeGreaterThan(R - 1e-3)
  })

  it('never passes through a wall, however far it is asked to go in one step', () => {
    const solids = solidsOf([wall]), m = newMeeting()
    meet(0, 0, 0, 50, R, solids, 0, m)
    expect(m.z).toBeLessThan(2)
    expect(m.z).toBeCloseTo(2 - R, 3)
    expect(m.hits).toBe(1)
    expect(m.normal[1]).toBeCloseTo(-1, 6)
  })

  it('never sticks in a corner: pressed into one, it leaves the moment it is asked to', () => {
    const corner = [wall, { kind: 'wall', ax: 3, az: -10, bx: 3, bz: 10 }]
    const into = walk(corner, 0, 0, 3, 3, 3)
    expect(into.x).toBeCloseTo(3 - R, 3)
    expect(into.z).toBeCloseTo(2 - R, 3)
    const out = walk(corner, into.x, into.z, -1.4, 0, 1)
    expect(out.x).toBeCloseTo(into.x - 1.4, 2)
    const along = walk(corner, into.x, into.z, 0, -1.4, 1)
    expect(along.z).toBeCloseTo(into.z - 1.4, 2)
  })

  const doorway = (width) => [
    { kind: 'wall', ax: -10, az: 5, bx: -width / 2, bz: 5 },
    { kind: 'wall', ax: width / 2, az: 5, bx: 10, bz: 5 },
  ]

  it('lets the body through a 0.9 m doorway, even a little off its middle', () => {
    for (const x0 of [0, 0.05, -0.08]) {
      const { z, least } = walk(doorway(0.9), x0, 0, 0, 1.4, 8)
      expect(z).toBeGreaterThan(9)
      expect(least).toBeGreaterThan(R - 1e-3)
    }
  })

  it('does not let it through a 0.6 m gap', () => {
    const { z, least } = walk(doorway(0.6), 0, 0, 0, 3.4, 8)
    expect(z).toBeLessThan(5 - Math.sqrt(R * R - 0.3 * 0.3) + 1e-3)
    expect(least).toBeGreaterThan(R - 1e-3)
  })

  it('steps round another body met head on, never through it', () => {
    const other = { kind: 'circle', x: 0, z: 3, r: R, body: true }
    const { x, z, least } = walk([other], 0, 0, 0, 1.4, 6)
    expect(z).toBeGreaterThan(6)
    expect(Math.abs(x)).toBeLessThan(1.5)
    expect(least).toBeGreaterThan(R - 1e-3)
  })

  it('stops at a pillar met head on rather than going round it', () => {
    const pillar = { kind: 'circle', x: 0, z: 3, r: 0.5 }
    const { x, z } = walk([pillar], 0, 0, 0, 1.4, 4)
    expect(x).toBeCloseTo(0, 6)
    expect(z).toBeCloseTo(3 - 0.5 - R, 3)
  })

  it('meets a box turned on its yaw, and walks over what is under its step and under what is over its head', () => {
    const crate = { kind: 'box', x: 0, z: 3, hx: 1, hz: 0.5, yaw: 0.3 }
    expect(walk([crate], 0, 0, 0, 2, 3).least).toBeGreaterThan(R - 1e-3)
    const kerb = { kind: 'box', x: 0, z: 3, hx: 2, hz: 0.5, top: 0.3 }
    expect(walk([kerb], 0, 0, 0, 2, 3).z).toBeGreaterThan(5.5)
    const sign = { kind: 'box', x: 0, z: 3, hx: 2, hz: 0.5, bottom: 2.5, top: 3 }
    expect(walk([sign], 0, 0, 0, 2, 3).z).toBeGreaterThan(5.5)
  })
})
