import { describe, expect, it } from 'vitest'
import { CLASSES, landAt, SITES, tileAt } from './regions.js'

const SEED = 1977
const share = (o, name) => o.w[CLASSES.indexOf(name)]
const at = (x, z, tiles) => {
  const o = landAt(x, z, SEED, tiles)
  return { h: o.h, w: Float32Array.from(o.w) }
}

describe("the land's layout", () => {
  it('lands the camera on the salt pan, flat to a few centimetres', () => {
    const hs = []
    for (let x = -1500; x <= 1500; x += 100) hs.push(at(x, 300).h)
    expect(Math.max(...hs) - Math.min(...hs)).toBeLessThan(0.2)
    expect(share(at(0, 0), 'pan')).toBeGreaterThan(0.99)
  })
  it('gives the pan a damp margin before the hardpan', () => {
    const edge = at(SITES.pan.rx * 0.9, 0)
    expect(share(edge, 'damp')).toBeGreaterThan(0.2)
  })
  it('puts soft rock in the gully, stone in the Jundland, sand in the dune sea', () => {
    expect(share(at(SITES.gully.x, SITES.gully.z), 'softRock') + share(at(SITES.gully.x, SITES.gully.z), 'sand')).toBeGreaterThan(0.9)
    expect(share(at(0, -9000), 'sandstone') + share(at(0, -9000), 'reg')).toBeGreaterThan(0.9)
    expect(share(at(9000, 0), 'sand')).toBeGreaterThan(0.9)
    expect(share(at(SITES.town.x, SITES.town.z), 'town')).toBeGreaterThan(0.9)
  })
  it('keeps every class share in [0, 1] and summing to 1', () => {
    for (let x = -12000; x <= 12000; x += 2000) {
      for (let z = -12000; z <= 12000; z += 2000) {
        const o = at(x, z)
        let s = 0
        for (const v of o.w) {
          expect(v).toBeGreaterThanOrEqual(-1e-6)
          s += v
        }
        expect(s).toBeCloseTo(1, 5)
        expect(Number.isFinite(o.h)).toBe(true)
      }
    }
  })
  it('lays the dune tiles in the sea and nowhere near the landing', () => {
    const tile = { n: 4, cell: 10, h: new Float32Array(16).fill(30) }
    const tiles = { barchan: tile, linear: tile }
    expect(at(9000, 0, tiles).h - at(9000, 0).h).toBeCloseTo(30, 0)
    expect(at(0, 0, tiles).h).toBe(at(0, 0).h)
  })
  it('reads a tile periodically and bilinearly', () => {
    const tile = { n: 2, cell: 1, h: Float32Array.from([0, 2, 4, 6]) }
    expect(tileAt(tile, 0.5, 0)).toBeCloseTo(1)
    expect(tileAt(tile, 2.5, 2)).toBeCloseTo(1)
  })
})

describe('the bed step', () => {
  it('is Astra’s strata.js bedStep, to the last digit', async () => {
    const { bedStep } = await import('./regions.js')
    const astra = await import('../../../astra/strata.js')
    for (const d of [-80, -30, -5, 0, 4, 12, 60]) expect(bedStep(d, 70)).toBeCloseTo(astra.bedStep(d, 70), 10)
  })
})
