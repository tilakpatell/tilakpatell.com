import { describe, it, expect } from 'vitest'
import { cleanStamp, flowOf } from './clean.js'

// A cone 1,200 m high on ground tilted 2% to the east, 400 x 400 cells of 50 m.
function cone({ w = 400, tilt = 0.02, nodata = false } = {}) {
  const data = new Float32Array(w * w)
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
    const x = (i - w / 2) / (w / 2), y = (j - w / 2) / (w / 2), r = Math.sqrt(x * x + y * y)
    data[j * w + i] = 300 + tilt * 50 * i + 1200 * Math.max(0, 1 - r / 0.6)
  }
  if (nodata) data[5] = NaN
  return { w, h: w, cellM: 50, data }
}
// A valley 600 m deep running north to south, its floor falling south.
function valley(w = 256) {
  const data = new Float32Array(w * w)
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
    const x = (i - w / 2) / (w / 8)
    data[j * w + i] = 1000 - 600 * Math.exp(-x * x) + 0.5 * j
  }
  return { w, h: w, cellM: 100, data }
}
const meta = { kind: 'stratovolcano', body: 'earth', id: 'test', source: 'test' }

describe('cleaning a stamp', () => {
  it('takes the tilt out and sets the rim at 0 and the summit at 1', () => {
    const s = cleanStamp(cone(), { N: 64, ...meta })
    const at = (i, j) => s.height[j * 64 + i]
    expect(Math.abs(at(1, 32) - at(62, 32))).toBeLessThan(0.02)
    expect(Math.abs(at(1, 1))).toBeLessThan(0.03)
    let top = -Infinity
    for (const v of s.height) top = Math.max(top, v)
    expect(top).toBeGreaterThan(0.93); expect(top).toBeLessThan(1.05)
    expect(s.reliefM).toBeGreaterThan(1100); expect(s.reliefM).toBeLessThan(1300)
    expect(s.footprintKm).toBeCloseTo(20, 5)
    expect(s.cellM).toBeCloseTo(20000 / 64, 5)
  })
  it('makes a canyon run from 0 down to -1', () => {
    const s = cleanStamp(valley(), { N: 64, ...meta, kind: 'canyon' })
    let lo = Infinity
    for (const v of s.height) lo = Math.min(lo, v)
    expect(lo).toBeLessThan(-0.9); expect(lo).toBeGreaterThan(-1.05)
  })
  it('masks the form, not the square: zero at the edge, full on the form', () => {
    const s = cleanStamp(cone(), { N: 64, ...meta })
    for (let i = 0; i < 64; i++) { expect(s.mask[i]).toBe(0); expect(s.mask[63 * 64 + i]).toBe(0); expect(s.mask[i * 64]).toBe(0) }
    expect(s.mask[32 * 64 + 32]).toBeGreaterThan(240)
    // the cone ends at r 0.6, so its mask falls off well inside the square's corner
    expect(s.mask[6 * 64 + 6]).toBeLessThan(40)
  })
  it('fills the form’s enclosed floor: a caldera’s lake is part of it', () => {
    const w = 200, data = new Float32Array(w * w)
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
      const r = Math.hypot(i - w / 2, j - w / 2) / (w / 2)
      data[j * w + i] = 1000 + 600 * Math.exp(-((r - 0.45) ** 2) / 0.004) // a rim, the floor as low as the plain
    }
    const s = cleanStamp({ w, h: w, cellM: 100, data }, { N: 64, ...meta, kind: 'caldera' })
    expect(s.mask[32 * 64 + 32]).toBeGreaterThan(240)
  })
  it('ends an edifice at the radius its recipe gives, whatever stands round it', () => {
    const c = cone()
    for (let j = 0; j < 400; j++) for (let i = 0; i < 60; i++) c.data[j * 400 + i] += 900 // a range at the window's west
    const s = cleanStamp(c, { N: 64, ...meta, radius: 0.65 })
    expect(s.mask[32 * 64 + 6]).toBeLessThan(10)
    expect(s.mask[32 * 64 + 32]).toBeGreaterThan(240)
  })
  it('finds the form’s long axis: a valley runs north to south', () => {
    const s = cleanStamp(valley(), { N: 64, ...meta, kind: 'canyon' })
    expect(Math.abs(s.axis[1])).toBeGreaterThan(0.99)
  })
  it('routes the valley’s water down its floor', () => {
    const s = cleanStamp(valley(), { N: 64, ...meta, kind: 'canyon' })
    const floor = s.flow[63 * 64 + 32], side = s.flow[63 * 64 + 4]
    expect(floor).toBeGreaterThan(side + 40)
  })
  it('fills holes in the source and stays finite', () => {
    const s = cleanStamp(cone({ nodata: true }), { N: 32, ...meta })
    for (const v of s.height) expect(Number.isFinite(v)).toBe(true)
  })
  it('flowOf sums every cell once into the outlets', () => {
    const N = 16, h = new Float32Array(N * N)
    for (let k = 0; k < N * N; k++) h[k] = (k % N) + Math.floor(k / N)
    const A = flowOf(h, N)
    let out = 0
    for (let k = 0; k < N * N; k++) { const i = k % N, j = (k / N) | 0; if (!i || !j || i === N - 1 || j === N - 1) out += A[k] }
    expect(out).toBe(N * N)
  })
  it('takes a hand-made source as it is: its own outline, no tilt taken out, any N', () => {
    const c = cone({ tilt: 0 }), w = c.w, form = new Float32Array(w * w)
    for (let k = 0; k < w * w; k++) form[k] = (k % w) < w / 2 ? 1 : 0 // the source says: only the west half
    const s = cleanStamp(c, { N: 128, ...meta, detrend: false, form })
    expect(s.N).toBe(128); expect(s.height.length).toBe(128 * 128)
    expect(s.mask[64 * 128 + 40]).toBeGreaterThan(200)
    expect(s.mask[64 * 128 + 90]).toBe(0)
  })
})
