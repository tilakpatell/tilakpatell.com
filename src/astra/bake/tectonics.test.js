import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createGrid } from './grid.js'
import { tectonicsOf, CRUST } from './tectonics.js'
import { plateSet } from '../plates.js'

const WORLD = { seed: 4242.5, radiusKm: 6000, kind: 1, ocean: 0.68 }

describe('the bake’s tectonics: the plates’ boundaries lift the ground', () => {
  const g = createGrid(48)
  const T = tectonicsOf(g, WORLD)

  it('stands on the same plates the seismic panel draws (plates.js)', () => {
    const set = plateSet(WORLD.seed, WORLD.radiusKm, WORLD.kind)
    expect(T.plates).toBe(set.count)
    for (let k = 0; k < g.n; k++) expect(T.plate[k]).toBeLessThan(set.count)
  })

  it('makes continents and ocean floor in the world’s own shares', () => {
    let sea = 0
    for (let k = 0; k < g.n; k++) if (T.crust[k] === CRUST.ocean) sea += g.area[k]
    const share = sea / (4 * Math.PI)
    expect(Math.abs(share - WORLD.ocean)).toBeLessThan(0.04)
  })

  it('lifts most where continents close: belts, not the old interiors', () => {
    let belt = 0, nb = 0, inner = 0, ni = 0
    for (let k = 0; k < g.n; k++) {
      if (T.crust[k] !== CRUST.continent) continue
      if (T.closing[k] > 0.3 && T.across[k] < 200) { belt += T.U[k]; nb++ }
      if (T.across[k] > 1500) { inner += T.U[k]; ni++ }
    }
    expect(nb).toBeGreaterThan(10)
    expect(ni).toBeGreaterThan(10)
    expect(belt / nb).toBeGreaterThan(5 * (inner / ni))
  })

  it('lays the ocean floor by its age: shallow at a spreading ridge, deep away from it, deepest in a trench', () => {
    let ridge = 0, nr = 0, abyss = 0, na = 0, trench = Infinity
    for (let k = 0; k < g.n; k++) {
      if (T.crust[k] !== CRUST.ocean) continue
      if (T.closing[k] < -0.3 && T.across[k] < 100) { ridge += T.h0[k]; nr++ }
      if (T.across[k] > 2000) { abyss += T.h0[k]; na++ }
      trench = Math.min(trench, T.h0[k])
    }
    expect(nr).toBeGreaterThan(3)
    expect(ridge / nr).toBeGreaterThan(-3500)
    expect(abyss / na).toBeLessThan(-4500)
    expect(trench).toBeLessThan(-7000)
  })

  it('gives every texel a finite lift and height, the same every time', () => {
    const again = tectonicsOf(g, WORLD)
    for (let k = 0; k < g.n; k++) {
      expect(Number.isFinite(T.U[k]) && Number.isFinite(T.h0[k])).toBe(true)
      expect(again.U[k]).toBe(T.U[k])
      expect(again.h0[k]).toBe(T.h0[k])
    }
  })

  it('decides nothing with a function engines may round differently', () => {
    const src = readFileSync(new URL('./tectonics.js', import.meta.url), 'utf8')
    expect(src).not.toMatch(/Math\.(sin|cos|tan|asin|acos|atan|atan2|exp|log|pow|cbrt|hypot)\b|\*\*/)
  })
})
