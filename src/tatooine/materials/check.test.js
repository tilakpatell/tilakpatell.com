import { describe, expect, it } from 'vitest'
import { RECIPE } from './recipe.js'
import { inRange, isFlatGrey, modelTexelDensity, nearestGround, pixelsPerMetre, texelsPerMetre } from './check.js'
import { TOWN_PALETTE, flatColour, townSetFor } from './modelKinds.js'

describe('the material check', () => {
  it('holds the recipe palette inside the measured ranges', () => {
    for (const k of ['wash_sand_rippled', 'desert_pavement', 'limestone_cap']) expect(inRange(RECIPE.palette[k], 'ground').ok).toBe(true)
    expect(inRange(RECIPE.palette.salt, 'salt').ok).toBe(true)
    expect(inRange(RECIPE.varnish, 'rock').ok).toBe(true)
    expect(inRange(RECIPE.broad.dark, 'ground').ok).toBe(true)
  })

  it('refuses grey and blue ground', () => {
    expect(inRange([0.3, 0.3, 0.3], 'ground').ok).toBe(false)
    expect(inRange([0.2, 0.25, 0.3], 'ground').why.length).toBeGreaterThan(0)
    expect(isFlatGrey([0.5, 0.5, 0.5])).toBe(true)
    expect(isFlatGrey([0.5, 0.37, 0.24])).toBe(false)
  })

  it('measures pixels a metre and texels a metre', () => {
    expect(pixelsPerMetre(1, 90, 1000)).toBeCloseTo(500)
    expect(texelsPerMetre(4096, 2, 1)).toBe(2048)
    expect(nearestGround(1.7, 0, 60)).toBeCloseTo(3.4)
    expect(nearestGround(1.7, 40, 60)).toBe(Infinity)
  })

  it('finds a model texture density from its triangles', () => {
    // a 1 m square mapped onto the whole of a 1024 texture: 1024 texels a metre
    const pos = [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]
    const uvs = [0, 0, 1, 0, 1, 1, 0, 1]
    expect(modelTexelDensity(pos, uvs, [0, 1, 2, 0, 2, 3], 1024)).toBeCloseTo(1024)
  })

  it('holds the town palette inside its ranges', () => {
    for (const [set, c] of Object.entries(TOWN_PALETTE)) if (c) expect(inRange(c, set).ok).toBe(true)
  })

  it('tells a stand-in from a textured material, and dresses it by name and colour', () => {
    expect(flatColour({ map: {}, color: { r: 1, g: 1, b: 1 } })).toBe(null)
    expect(flatColour({ color: { r: 0.5, g: 0.47, b: 0.42 } })).toEqual([0.5, 0.47, 0.42])
    expect(flatColour({ color: { r: 1, g: 1, b: 1 }, transmission: 1 })).toBe(null)
    expect(townSetFor('vaporator_standin')).toBe('baremetal')
    expect(townSetFor('house_standin')).toBe('adobe')
    expect(townSetFor('thing', [0.5, 0.5, 0.5])).toBe('baremetal')
    expect(townSetFor('thing', [0.6, 0.52, 0.4])).toBe('stucco')
  })
})
