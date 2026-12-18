import { describe, expect, it } from 'vitest'
import {
  LAND_LAYERS,
  RECIPE,
  chainWeights,
  detailRatio,
  gentleShare,
  groundSets,
  lookShares,
  recipeFrom,
  rockShare,
  saltBand,
  setPalette,
  setWeights,
  strongest,
} from './recipe.js'

const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0)

describe('the ground recipe', () => {
  it('names only sets the land arrays hold', () => {
    for (const s of groundSets()) expect(LAND_LAYERS).toContain(s.set)
    for (const s of [...RECIPE.detail.rock.hard, ...RECIPE.detail.rock.soft, RECIPE.detail.rock.gentle]) expect(LAND_LAYERS).toContain(s.set)
  })

  it('splits a chain of mixes so the later mask wins and the weights sum to 1', () => {
    expect(chainWeights([])).toEqual([1])
    const w = chainWeights([0.5, 1])
    expect(w).toEqual([0, 0, 1])
    const v = chainWeights([0.5, 0.5])
    expect(v[0]).toBeCloseTo(0.25)
    expect(v[1]).toBeCloseTo(0.25)
    expect(v[2]).toBeCloseTo(0.5)
  })

  it('gives bare ground to the pavement by its floor', () => {
    const s = lookShares({})
    expect(s.desert_pavement).toBe(1)
  })

  it('brings a look in only within EDGE of the strongest, and a height moves the border', () => {
    const flat = lookShares({ sand: 0.5, pavement: 0.5 })
    expect(flat.wash_sand_rippled).toBeCloseTo(0.5)
    const high = lookShares({ sand: 0.5, pavement: 0.5 }, { wash_sand_rippled: 1, desert_pavement: -1 })
    expect(high.wash_sand_rippled).toBe(1)
    expect(lookShares({ sand: 0.9, pavement: 0.2 }).desert_pavement).toBe(0)
  })

  it('weights every set so they sum to 1, with the salt over all of it', () => {
    for (const m of [{}, { sand: 1, silt: 0.5 }, { pavement: 0.6, gravel: 0.3, talus: 0.4, deposit: 0.2 }, { rock: 1, fresh: 0.3 }, { salt: 0.5, sand: 0.4 }, { salt: 1 }]) {
      expect(sum(setWeights(m))).toBeCloseTo(1, 6)
    }
    const salt = setWeights({ salt: 0.5 })
    expect(salt.saltmargin).toBeCloseTo(0.5)
    expect(salt.saltcrust).toBeCloseTo(0)
    expect(saltBand(1)).toBe(0)
  })

  it('picks the strongest sets', () => {
    const w = setWeights({ sand: 1, silt: 0.3, pavement: 0.95 })
    const top = strongest(w, 2).map(([s]) => s)
    expect(top).toContain('sand')
  })

  it('keeps a detail set at its mean colour on the palette', () => {
    const mean = [0.29, 0.22, 0.13]
    for (const v of detailRatio(mean, mean)) expect(v).toBeCloseTo(1, 6)
    const dark = detailRatio([0.1, 0.08, 0.05], mean)
    for (const v of dark) expect(v).toBeLessThan(1)
  })

  it('puts the measured sand where the photographs are: R > G > B, about 0.50/0.37/0.24', () => {
    const p = setPalette('sand')
    expect(p).toEqual([0.5, 0.37, 0.24])
    expect(setPalette('saltmargin')).toEqual(RECIPE.palette.salt)
    expect(setPalette('outcrop')).toEqual(RECIPE.palette.limestone_cap)
  })

  it('turns the rock on between 40 and 55 degrees, and the badlands between 30 and 50', () => {
    const at = (deg) => Math.cos((deg * Math.PI) / 180)
    expect(rockShare(at(30))).toBe(0)
    expect(rockShare(at(60))).toBe(1)
    expect(rockShare(at(47))).toBeGreaterThan(0)
    expect(gentleShare(at(20))).toBe(1)
    expect(gentleShare(at(60))).toBe(0)
  })

  it('reads the web export, filling what it leaves out', () => {
    const r = recipeFrom({ recipe: { palette: { wash_sand_rippled: [0.6, 0.4, 0.3] }, detail: { rock: { hard: [{ asset: 'tat_mudstone', widthM: 1.8 }] } } } })
    expect(r.palette.wash_sand_rippled).toEqual([0.6, 0.4, 0.3])
    expect(r.palette.salt).toEqual(RECIPE.palette.salt)
    expect(r.detail.rock.hard[0]).toEqual({ set: 'mudstone', widthM: 1.8 })
    expect(r.detail.rock.soft).toEqual(RECIPE.detail.rock.soft)
    expect(recipeFrom(null).broad.sizeM).toBe(220)
    // the close patches' wash gravel on the deposits, not the binding's hardpan
    expect(recipeFrom(null).detail.ground.desert_pavement.find((l) => l.mask === 'deposit').set).toBe('pavement')
  })
})
