import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from 'three'
import { describe, expect, it } from 'vitest'
import {
  FIXED_CDN_ROOT,
  FIXED_MODEL_PACKS,
  FIXED_TATOOINE_ASSETS,
  HUMAN_SCALE_M,
  LIVE_ASSET_FALLBACKS,
  assertFixedModelUrl,
  clearFallbackAudit,
  getFallbackAudit,
  isForbiddenLegacyModel,
  listFixedPackIds,
  loadFixedAssetWithFallback,
  normalizeCanonScale,
  resolveFixedAsset,
  verifyCanonRatio,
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

  it('enforces strict 1:1 canon sizing vs 1.80 m human and rejects raw unfixed Anakin USDs', () => {
    expect(HUMAN_SCALE_M).toBe(1.8)
    expect(FIXED_TATOOINE_ASSETS.imperial_tie_ln).toMatchObject({ lengthM: 6.4, widthM: 6.4, heightM: 7.5 })
    expect(FIXED_TATOOINE_ASSETS.imperial_lambda.lengthM).toBeCloseTo(20.0, 2)
    expect(FIXED_TATOOINE_ASSETS.at_st.heightM).toBeCloseTo(8.6, 2)
    expect(FIXED_TATOOINE_ASSETS.sandcrawler.lengthM).toBeCloseTo(36.8, 2)
    expect(FIXED_TATOOINE_ASSETS.skiff.lengthM).toBeCloseTo(9.1, 2)
    expect(FIXED_TATOOINE_ASSETS.mouse_droid.lengthM).toBeCloseTo(0.52, 2)
    expect(FIXED_TATOOINE_ASSETS.speeder_bike_74z.lengthM).toBeCloseTo(3.3, 2)
    expect(verifyCanonRatio('sandcrawler').ratioToHuman).toBeCloseTo(36.8 / 1.8, 3)

    expect(isForbiddenLegacyModel('agy-town-npcs-aaa-v001/rigged_usds/anakin.usd')).toBe(true)
    expect(isForbiddenLegacyModel('agy-nedo-cloth-v001/cloth_usds/anakin_nedo.usd')).toBe(true)
    for (const url of Object.values(LIVE_ASSET_FALLBACKS)) {
      expect(isForbiddenLegacyModel(url)).toBe(false)
      expect(url.endsWith('.glb')).toBe(true)
    }

    const holder = new Group()
    const box = new Mesh(new BoxGeometry(2, 4, 2), new MeshBasicMaterial())
    box.position.y = 5 // floating 3 m above origin before normalization
    holder.add(box)
    const norm = normalizeCanonScale(holder, { heightM: 8.6 }, { axis: 'height' })
    expect(norm.size[1]).toBeCloseTo(8.6, 4)
    expect(norm.minY).toBe(0)
    expect(norm.ratioToHuman).toBeCloseTo(8.6 / 1.8, 3)
  })

  it('audits fallback transitions explicitly instead of silently masking R2 404s', async () => {
    clearFallbackAudit()
    const calls = []
    const loader = {
      async loadAsync(url) {
        calls.push(url)
        if (url.startsWith(FIXED_CDN_ROOT)) throw new Error('HTTP 404')
        return { scene: new Group(), animations: [] }
      },
    }
    const res = await loadFixedAssetWithFallback(loader, 'bantha')
    expect(res.source).toBe('local_verified_fallback')
    expect(calls).toHaveLength(2)
    expect(calls[1]).toBe(LIVE_ASSET_FALLBACKS.bantha)
    const audit = getFallbackAudit()
    expect(audit).toHaveLength(1)
    expect(audit[0]).toMatchObject({ assetId: 'bantha', to: LIVE_ASSET_FALLBACKS.bantha, reason: 'HTTP 404' })
    clearFallbackAudit()
  })
})
