import { describe, expect, it } from 'vitest'
import { crestMask } from './crests.js'

// a dune across x: a gentle back rising east, then a 32° slip face falling east
function dune(n, cell) {
  const h = new Float32Array(n * n), crest = n / 2, back = Math.tan((8 * Math.PI) / 180), face = Math.tan((32 * Math.PI) / 180)
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = (i - crest) * cell
      h[j * n + i] = Math.max(0, x <= 0 ? 40 + back * x : 40 - face * x)
    }
  }
  return h
}

describe('the crest mask', () => {
  it('marks the brink of a slip face, and not the back or the floor', () => {
    const n = 64, cell = 4, m = crestMask(dune(n, cell), n, cell)
    const row = 30, r = (i) => m[(row * n + i) * 2]
    const brinks = Array.from({ length: n }, (_, i) => r(i))
    const at = brinks.indexOf(Math.max(...brinks))
    expect(Math.abs(at - n / 2)).toBeLessThanOrEqual(1)
    expect(r(10)).toBe(0) // the back
    expect(r(n - 3)).toBe(0) // the floor past the face
  })
  it('points the fall downhill: east, an angle of 0', () => {
    const n = 64, cell = 4, m = crestMask(dune(n, cell), n, cell)
    const g = m[(30 * n + n / 2 + 2) * 2 + 1]
    expect(Math.min(g, 255 - g)).toBeLessThanOrEqual(2)
  })
})
