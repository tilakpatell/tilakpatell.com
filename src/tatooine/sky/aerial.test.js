import { describe, expect, it } from 'vitest'
import { altitudeScale, AZ, D, EL, readTable, stepOf, tableFor } from './aerial.js'

describe("the air's tables", () => {
  it('attenuates ground-layer aerial haze smoothly above 5 km so orbit and stratosphere views remain clear', () => {
    expect(altitudeScale(1.7)).toBe(1)
    expect(altitudeScale(2000)).toBe(1)
    expect(altitudeScale(5000)).toBe(1)
    expect(altitudeScale(25000)).toBeCloseTo(0.5, 4)
    expect(altitudeScale(38000)).toBeLessThan(0.1)
    expect(altitudeScale(45000)).toBe(0)
    expect(altitudeScale(250000)).toBe(0)
  })
  it('finds a distance among the log-spaced steps (0, 10 m, ... 400 km)', () => {
    expect(stepOf(0)).toBe(0)
    expect(stepOf(5)).toBeCloseTo(0.5)
    expect(stepOf(10)).toBeCloseTo(1)
    expect(stepOf(400000)).toBeCloseTo(D - 1)
    // the export's 37th distance is 2,000 m
    expect(stepOf(2000)).toBeCloseTo(36, 1)
  })

  it('takes the table nearest the camera height in log, as for_frame does', () => {
    expect(tableFor(1.7)).toBe(1.7)
    expect(tableFor(0.5)).toBe(0.3)
    expect(tableFor(5)).toBe(1.7)
    expect(tableFor(8)).toBe(30)
    expect(tableFor(38000)).toBe(2000)
  })

  it('splits an export into inscatter, transmit and distances', () => {
    const n = (AZ * EL * D + EL * D) * 4
    const buf = new ArrayBuffer(n * 2 + D * 4)
    new Float32Array(buf, n * 2).set([0, 10])
    const t = readTable(buf)
    expect(t.inscatter.length).toBe(AZ * EL * D * 4)
    expect(t.transmit.length).toBe(EL * D * 4)
    expect(Array.from(t.distances.slice(0, 2))).toEqual([0, 10])
  })
})
