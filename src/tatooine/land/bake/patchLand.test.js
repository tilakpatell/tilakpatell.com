import { describe, expect, it } from 'vitest'
import { CLASSES } from './regions.js'
import { duneShare, patchLandAt, tileTop } from './patchLand.js'

const n = 9
const grid = (f) => Float32Array.from({ length: n * n }, (_, k) => f(k % n, Math.floor(k / n)))
const share = (o, name) => o.w[CLASSES.indexOf(name)]
const at = (patch, tiles, i, j) => {
  const o = patchLandAt(patch, tiles, i, j)
  return { h: o.h, w: Float32Array.from(o.w) }
}

// a tile whose height rises along its own grid x: the dunes' direction is plain to read
const ramp = { n: 4, cell: 10, h: Float32Array.from({ length: 16 }, (_, k) => (k % 4) * 10) }

describe('the land from a Houdini patch', () => {
  it('takes the patch’s height as the ground, and adds no dune where there is no sand', () => {
    const patch = { n, metres: 6, height: grid((i, j) => i + 10 * j), masks: {}, wind: null }
    expect(at(patch, { barchan: ramp, linear: ramp }, 3, 4).h).toBe(43)
  })
  it('grows dunes as tall as the sand allows, 2.2 times its depth and no more than 120 m', () => {
    const patch = { n, metres: 6, height: grid(() => 0), masks: { sandDepth: grid(() => 1000) }, wind: null }
    const flat = { n: 2, cell: 1, h: Float32Array.from([1, 1, 1, 1]) }
    expect(at(patch, { barchan: flat, linear: flat }, 4, 4).h).toBeCloseTo(120)
    patch.masks.sandDepth = grid(() => 10)
    expect(at(patch, { barchan: flat, linear: flat }, 4, 4).h).toBeCloseTo(22)
  })
  it('turns a field to the local wind', () => {
    // the ramp tile rises along its wind; blown north (−z), it rises toward −z
    const top = tileTop(ramp)
    const east = duneShare('barchan', ramp, top, 15, 0, 1, 0)
    const north = duneShare('barchan', ramp, top, 0, -15, 0, -1)
    expect(north).toBeCloseTo(east, 5)
  })
  it('reads salt as the pan, wet salt as the margin, sand as sand and steep rock as sandstone', () => {
    const base = { n, metres: 6, height: grid((i) => (i > 5 ? i * 6 : 0)), wind: null }
    const one = (masks) => ({ ...base, masks: Object.fromEntries(Object.entries(masks).map(([k, v]) => [k, grid(() => v)])) })
    expect(share(at(one({ salt: 1 }), {}, 2, 2), 'pan')).toBeCloseTo(1)
    expect(share(at(one({ salt: 1, wetness: 1 }), {}, 2, 2), 'damp')).toBeCloseTo(1)
    expect(share(at(one({ sandDepth: 5 }), {}, 2, 2), 'sand')).toBeCloseTo(1)
    expect(share(at(one({ bedrock: 1 }), {}, 7, 2), 'sandstone')).toBeGreaterThan(0.9) // a 45° face
    expect(share(at(one({ bedrock: 1 }), {}, 2, 2), 'softRock')).toBeGreaterThan(0.9) // flat rock
    expect(share(at(one({}), {}, 2, 2), 'hardpan')).toBeCloseTo(1)
  })
  it('keeps every class share in [0, 1], summing to 1', () => {
    const patch = { n, metres: 6, height: grid((i, j) => i * j), masks: { salt: grid((i) => i / 8), sandDepth: grid((i, j) => j), bedrock: grid((i, j) => ((i + j) % 3) / 2), talus: grid(() => 0.3), wetness: grid((i) => 1 - i / 8), flow: grid(() => 0.4) }, wind: null }
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const o = at(patch, { barchan: ramp, linear: ramp }, i, j)
        let s = 0
        for (const v of o.w) (expect(v).toBeGreaterThanOrEqual(-1e-6), (s += v))
        expect(s).toBeCloseTo(1, 5)
      }
    }
  })
})
