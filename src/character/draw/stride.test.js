import { describe, expect, it } from 'vitest'
import { strideOf } from './stride.js'

// a synthetic walk: each foot planted for `share` of the cycle, sliding back at `speed`
// relative to the hips along the direction `dir`, and swung forward the rest of the cycle
function walk({ speed = 1.4, cycle = 1, share = 0.6, dir = 0, n = 240, offset = 0.1 } = {}) {
  const D = speed * share * cycle
  const foot = (p) => {
    const q = (((p - offset) % 1) + 1) % 1
    const along = q < share ? D / 2 - (q / share) * D : -D / 2 + ((q - share) / (1 - share)) * D
    const lift = q < share ? 0.1 : 0.1 + 0.15 * Math.sin((Math.PI * (q - share)) / (1 - share))
    return [Math.sin(dir) * along, lift, Math.cos(dir) * along]
  }
  return Array.from({ length: n + 1 }, (_, i) => ({ left: foot(i / n), right: foot(i / n + 0.5) }))
}

describe('a stride measured from its feet', () => {
  it('reads the speed the planted foot slides back at', () => {
    const s = strideOf(walk({ speed: 1.4 }), 1)
    expect(s.speed).toBeCloseTo(1.4, 2)
    expect(s.cycle).toBe(1)
  })

  it('reads the direction of travel: forward, back, left (+x) and right', () => {
    expect(strideOf(walk({ dir: 0 }), 1).dir).toBeCloseTo(0, 2)
    expect(Math.abs(strideOf(walk({ dir: Math.PI }), 1).dir)).toBeCloseTo(Math.PI, 2)
    expect(strideOf(walk({ dir: Math.PI / 2 }), 1).dir).toBeCloseTo(Math.PI / 2, 2)
    expect(strideOf(walk({ dir: -Math.PI / 2 }), 1).dir).toBeCloseTo(-Math.PI / 2, 2)
  })

  it('finds when each foot is planted, from where the left one lands', () => {
    const s = strideOf(walk({ share: 0.6, offset: 0.3 }), 1.2)
    expect(s.offset).toBeCloseTo(0.3, 2)
    expect(s.plants.left[0]).toBe(0)
    expect(s.plants.left[1]).toBeCloseTo(0.6, 2)
    expect(s.plants.right[0]).toBeCloseTo(0.5, 2)
    expect(s.plants.right[1] - s.plants.right[0]).toBeCloseTo(0.6, 2)
  })

  it('gives no speed to a clip whose feet stay put', () => {
    const still = Array.from({ length: 61 }, () => ({ left: [0.1, 0.1, 0], right: [-0.1, 0.1, 0] }))
    expect(strideOf(still, 4).speed).toBe(0)
  })
})
