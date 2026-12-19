import { describe, expect, it } from 'vitest'
import {
  FIXED_CDN_ROOT,
  FIXED_MODEL_PACKS,
  FIXED_TATOOINE_ASSETS,
  assertFixedModelUrl,
  isForbiddenLegacyModel,
  listFixedPackIds,
  resolveFixedAsset,
} from './fixedModels.js'

describe('Tatooine fixed AAA models registry', () => {
  it('binds all 7 verified fixed AAA packs and rejects legacy unfixed placeholders', () => {
    const packs = listFixedPackIds()
    expect(packs).toEqual(expect.arrayContaining([
      'agy-vader-bf2-exact-v001',
      'agy-blender-eyes-arms-saber-verifier-v001',
      'agy-vehicles-starships-ilm-pbr-fix-v001',
      'agy-weapons-blasters-aaa-v001',
      'agy-r2-interior-touchups-v001',
      'agy-lars-underground-interior-v001',
      'agy-interiors-palace-barge-cantina-v001',
    ]))
    expect(Object.keys(FIXED_MODEL_PACKS)).toHaveLength(7)

    expect(isForbiddenLegacyModel('models/v001/people/person_farmer.glb')).toBe(true)
    expect(isForbiddenLegacyModel('assets/vader_unfixed.glb')).toBe(true)
    expect(isForbiddenLegacyModel('life/scale/figure_neutral.glb')).toBe(true)
    expect(() => assertFixedModelUrl('https://assets.tilakpatell.com/person_farmer.glb')).toThrow(RangeError)
  })

  it('resolves every registered Tatooine asset cleanly to a fixed R2 CDN URL with 1:1 canon scale', () => {
    for (const id of Object.keys(FIXED_TATOOINE_ASSETS)) {
      const resolved = resolveFixedAsset(id)
      expect(resolved.url.startsWith(FIXED_CDN_ROOT + '/')).toBe(true)
      expect(resolved.url.endsWith('.glb')).toBe(true)
      expect(isForbiddenLegacyModel(resolved.url)).toBe(false)
    }

    const falcon = resolveFixedAsset('millennium_falcon')
    expect(falcon.packId).toBe('agy-vehicles-starships-ilm-pbr-fix-v001')
    expect(falcon.lengthM).toBeCloseTo(34.75, 2)

    const vader = resolveFixedAsset('darth_vader')
    expect(vader.packId).toBe('agy-vader-bf2-exact-v001')
    expect(vader.heightM).toBeCloseTo(2.02, 2)

    const barge = resolveFixedAsset('sailbarge')
    expect(barge.packId).toBe('agy-r2-interior-touchups-v001')
    expect(barge.lengthM).toBeCloseTo(30.0, 2)

    const lars = resolveFixedAsset('lars_underground')
    expect(lars.packId).toBe('agy-lars-underground-interior-v001')
    expect(lars.depthM).toBe(-10.0)

    expect(() => resolveFixedAsset('nonexistent_prop')).toThrow(RangeError)
  })
})
