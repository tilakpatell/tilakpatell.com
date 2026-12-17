import { describe, expect, it } from 'vitest'
import { createField, fieldLevels, sampleField } from './field.js'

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

describe("the field's low-passed levels", () => {
  it('halves each level as a mip chain does, down to 4 samples', () => {
    const levels = fieldLevels(createField(2049, 24576))
    expect(levels.map((l) => l.width)).toEqual([2049, 1024, 512, 256, 128, 64, 32, 16, 8, 4])
    for (const l of levels) expect(l.data.length).toBe(l.width * l.height)
  })

  it('keeps a plane a plane, each sample at its place on the field', () => {
    const f = createField(65, 640)
    for (let j = 0; j < 65; j++) for (let i = 0; i < 65; i++) f.data[j * 65 + i] = 3 * i - 2 * j + 7
    const [, one, two] = fieldLevels(f)
    // level 1's sample k stands on the field's sample 2k (inside the edge, where the tent is whole)
    expect(one.data[5 * one.width + 4]).toBeCloseTo(3 * 8 - 2 * 10 + 7, 5)
    expect(two.data[3 * two.width + 2]).toBeCloseTo(3 * 8 - 2 * 12 + 7, 5)
  })

  it('smooths a cliff a coarse read would catch at its top or its foot', () => {
    // a 1-sample-wide wall 100 m high every 4th column
    const f = createField(65, 640)
    for (let j = 0; j < 65; j++) for (let i = 0; i < 65; i++) f.data[j * 65 + i] = i % 4 === 0 ? 100 : 0
    const [, one, two] = fieldLevels(f)
    // at level 1 the wall is still there, half as tall; at level 2 the field is its mean
    // (inside the edge, where the clamped tent counts the first wall twice)
    const inside = (l) => [...l.data].filter((_, k) => k % l.width > 0 && k % l.width < l.width - 1)
    expect(Math.max(...inside(one))).toBeCloseTo(50, 5)
    for (const v of inside(two)) expect(v).toBeCloseTo(25, 5)
  })
})
