import { describe, expect, it } from 'vitest'
import { INSTANCE_FLOATS, basisOf, readInstances } from './instances.js'

const record = (model, x, y, lift, N, up, scale) => [model, x, y, lift, ...N, ...up, scale]
const close = (a, b) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 6))

describe("Houdini's instance list", () => {
  it('is eleven floats a record', () => {
    expect(INSTANCE_FLOATS).toBe(11)
    expect(record(0, 0, 0, 0, [0, 1, 0], [0, 0, 1], 1)).toHaveLength(INSTANCE_FLOATS)
  })

  it('turns the patch frame (x east, y north, z up) into the scene (x east, y up, z south)', () => {
    const f = new Float32Array(record(1, 120, 340, -0.5, [0, 1, 0], [0, 0, 1], 2))
    const { placements, dropped } = readInstances(f, ['rock', 'homestead'])
    expect(dropped).toBe(0)
    const p = placements[0]
    expect(p).toMatchObject({ model: 'homestead', x: 120, z: -340, lift: -0.5, scale: 2 })
    // facing north is facing -z; the top is +y
    close(p.basis.z, [0, 0, -1])
    close(p.basis.y, [0, 1, 0])
    close(p.basis.x, [-1, 0, 0])
    expect(Math.abs(p.turn)).toBeCloseTo(Math.PI, 6)
  })

  it('faces east with a quarter turn', () => {
    const { placements } = readInstances(new Float32Array(record(0, 0, 0, 0, [1, 0, 0], [0, 0, 1], 1)), ['rock'])
    close(placements[0].basis.z, [1, 0, 0])
    expect(placements[0].turn).toBeCloseTo(Math.PI / 2, 6)
  })

  it('keeps a tilt to the ground, right-handed and square', () => {
    const { x, y, z } = basisOf([0, 0.2, -1], [0.3, 1, 0])
    for (const v of [x, y, z]) expect(Math.hypot(...v)).toBeCloseTo(1, 6)
    expect(x[0] * y[0] + x[1] * y[1] + x[2] * y[2]).toBeCloseTo(0, 6)
    expect(y[0] * z[0] + y[1] * z[1] + y[2] * z[2]).toBeCloseTo(0, 6)
    // x = y × z
    close(x, [y[1] * z[2] - y[2] * z[1], y[2] * z[0] - y[0] * z[2], y[0] * z[1] - y[1] * z[0]])
    expect(y[0]).toBeGreaterThan(0.2)
  })

  it('stands a model upright without a top, and faces it north without a front', () => {
    close(basisOf([0, 0, 0], [0, 0, 0]).y, [0, 1, 0])
    close(basisOf([0, 0, 0], [0, 0, 0]).z, [0, 0, -1])
    // a front along the top
    const b = basisOf([0, 1, 0], [0, 1, 0])
    expect(Math.hypot(...b.z)).toBeCloseTo(1, 6)
    expect(b.z[1]).toBeCloseTo(0, 6)
  })

  it('leaves out unnamed models, bad numbers and no scale', () => {
    const f = new Float32Array([
      ...record(5, 0, 0, 0, [0, 1, 0], [0, 0, 1], 1),
      ...record(0, NaN, 0, 0, [0, 1, 0], [0, 0, 1], 1),
      ...record(0, 0, 0, 0, [0, 1, 0], [0, 0, 1], 0),
      ...record(0.5, 0, 0, 0, [0, 1, 0], [0, 0, 1], 1),
      ...record(0, 1, 2, 0, [0, 1, 0], [0, 0, 1], 1),
    ])
    const { placements, dropped } = readInstances(f, ['rock'])
    expect(dropped).toBe(4)
    expect(placements).toHaveLength(1)
    expect(placements[0]).toMatchObject({ x: 1, z: -2 })
  })
})
