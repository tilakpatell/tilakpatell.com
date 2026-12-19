import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createGrid } from './grid.js'
import { createLandscape, step, outletOf, TALUS } from './erode.js'

const R = 1e6 // a small world, 1,000 km, so a 24-texel face is ~65 km a texel

// Land everywhere except an ocean cap round -Y, the sea level at 0.
function world(N, lift = 1e-3) {
  const g = createGrid(N)
  const L = createLandscape(g, R)
  const U = new Float64Array(g.n)
  for (let k = 0; k < g.n; k++) {
    const y = g.pos[k * 3 + 1]
    L.h[k] = y < -0.5 ? -2000 : 10 + 5 * ((k * 2654435761) % 97) / 97
    U[k] = y < -0.5 ? 0 : lift
  }
  return { g, L, U }
}
const params = { K: 2e-5, dt: 1e4, sea: 0 }

describe('the bake’s erosion: stream power, solved implicitly (Braun and Willett 2013)', () => {
  it('drains every land texel to the sea, downhill on the filled surface, with no loop', () => {
    const { g, L, U } = world(16)
    for (let s = 0; s < 20; s++) step(L, U, params)
    for (let k = 0; k < g.n; k++) {
      if (L.h[k] <= 0) continue
      const o = outletOf(L, k)
      expect(o).toBeGreaterThanOrEqual(0)
      expect(L.h[o]).toBeLessThanOrEqual(0)
      const r = L.rec[k]
      expect(r).not.toBe(k)
      expect(L.fill[r]).toBeLessThan(L.fill[k])
    }
  })

  it('gathers every land texel’s area into the outlets: the drained area is conserved', () => {
    const { g, L, U } = world(16)
    step(L, U, params)
    let land = 0, out = 0
    for (let k = 0; k < g.n; k++) {
      if (L.h[k] > 0) land += g.area[k] * R * R
      if (L.h[k] <= 0) out += L.A[k] - g.area[k] * R * R
    }
    expect(Math.abs(out - land) / land).toBeLessThan(1e-9)
  })

  it('reaches the stream-power steady state: slope = (U/K) A^-1/2 where talus does not hold', () => {
    const { g, L, U } = world(24)
    for (let s = 0; s < 600; s++) step(L, U, { ...params, dt: 5e4 })
    let n = 0, err = 0
    for (let k = 0; k < g.n; k++) {
      if (L.h[k] <= 0) continue
      const r = L.rec[k]
      const S = (L.h[k] - Math.max(0, L.h[r])) / L.d[k]
      if (S >= TALUS * 0.99) continue
      const want = (1e-3 / params.K) / Math.sqrt(L.A[k])
      err += Math.abs(S - want) / want; n++
    }
    expect(n).toBeGreaterThan(200)
    expect(err / n).toBeLessThan(0.05)
  })

  it('stands mountains in proportion to uplift over erodibility', () => {
    const peak = lift => {
      const { g, L, U } = world(16, lift)
      for (let s = 0; s < 400; s++) step(L, U, { ...params, dt: 5e4 })
      let m = 0
      for (let k = 0; k < g.n; k++) m = Math.max(m, L.h[k])
      return m
    }
    const a = peak(2e-4), b = peak(4e-4)
    expect(b / a).toBeGreaterThan(1.8)
    expect(b / a).toBeLessThan(2.2)
  })

  it('never holds a slope steeper than the angle of repose to its receiver', () => {
    const { g, L, U } = world(16, 5e-2)
    for (let s = 0; s < 50; s++) step(L, U, params)
    for (let k = 0; k < g.n; k++) {
      if (L.h[k] <= 0) continue
      const r = L.rec[k]
      expect((L.h[k] - Math.max(0, L.h[r])) / L.d[k]).toBeLessThanOrEqual(TALUS + 1e-9)
    }
  })

  it('wears a hard rock slower: a caprock stands higher than the same ground of soft rock', () => {
    const soft = world(16), hard = world(16)
    hard.L.hard = new Float64Array(hard.g.n).fill(0.25)
    for (let s = 0; s < 40; s++) { step(soft.L, soft.U, params); step(hard.L, hard.U, params) }
    let a = 0, b = 0
    for (let k = 0; k < soft.g.n; k++) if (soft.L.h[k] > 0) { a += soft.L.h[k]; b += hard.L.h[k] }
    expect(b).toBeGreaterThan(a * 1.5)
  })

  it('holds a tile’s rim: fixed texels keep their height and take the drainage across the edge', () => {
    const { g, L, U } = world(16)
    L.fixed = new Uint8Array(g.n)
    const held = []
    for (let k = 0; k < g.n; k++) if (L.h[k] > 0 && k % 97 === 0) { L.fixed[k] = 1; held.push([k, L.h[k]]) }
    for (let s = 0; s < 20; s++) step(L, U, params)
    for (const [k, h] of held) { expect(L.h[k]).toBe(h); expect(L.rec[k]).toBe(k) }
    for (let k = 0; k < g.n; k++) if (L.h[k] > 0 && !L.fixed[k]) expect(L.rec[k]).not.toBe(k)
  })

  it('bakes the same bytes every time', () => {
    const run = () => {
      const { L, U } = world(12)
      for (let s = 0; s < 30; s++) step(L, U, params)
      return Array.from(new Uint32Array(L.h.buffer)).join(',')
    }
    expect(run()).toBe(run())
  })

  it('decides nothing with a function engines may round differently', () => {
    const src = readFileSync(new URL('./erode.js', import.meta.url), 'utf8')
    expect(src).not.toMatch(/Math\.(sin|cos|tan|asin|acos|atan|atan2|exp|log|pow|cbrt|hypot)\b|\*\*/)
  })
})
