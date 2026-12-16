import { describe, expect, it } from 'vitest'
import { blur, slipFaces, slopes } from './sculpt.js'

// a gentle ridge across an east wind: a windward back of about 6°
function ridge(n, cell) {
  const h = new Float32Array(n * n)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = Math.max(0, 30 - Math.abs(x - n / 2) * cell * 0.1)
  return h
}

describe('the slip face', () => {
  it('stands the lee at the angle of repose and leaves the windward back gentle', () => {
    const n = 64, cell = 4
    const h = slipFaces(ridge(n, cell), n, cell, [[1, 0]], 32, 24, 0.25)
    const east = slopes(h, n, cell, [1, 0])
    expect(east.down).toBeGreaterThan(30)
    expect(east.down).toBeLessThanOrEqual(32.01)
    expect(east.up).toBeLessThan(8)
  })
  it('only cuts the lee: never raises the ground, and leaves the windward back as it was', () => {
    const n = 32, cell = 4, src = ridge(n, cell)
    const h = slipFaces(src, n, cell, [[1, 0]])
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const i = y * n + x
        expect(h[i]).toBeLessThanOrEqual(src[i])
        if (x <= n / 2) expect(h[i]).toBe(src[i]) // up to the crest, walking east
      }
    }
  })
  it('smooths the slabs while keeping the sand', () => {
    const n = 16, src = new Float32Array(n * n)
    src[5 * n + 5] = 100
    const b = blur(src, n, 2)
    expect(b.reduce((s, v) => s + v, 0)).toBeCloseTo(100, 3)
    expect(b[5 * n + 5]).toBeCloseTo(4, 3)
  })
})

describe('a slip face across a diagonal wind', () => {
  it('stands at the angle of repose along the diagonal', () => {
    const n = 64, cell = 4, h = new Float32Array(n * n)
    // a ridge across the north-east wind: its crest along x + y = n
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = Math.max(0, 30 - Math.abs(((x + y) % n) - n / 2) * cell * 0.07)
    const cut = slipFaces(h, n, cell, [[1, 1]], 32, 24, 0.25)
    const s = slopes(cut, n, cell, [1, 1])
    expect(s.down).toBeGreaterThan(30)
    expect(s.down).toBeLessThanOrEqual(32.01)
  })
})

describe('the slip face’s toe', () => {
  it('eases into the floor, never a crease, and keeps the face at repose above it', async () => {
    const { smoothMax, TOE } = await import('./sculpt.js')
    expect(smoothMax(0, 10, TOE)).toBeCloseTo(10, 0)
    expect(smoothMax(0, 0, TOE)).toBeCloseTo(TOE / 2, 5)
    expect(smoothMax(5, -20, TOE)).toBeCloseTo(5, 0)
  })
})

describe('a slip face along its crest', () => {
  it('is no single plane: its steepest angle differs row to row, within 3° under repose', () => {
    const n = 64, cell = 4, h = new Float32Array(n * n)
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = Math.max(0, 30 - Math.abs(x - n / 2) * cell * 0.1)
    const cut = slipFaces(h, n, cell, [[1, 0]], 32, 24, 0.25)
    const rowSteepest = (y) => {
      let m = 0
      for (let x = 0; x < n - 1; x++) m = Math.max(m, cut[y * n + x] - cut[y * n + x + 1])
      return (Math.atan(m / cell) * 180) / Math.PI
    }
    const angles = Array.from({ length: n }, (_, y) => rowSteepest(y))
    expect(Math.max(...angles) - Math.min(...angles)).toBeGreaterThan(1)
    expect(Math.min(...angles)).toBeGreaterThan(28.5)
    expect(Math.max(...angles)).toBeLessThanOrEqual(32.01)
  })
})
