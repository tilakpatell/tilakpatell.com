import { describe, it, expect } from 'vitest'
import { encodeStamp, decodeStamp, KINDS, BODIES } from './format.js'

function sample(N = 16) {
  const n = N * N, height = new Float32Array(n), flow = new Uint8Array(n), rough = new Uint8Array(n), mask = new Uint8Array(n)
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, x = i / (N - 1) - 0.5, y = j / (N - 1) - 0.5
    height[k] = Math.max(-0.4, 1 - 4 * (x * x + y * y)) - 0.3
    flow[k] = (i * 7 + j) & 255; rough[k] = (i ^ j) & 255; mask[k] = 255 - ((i + j) & 127)
  }
  return { N, kind: 'stratovolcano', body: 'earth', id: 'fuji', source: 'copernicus-glo30', footprintKm: 40, reliefM: 3000, cellM: 156, axis: [0.6, 0.8], height, flow, rough, mask }
}

describe('the stamp file', () => {
  it('round-trips every field, height within one 16-bit step', () => {
    const s = sample(), d = decodeStamp(encodeStamp(s))
    expect(d.N).toBe(16); expect(d.kind).toBe('stratovolcano'); expect(d.body).toBe('earth')
    expect(d.footprintKm).toBe(40); expect(d.axis).toEqual([0.6, 0.8]); expect(d.reliefM).toBe(3000); expect(d.id).toBe('fuji')
    const step = (d.hi - d.lo) / 65535
    for (let k = 0; k < 256; k++) expect(Math.abs(d.height[k] - s.height[k])).toBeLessThanOrEqual(step)
    expect(Array.from(d.flow)).toEqual(Array.from(s.flow))
    expect(Array.from(d.rough)).toEqual(Array.from(s.rough))
    expect(Array.from(d.mask)).toEqual(Array.from(s.mask))
  })
  it('starts with its magic and refuses anything else', () => {
    const b = encodeStamp(sample())
    expect(String.fromCharCode(...b.slice(0, 4))).toBe('ASTS')
    b[0] = 0
    expect(() => decodeStamp(b)).toThrow(/ASTS/)
  })
  it('refuses a kind or body it does not know', () => {
    expect(() => encodeStamp({ ...sample(), kind: 'blob' })).toThrow(/kind/)
    expect(() => encodeStamp({ ...sample(), body: 'pluto' })).toThrow(/body/)
    expect(KINDS).toContain('caldera'); expect(BODIES).toContain('mars')
  })
  it('stores rows as differences, so smooth ground compresses', () => {
    const s = sample(64)
    s.flow.fill(9); s.rough.fill(3); s.mask.fill(255)
    const b = encodeStamp(s), fields = b.subarray(b.length - 3 * 64 * 64)
    expect(fields.filter(x => x === 0).length / fields.length).toBeGreaterThan(0.95)
    const height = b.subarray(b.length - 5 * 64 * 64, b.length - 3 * 64 * 64)
    expect(height.filter((x, k) => k % 2 === 1 && (x <= 8 || x >= 247)).length / (64 * 64)).toBeGreaterThan(0.75)
  })
})
