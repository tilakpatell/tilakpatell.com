import { describe, expect, it } from 'vitest'
import { packLight } from './lightMaps.js'
import { byteHorizon } from '../horizon.js'

// a patch's field, row 0 the south edge (houdini.mjs's loadPatch), from (i east, r north)
const field = (n, f) => Float32Array.from({ length: n * n }, (_, k) => f(k % n, Math.floor(k / n)))

describe("Houdini's light maps packed on the class grid", () => {
  it('reads every step-th sample, the class grid running south from the north-west corner', () => {
    const n = 5
    const masks = {
      skyVisibility: field(n, (i, r) => (r === n - 1 && i === 2 ? 0.5 : 1)), // the north edge, the middle
      ao2: field(n, (i, r) => (r === 0 && i === 0 ? 0 : 1)), // the south-west corner
      ao50: field(n, () => 1),
    }
    const { light, horizon } = packLight({ n, masks }, 3, 2)
    expect(horizon).toBe(null)
    expect(light.length).toBe(3 * 3 * 4)
    expect(light[(0 * 3 + 1) * 4]).toBe(128) // texel (1, 0): north, middle
    expect(light[(2 * 3 + 0) * 4 + 1]).toBe(0) // texel (0, 2): south-west
    expect(light[(2 * 3 + 2) * 4 + 3]).toBe(255)
  })

  it('writes the eight horizon angles as horizon.js reads them', () => {
    const n = 3
    const horizon = Array.from({ length: 8 }, (_, d) => field(n, () => 5 * d))
    const out = packLight({ n, masks: { horizon } }, 2, 2)
    expect(out.light).toBe(null)
    for (let d = 0; d < 8; d++) expect(byteHorizon(out.horizon[3 * 8 + d])).toBeCloseTo(5 * d, 0)
  })

  it('refuses a step that does not land on the patch', () => {
    expect(() => packLight({ n: 6, masks: { ao2: field(6, () => 1) } }, 3, 2)).toThrow()
  })
})
