import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createGrid, locate, warp, unwarp } from './grid.js'

const angle = (p, a, b) => {
  const d = p[a * 3] * p[b * 3] + p[a * 3 + 1] * p[b * 3 + 1] + p[a * 3 + 2] * p[b * 3 + 2]
  return Math.acos(Math.min(1, d))
}

describe('the bake grid: a cube-sphere of six faces', () => {
  const N = 16
  const g = createGrid(N)

  it('holds six faces of N x N texels, each a unit direction', () => {
    expect(g.n).toBe(6 * N * N)
    for (let k = 0; k < g.n; k++) {
      const l = Math.hypot(g.pos[k * 3], g.pos[k * 3 + 1], g.pos[k * 3 + 2])
      expect(Math.abs(l - 1)).toBeLessThan(1e-12)
    }
  })

  it('finds every texel again from its own direction', () => {
    for (let k = 0; k < g.n; k++) {
      const at = locate(g.pos[k * 3], g.pos[k * 3 + 1], g.pos[k * 3 + 2], N)
      const i = Math.floor(at.u), j = Math.floor(at.v)
      expect(at.face * N * N + j * N + i).toBe(k)
      expect(Math.abs(at.u - i - 0.5)).toBeLessThan(1e-9)
      expect(Math.abs(at.v - j - 0.5)).toBeLessThan(1e-9)
    }
  })

  it('the warp is undone by unwarp, and both are monotone on [-1, 1]', () => {
    let last = -2
    for (let a = -1; a <= 1.0000001; a += 1 / 64) {
      const t = unwarp(a)
      expect(Math.abs(warp(t) - a)).toBeLessThan(1e-12)
      expect(t).toBeGreaterThan(last)
      last = t
    }
    expect(Math.abs(unwarp(1) - 1)).toBeLessThan(1e-12)
  })

  it('gives every texel eight neighbours (seven at a cube corner), and neighbours are mutual', () => {
    for (let k = 0; k < g.n; k++) {
      const c = g.count[k]
      expect(c === 8 || c === 7).toBe(true)
      for (let t = 0; t < c; t++) {
        const q = g.nbr[k * 8 + t]
        expect(q).not.toBe(k)
        let back = false
        for (let s = 0; s < g.count[q]; s++) if (g.nbr[q * 8 + s] === k) back = true
        expect(back).toBe(true)
      }
    }
    let corners = 0
    for (let k = 0; k < g.n; k++) if (g.count[k] === 7) corners++
    expect(corners).toBe(24)
  })

  it('keeps neighbours near: no step longer than 2.2 texels, none shorter than half of one', () => {
    const nominal = Math.PI / 2 / N
    for (let k = 0; k < g.n; k++) for (let t = 0; t < g.count[k]; t++) {
      const a = angle(g.pos, k, g.nbr[k * 8 + t]) / nominal
      expect(a).toBeGreaterThan(0.5)
      expect(a).toBeLessThan(2.2)
    }
  })

  it('keeps a texel’s area within 1.5x of any other (equi-angular, not gnomonic)', () => {
    let lo = Infinity, hi = 0
    for (let k = 0; k < g.n; k++) { lo = Math.min(lo, g.area[k]); hi = Math.max(hi, g.area[k]) }
    expect(hi / lo).toBeLessThan(1.5)
    let sum = 0
    for (let k = 0; k < g.n; k++) sum += g.area[k]
    expect(Math.abs(sum - 4 * Math.PI) / (4 * Math.PI)).toBeLessThan(0.01)
  })

  it('decides nothing with a function engines may round differently', () => {
    const src = readFileSync(new URL('./grid.js', import.meta.url), 'utf8')
    expect(src).not.toMatch(/Math\.(sin|cos|tan|asin|acos|atan|atan2|exp|log|pow|cbrt|hypot)\b/)
  })
})
