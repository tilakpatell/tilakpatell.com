import { describe, it, expect } from 'vitest'
import { blendStamps, frameOf } from './blend.js'

const R = 1e6 // a world 1,000 km round, so a patch is near flat
// A patch of M x M texels round +Z, `span` km across.
function patch(M = 81, span = 200) {
  const pos = new Float64Array(M * M * 3)
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const x = ((i / (M - 1)) - 0.5) * span * 1000 / R, y = ((j / (M - 1)) - 0.5) * span * 1000 / R
    const l = Math.sqrt(x * x + y * y + 1), k = (j * M + i) * 3
    pos[k] = x / l; pos[k + 1] = y / l; pos[k + 2] = 1 / l
  }
  return { n: M * M, M, pos }
}
// A cone stamp: rim 0, summit 1, its mask the cone.
function coneStamp(N = 64, sign = 1) {
  const n = N * N, height = new Float32Array(n), mask = new Uint8Array(n)
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + 0.5) / N - 0.5, y = (j + 0.5) / N - 0.5, r = Math.sqrt(x * x + y * y)
    height[j * N + i] = sign * Math.max(0, 1 - r / 0.35)
    mask[j * N + i] = Math.round(255 * Math.min(1, Math.max(0, (0.48 - r) / 0.1)))
  }
  return { id: 'cone', N, height, mask, flow: new Uint8Array(n), rough: new Uint8Array(n) }
}
const place = (o = {}) => ({ id: 'cone', centre: [0, 0, 1], sizeKm: 100, reliefM: 2000, angle: [1, 0], stretch: [1, 1], mirror: false, mode: 'add', keep: 0, phase: 'late', warp: 7, ...o })

describe('blending a stamp into a world', () => {
  it('raises the form where it is placed and leaves the rest untouched', () => {
    const g = patch(), h = new Float64Array(g.n)
    blendStamps(g, h, [place()], { cone: coneStamp() }, { radiusM: R, phase: 'late' })
    const c = (g.M >> 1) * g.M + (g.M >> 1)
    expect(h[c]).toBeGreaterThan(1800); expect(h[c]).toBeLessThan(2050)
    expect(h[0]).toBe(0); expect(h[g.n - 1]).toBe(0)
  })
  it('only blends the placements of the phase asked', () => {
    const g = patch(), h = new Float64Array(g.n)
    blendStamps(g, h, [place({ phase: 'early' })], { cone: coneStamp() }, { radiusM: R, phase: 'late' })
    expect(h.every(v => v === 0)).toBe(true)
  })
  it('sets a crater on the local ground, so no step shows at its edge', () => {
    const g = patch(), h = new Float64Array(g.n)
    for (let k = 0; k < g.n; k++) h[k] = 800 + 3000 * g.pos[k * 3] // ground tilted 3 m a km... across the patch
    const before = Float64Array.from(h)
    blendStamps(g, h, [place({ mode: 'set', keep: 0.3 })], { cone: coneStamp(64, -1) }, { radiusM: R, phase: 'late' })
    // the steepest step between neighbours, outside the form's own walls, stays near the ground's own
    const M = g.M, step = a => { let m = 0; for (let j = 0; j < M; j++) for (let i = 1; i < M; i++) { const x = (i / (M - 1) - 0.5) * 2, y = (j / (M - 1) - 0.5) * 2; if (Math.sqrt(x * x + y * y) < 0.42) continue; m = Math.max(m, Math.abs(a[j * M + i] - a[j * M + i - 1])) } return m }
    expect(step(h)).toBeLessThan(step(before) + 60)
    const c = (M >> 1) * M + (M >> 1)
    expect(before[c] - h[c]).toBeGreaterThan(1300)
  })
  it('is the same for the same placement, and turns with its angle', () => {
    const g = patch(), lib = { cone: coneStamp() }
    lib.cone.height[5 * 64 + 40] = 1 // a mark off the axis
    const a = new Float64Array(g.n), b = new Float64Array(g.n), c = new Float64Array(g.n)
    blendStamps(g, a, [place()], lib, { radiusM: R, phase: 'late' })
    blendStamps(g, b, [place()], lib, { radiusM: R, phase: 'late' })
    blendStamps(g, c, [place({ angle: [0, 1] })], lib, { radiusM: R, phase: 'late' })
    expect(Array.from(a)).toEqual(Array.from(b))
    expect(Array.from(a)).not.toEqual(Array.from(c))
  })
  it('frames any centre with two unit tangents at right angles', () => {
    for (const c of [[0, 0, 1], [0, 1, 0], [0.6, 0, 0.8], [-0.0, -1, 0]]) {
      const [e1, e2] = frameOf(c)
      const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
      expect(Math.abs(dot(e1, e2))).toBeLessThan(1e-12)
      expect(Math.abs(dot(e1, c))).toBeLessThan(1e-12)
      expect(Math.abs(dot(e1, e1) - 1)).toBeLessThan(1e-12)
    }
  })
})
