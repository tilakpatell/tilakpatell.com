import { describe, expect, it } from 'vitest'
import { despike, tent } from './despike.js'

const field = (n, f) => Float32Array.from({ length: n * n }, (_, k) => f(k % n, Math.floor(k / n)))

describe('needles out of a height field', () => {
  it('cuts a pillar one or two samples wide down to the ground round it', () => {
    const n = 16
    const h = field(n, (i, j) => ((i === 5 && j === 5) || (i >= 10 && i <= 11 && j >= 9 && j <= 10) ? 190 : 4))
    const { height, cut, most } = despike(h, n, 12)
    expect(height[5 * n + 5]).toBe(16)
    expect(height[9 * n + 10]).toBe(16)
    expect(cut).toBe(5)
    expect(most).toBe(174)
  })

  it('keeps a mesa five samples wide or wider, its cliff edge and all', () => {
    const n = 16
    const h = field(n, (i, j) => (i >= 4 && i <= 9 && j >= 4 && j <= 8 ? 300 : 0))
    const { height, cut } = despike(h, n, 12)
    expect(cut).toBe(0)
    expect([...height]).toEqual([...h])
  })

  it('cuts a fin a sample wide and three long', () => {
    const n = 16
    const h = field(n, (i, j) => (i === 6 && j >= 5 && j <= 7 ? 150 : 0))
    const { cut } = despike(h, n, 12)
    expect(cut).toBe(3)
  })

  it('keeps a knife-edge ridge one sample wide, straight or diagonal', () => {
    const n = 16
    const straight = field(n, (i) => (i === 8 ? 120 : 0))
    expect(despike(straight, n, 12).cut).toBe(0)
    const diagonal = field(n, (i, j) => (i === j ? 120 : 0))
    expect(despike(diagonal, n, 12).cut).toBe(0)
  })

  it('never fills a canyon nor raises any ground', () => {
    const n = 16
    const h = field(n, (i, j) => (i === 7 ? -80 : 50 + ((i * 7 + j * 3) % 5)))
    const { height } = despike(h, n, 2)
    for (let k = 0; k < h.length; k++) expect(height[k]).toBeLessThanOrEqual(h[k])
    expect(height[3 * n + 7]).toBe(-80)
  })

  it('leaves roughness under the tolerance', () => {
    const n = 16
    const h = field(n, (i, j) => ((i + j) % 2) * 3)
    expect(despike(h, n, 6).cut).toBe(0)
  })
})

describe('the tent a coarser read sees first', () => {
  it('keeps a plane, and turns a one-sample step into a ramp', () => {
    const n = 12
    const plane = field(n, (i, j) => 2 * i + j)
    const t = tent(plane, n)
    expect(t[5 * n + 5]).toBeCloseTo(15, 6)
    const step = tent(field(n, (i) => (i < 6 ? 220 : 52)), n)
    expect(step[3 * n + 5]).toBeCloseTo(178, 6)
    expect(step[3 * n + 6]).toBeCloseTo(94, 6)
  })
})
