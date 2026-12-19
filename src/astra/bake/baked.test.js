import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createGrid, direction, unwarp } from './grid.js'
import { encodeBake, decodeBake, halve, sampler, HEIGHT_STEP } from './baked.js'

const N = 32
const g = createGrid(N)
// A smooth test ground: a long swell and a ridge, metres.
const ground = (x, y, z) => 3000 * x * y + 1500 * z * z * z - 800 * y
const field = new Float32Array(g.n)
for (let k = 0; k < g.n; k++) field[k] = ground(g.pos[k * 3], g.pos[k * 3 + 1], g.pos[k * 3 + 2])

describe('a baked world: its file and its reader', () => {
  it('writes heights to 16 bits and reads them back within half a step', () => {
    const bytes = encodeBake({ N, key: 'test/1', fields: { height: field } })
    const back = decodeBake(bytes)
    expect(back.N).toBe(N)
    expect(back.key).toBe('test/1')
    for (let k = 0; k < g.n; k++) expect(Math.abs(back.fields.height[k] - field[k])).toBeLessThanOrEqual(HEIGHT_STEP / 2 + 1e-6)
  })

  it('carries 8-bit fields beside the height, and refuses a file of another kind', () => {
    const area = new Float32Array(g.n).map((_, k) => (k % 256) / 255)
    const back = decodeBake(encodeBake({ N, key: 'k', fields: { height: field, area } }))
    for (let k = 0; k < g.n; k++) expect(Math.abs(back.fields.area[k] - area[k])).toBeLessThan(0.5 / 255 + 1e-6)
    const bad = encodeBake({ N, key: 'k', fields: { height: field } })
    bad[0] = 0
    expect(() => decodeBake(bad)).toThrow()
  })

  it('reads the ground smoothly anywhere: within a few metres of the smooth ground it was baked from', () => {
    const read = sampler(N, field)
    let worst = 0
    for (let k = 0; k < 2000; k++) {
      const y = 1 - 2 * (k + 0.5) / 2000, r = Math.sqrt(1 - y * y), a = k * 2.399963229728653
      const x = r * Math.cos(a), z = r * Math.sin(a)
      worst = Math.max(worst, Math.abs(read(x, y, z) - ground(x, y, z)))
    }
    // A cubic B-spline smooths a little: at 32 a face the ground's curvature
    // costs it some tens of metres at most.
    expect(worst).toBeLessThan(60)
  })

  it('has no step at a face’s edge, and under 2 % of a texel’s rise at the cube’s eight corners', () => {
    const read = sampler(N, field)
    const q = [0, 0, 0], p = [0, 0, 0]
    let edge = 0, corner = 0
    for (let f = 0; f < 6; f++) for (let i = 1; i < 40; i++) {
      const a = -1 + 2 * i / 40, t = unwarp(a)
      direction(f, 0.999999, t, p)
      direction(f, 1.000001, t, q)
      const d = Math.abs(read(p[0], p[1], p[2]) - read(q[0], q[1], q[2]))
      // Within two texels of a corner three faces meet and the taps across
      // the corner (where no texel is) are held at the nearer edge.
      if (Math.abs(a) > 1 - 4 / N) corner = Math.max(corner, d); else edge = Math.max(edge, d)
    }
    expect(edge).toBeLessThan(0.01)
    // The test ground rises about 150 m a texel at 32 a face.
    expect(corner).toBeLessThan(3)
  })

  it('halves a level by area, so Low reads the same world smaller', () => {
    const half = halve(N, field, g.area)
    expect(half.length).toBe(6 * (N / 2) * (N / 2))
    const read = sampler(N / 2, half), fine = sampler(N, field)
    let sum = 0
    for (let k = 0; k < 500; k++) {
      const y = 1 - 2 * (k + 0.5) / 500, r = Math.sqrt(1 - y * y), a = k * 2.399963229728653
      sum += Math.abs(read(r * Math.cos(a), y, r * Math.sin(a)) - fine(r * Math.cos(a), y, r * Math.sin(a)))
    }
    expect(sum / 500).toBeLessThan(40)
  })

  it('decides nothing with a function engines may round differently', () => {
    const src = readFileSync(new URL('./baked.js', import.meta.url), 'utf8')
    expect(src).not.toMatch(/Math\.(sin|cos|tan|asin|acos|atan|atan2|exp|log|pow|cbrt|hypot)\b|\*\*/)
  })
})
