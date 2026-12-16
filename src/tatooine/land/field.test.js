import { describe, expect, it } from 'vitest'
import { createField, sampleField } from './field.js'

const planeField = () => {
  const f = createField(33, 320)
  for (let j = 0; j < 33; j++) for (let i = 0; i < 33; i++) f.data[j * 33 + i] = 2 * i * f.cell - 0.5 * j * f.cell
  return f
}

describe('the height field', () => {
  it('returns its samples exactly at the samples', () => {
    const f = createField(9, 80)
    for (let k = 0; k < 81; k++) f.data[k] = Math.sin(k * 1.7) * 10
    const o = sampleField(f, -40 + 3 * f.cell, -40 + 5 * f.cell)
    expect(o[0]).toBeCloseTo(f.data[5 * 9 + 3], 5)
  })
  it('reproduces a sloping plane inside, with its slope', () => {
    const f = planeField()
    const o = sampleField(f, 13.3, -27.1)
    expect(o[1]).toBeCloseTo(2, 4)
    expect(o[2]).toBeCloseTo(-0.5, 4)
  })
  it('is continuous in height and slope across a sample line', () => {
    const f = createField(17, 160)
    for (let k = 0; k < f.data.length; k++) f.data[k] = Math.cos(k * 0.37) * 5
    const x = -80 + 6 * f.cell
    const a = sampleField(f, x - 1e-6, 3.3), b = sampleField(f, x + 1e-6, 3.3)
    expect(a[0]).toBeCloseTo(b[0], 4)
    expect(a[1]).toBeCloseTo(b[1], 3)
  })
  it('gives a gradient that matches finite differences', () => {
    const f = createField(17, 160)
    for (let k = 0; k < f.data.length; k++) f.data[k] = Math.sin(k * 0.61) * 7
    const e = 1e-3, o = sampleField(f, 12.7, -33.2)
    expect(o[1]).toBeCloseTo((sampleField(f, 12.7 + e, -33.2)[0] - sampleField(f, 12.7 - e, -33.2)[0]) / (2 * e), 3)
    expect(o[2]).toBeCloseTo((sampleField(f, 12.7, -33.2 + e)[0] - sampleField(f, 12.7, -33.2 - e)[0]) / (2 * e), 3)
  })
  it('eases to the rim height past the edge, with no step at the edge', () => {
    const f = planeField()
    const inside = sampleField(f, 160 - 1e-3, 0)[0], outside = sampleField(f, 160 + 1e-3, 0)[0]
    expect(outside).toBeCloseTo(inside, 2)
    const far = sampleField(f, 160 + f.skirt + 10, 0)
    expect(far[1]).toBe(0)
  })
})
