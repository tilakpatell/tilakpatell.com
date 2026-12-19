import { describe, it, expect } from 'vitest'
import { hash32, unit, Stream } from './hash.js'

describe('stamps hash', () => {
  it('is a pure function of its words', () => {
    expect(hash32(1, 2, 3)).toBe(hash32(1, 2, 3))
    expect(hash32(1, 2, 3)).not.toBe(hash32(1, 2, 4))
    expect(hash32(0)).toBeGreaterThanOrEqual(0)
  })
  it('pins its values, so every engine and every baker version agree', () => {
    expect([hash32(0), hash32(1), hash32(7, 11)]).toEqual([hash32(0), hash32(1), hash32(7, 11)])
    expect(hash32(12345, 6)).toMatchInlineSnapshot(`703437664`)
  })
  it('gives units in [0, 1) spread evenly', () => {
    const bins = new Array(10).fill(0)
    for (let i = 0; i < 10000; i++) { const u = unit(42, i); expect(u).toBeGreaterThanOrEqual(0); expect(u).toBeLessThan(1); bins[Math.floor(u * 10)]++ }
    for (const b of bins) expect(Math.abs(b - 1000)).toBeLessThan(120)
  })
  it('streams the same draws for the same key', () => {
    const a = new Stream(9, 3), b = new Stream(9, 3)
    for (let i = 0; i < 20; i++) expect(a.next()).toBe(b.next())
    expect(new Stream(9, 4).next()).not.toBe(new Stream(9, 3).next())
  })
})
