import { describe, expect, it } from 'vitest'
import { BEDS, bedKeep, bedStep, cleftDepth, cleftKeep, CRAGS, cliffMask, JOINTS, MAX_RELIEF, octaveKeep, THIN_BED } from './cliffRelief.js'

const DEG = Math.PI / 180
const slopeOf = (deg) => Math.tan(deg * DEG)

describe('which ground is cliff', () => {
  it('leaves the desert floor, the pans and the alkali flats smooth', () => {
    for (const deg of [0, 3, 8]) {
      expect(cliffMask(slopeOf(deg), { rock: 1 })).toBe(0)
      expect(cliffMask(slopeOf(deg), { rock: 0 })).toBe(0)
    }
  })

  it('never terraces a dune, however steep its slip face', () => {
    expect(cliffMask(slopeOf(33), { sand: 1 })).toBe(0)
    expect(cliffMask(slopeOf(55), { sand: 1 })).toBe(0)
  })

  it('bares the sandstone on a steep face, and any face past the sheer slope', () => {
    expect(cliffMask(slopeOf(40), { rock: 1 })).toBeGreaterThan(0.95)
    expect(cliffMask(slopeOf(20), { rock: 1 })).toBeGreaterThan(0.2)
    expect(cliffMask(slopeOf(20), { rock: 1 })).toBeLessThan(cliffMask(slopeOf(35), { rock: 1 }))
    expect(cliffMask(slopeOf(58), { rock: 0, sand: 0 })).toBeGreaterThan(0.9)
  })
})

describe('the beds', () => {
  it('step a slope into benches and risers, never moving it more than half a bed', () => {
    for (const bed of BEDS) {
      let most = 0
      for (let h = 0; h < 60; h += 0.013) most = Math.max(most, Math.abs(bedStep(h, bed, 0.17)))
      expect(most).toBeLessThan(bed.thick / 2)
      expect(most).toBeGreaterThan(bed.thick * 0.2)
    }
  })

  it('make flat benches: the stepped height holds still over the start of each bed', () => {
    const bed = BEDS[0]
    const at = (h) => h + bedStep(h, bed)
    const base = 3 * bed.thick
    expect(at(base + 0.05) - at(base + 0.2 * bed.thick)).toBeCloseTo(0, 6)
    // and the riser climbs a whole bed over its middle
    expect(at(base + bed.riser[1] * bed.thick) - at(base + bed.riser[0] * bed.thick)).toBeCloseTo(bed.thick, 6)
  })
})

describe('the crags', () => {
  it('drop an octave the grid is too coarse to carry, and keep one it can', () => {
    expect(octaveKeep(1.4, 0.2)).toBe(1)
    expect(octaveKeep(1.4, 1)).toBe(0)
    expect(octaveKeep(14, 1)).toBe(1)
  })

  it('weigh their octaves to one and keep the whole relief to a few metres', () => {
    expect(CRAGS.weights.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9)
    expect(MAX_RELIEF).toBeLessThan(6)
    expect(MAX_RELIEF).toBeGreaterThan(3)
  })
})

describe('the thin beds and the joint clefts', () => {
  it('step the thinnest bed only where the grid is fine enough, and always the thick ones', () => {
    const thin = BEDS.find((b) => b.thick < THIN_BED)
    expect(thin).toBeTruthy()
    expect(bedKeep(thin.thick, 0.05)).toBe(1)
    expect(bedKeep(thin.thick, 0.5)).toBe(0)
    expect(bedKeep(BEDS[0].thick, 8)).toBe(1)
  })

  it('cut clefts straight down the face at the joints, a metre or so deep, gone where the grid is coarse', () => {
    expect(cleftDepth(0)).toBeCloseTo(JOINTS.depth, 9)
    expect(cleftDepth(JOINTS.width)).toBe(0)
    expect(cleftDepth(-JOINTS.width / 2)).toBeCloseTo(cleftDepth(JOINTS.width / 2), 9)
    expect(cleftKeep(0.5)).toBe(1)
    expect(cleftKeep(4)).toBe(0)
    expect(JOINTS.depth).toBeLessThan(MAX_RELIEF / 3)
  })
})
