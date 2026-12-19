import { describe, expect, it } from 'vitest'
import { CELL, STRIDE, cellOf, composeInto, decompose, fromHalf, packCells, readRecord, toHalf, writeRecord } from './pack.js'
import { fadeAt, keepFraction, landmarkLodRanges, lodRanges, pickLod, pixelsAt, ULTRA_LOD_CONFIG } from './lod.js'

// a USD row-major 4x3 (rows: x axis, y axis, z axis, translation) for a turn about y, a scale and a position
const usdRow = (yaw, s, p) => {
  const c = Math.cos(yaw), n = Math.sin(yaw)
  // row-vector convention: x axis maps to (c, 0, -n) for a right-handed turn about +y
  return Float32Array.from([c * s[0], 0, -n * s[0], 0, s[1], 0, n * s[2], 0, c * s[2], ...p])
}

describe('instance records', () => {
  it('cells are 512 m and floor toward negative', () => {
    expect(CELL).toBe(512)
    expect(cellOf(0, 0)).toEqual([0, 0])
    expect(cellOf(511.9, -0.1)).toEqual([0, -1])
    expect(cellOf(-1370, -2340)).toEqual([-3, -5])
  })

  it('half floats keep sizes to a part in a thousand', () => {
    for (const v of [1, 0.5, 2.7, 0.08, 4, 30, 1.0001]) expect(Math.abs(fromHalf(toHalf(v)) - v) / v).toBeLessThan(1e-3)
  })

  it('a record round-trips position, turn and scale', () => {
    const m = usdRow(0.7, [1.2, 0.9, 1.5], [5369.25, 106.5, -1619.75])
    const d = decompose(m)
    const buf = new DataView(new ArrayBuffer(STRIDE))
    writeRecord(buf, 0, d, 42)
    const r = readRecord(buf, 0)
    expect(r.p).toEqual([5369.25, 106.5, -1619.75])
    expect(r.s[0]).toBeCloseTo(1.2, 2)
    expect(r.s[1]).toBeCloseTo(0.9, 2)
    expect(r.s[2]).toBeCloseTo(1.5, 2)
    expect(r.seed).toBe(42)
    // the composed matrix maps the model's x axis where USD's first row says
    const e = composeInto(new Float32Array(16), 0, r)
    expect(e[0]).toBeCloseTo(m[0], 3)
    expect(e[2]).toBeCloseTo(m[2], 3)
    expect(e[8]).toBeCloseTo(m[6], 3)
    expect(e[10]).toBeCloseTo(m[8], 3)
    expect(e[12]).toBe(5369.25)
  })

  it('a mirrored instance keeps its mirror', () => {
    const m = usdRow(0.3, [-1, 1, 1], [0, 0, 0])
    const d = decompose(m)
    expect(d.s[0]).toBeCloseTo(-1, 5)
    const e = composeInto(new Float32Array(16), 0, d)
    expect(e[0]).toBeCloseTo(m[0], 5)
    expect(e[2]).toBeCloseTo(m[2], 5)
  })

  it('packs rows into their cells, every instance once', () => {
    const rows = new Float32Array([...usdRow(0, [1, 1, 1], [10, 0, 10]), ...usdRow(1, [2, 2, 2], [600, 0, -5]), ...usdRow(2, [1, 1, 1], [20, 3, 30])])
    const cells = packCells(rows)
    expect([...cells.keys()].sort()).toEqual(['0,0', '1,-1'])
    expect(cells.get('0,0').byteLength).toBe(2 * STRIDE)
    const r = readRecord(new DataView(cells.get('1,-1').buffer), 0)
    expect(r.p).toEqual([600, 0, -5])
    expect(r.seed).toBe(1)
  })
})

describe('cuts by screen size', () => {
  const view = { fovY: (50 * Math.PI) / 180, height: 1440 }

  it('pixels fall off with distance', () => {
    expect(pixelsAt(1, 100, view.fovY, view.height)).toBeCloseTo(15.44, 1)
  })

  it('ranges grow with each coarser cut and end where the model is two pixels', () => {
    const r = lodRanges({ errors: [0, 0.005, 0.03, 0.12], radius: 3, ...view })
    expect(r).toHaveLength(4)
    for (let i = 1; i < r.length; i++) expect(r[i]).toBeGreaterThanOrEqual(r[i - 1])
    expect(pixelsAt(0.005, r[0], view.fovY, view.height)).toBeCloseTo(1, 5)
    expect(pixelsAt(6, r[3], view.fovY, view.height)).toBeCloseTo(2, 5)
    expect(pickLod(r, 1)).toBe(0)
    expect(pickLod(r, r[1] + 1)).toBe(2)
    expect(pickLod(r, r[3] + 1)).toBe(-1)
  })

  it('a bigger instance keeps its fine cut further out', () => {
    const a = lodRanges({ errors: [0, 0.01], radius: 1, ...view })
    const b = lodRanges({ errors: [0, 0.01], radius: 1, scale: 3, ...view })
    expect(b[0]).toBeCloseTo(a[0] * 3, 5)
  })

  it('fades over the last tenth of a range', () => {
    const r = [100, 200]
    expect(fadeAt(r, 0, 50)).toBe(0)
    expect(fadeAt(r, 0, 95)).toBeCloseTo(0.5, 5)
    expect(fadeAt(r, 0, 100)).toBe(1)
  })

  it('scatter thins past near and is gone at far', () => {
    expect(keepFraction(10, { near: 50, far: 400 })).toBe(1)
    expect(keepFraction(225, { near: 50, far: 400 })).toBeCloseTo(0.25, 5)
    expect(keepFraction(400, { near: 50, far: 400 })).toBe(0)
  })

  it('keeps iconic Ultra landmarks at LOD0 >= 450 m and horizon visible out to 24 km', () => {
    const r = landmarkLodRanges({ errors: [0, 0.02, 0.15], radius: 22, ...view, config: ULTRA_LOD_CONFIG })
    expect(r[0]).toBeGreaterThanOrEqual(450)
    expect(r.at(-1)).toBeGreaterThanOrEqual(1800)
    expect(r.at(-1)).toBeLessThanOrEqual(24000)
    expect(pickLod(r, 400)).toBe(0)
  })
})
