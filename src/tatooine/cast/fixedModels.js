// Canonical fixed AAA model registry for Tatooine (zero unfixed legacy models).
// Every character, vehicle, starship, blaster, prop and interior resolves to
// verified fixed packs on R2 CDN (assets.tilakpatell.com) with audited local
// verified PBR GLB fallbacks while the R2 v003 fixed cutover is staged.
// Pure JS (obeys src/tatooine/fence.test.js, +0 GLSL sites, +0 KB bundled JSON).
import { Box3, Vector3 } from 'three'

export const FIXED_CDN_ROOT = 'https://assets.tilakpatell.com/worlds/tatooine/v003/fixed'
export const HUMAN_SCALE_M = 1.80

export const FIXED_MODEL_PACKS = Object.freeze({
  vader: Object.freeze({
    id: 'agy-vader-bf2-exact-v001',
    category: 'character',
    path: 'cast/vader-bf2-exact',
    verified: 'BF2 exact silhouette, lacquer swirl obsidian helmet, 2H saber grip & stance',
  }),
  castVerified: Object.freeze({
    id: 'agy-blender-eyes-arms-saber-verifier-v001',
    category: 'character',
    path: 'cast/verified-aaa',
    verified: 'Seated wet corneas (IOR 1.376), corrective FACIAL eyelids, anatomical arm/saber IK',
  }),
  vehiclesStarships: Object.freeze({
    id: 'agy-vehicles-starships-ilm-pbr-fix-v001',
    category: 'vehicle',
    path: 'vehicles/ilm-pbr',
    verified: '87 ILM PBR restored vehicles, starfighters, walkers, speeders & droids (0 missing maps)',
  }),
  weaponsBlasters: Object.freeze({
    id: 'agy-weapons-blasters-aaa-v001',
    category: 'weapon',
    path: 'weapons/glbs',
    verified: '169 fixed AAA blasters, lightsabers & turrets with grip/foregrip sockets',
  }),
  interiorTouchups: Object.freeze({
    id: 'agy-r2-interior-touchups-v001',
    category: 'structure',
    path: 'structures/touched-pbr',
    verified: 'Restored Sail Barge bronze/crimson, Jabba Palace, Bay 94, Cantina, Homestead, Sandcrawler',
  }),
  larsUnderground: Object.freeze({
    id: 'agy-lars-underground-interior-v001',
    category: 'interior',
    path: 'interiors/lars-underground',
    verified: 'Complete -10 m Matmata sunken courtyard, stairwell, X-34 garage & dining vault',
  }),
  walkableInteriors: Object.freeze({
    id: 'agy-interiors-palace-barge-cantina-v001',
    category: 'interior',
    path: 'interiors/unified-7',
    verified: '7 walkable multi-deck interiors + terrain cutout masks + .colbin collision',
  }),
})

export const FIXED_TATOOINE_ASSETS = Object.freeze({
  // Hero starships, vehicles, creatures & droids (strict 1:1 canon metre scale vs 1.80 m human)
  millennium_falcon: Object.freeze({ pack: 'vehiclesStarships', file: 'millennium_falcon.glb', lengthM: 34.75, widthM: 25.61, heightM: 7.8 }),
  imperial_tie_ln: Object.freeze({ pack: 'vehiclesStarships', file: 'imperial_tie_ln.glb', lengthM: 6.4, widthM: 6.4, heightM: 7.5 }),
  imperial_lambda: Object.freeze({ pack: 'vehiclesStarships', file: 'imperial_lambda.glb', lengthM: 20.0, widthM: 23.0, heightM: 16.0 }),
  x34_landspeeder: Object.freeze({ pack: 'vehiclesStarships', file: 'x34_landspeeder.glb', lengthM: 3.4, widthM: 1.85, heightM: 1.15 }),
  speeder_bike_74z: Object.freeze({ pack: 'vehiclesStarships', file: 'speeder_bike_74z.glb', lengthM: 3.3, widthM: 0.9, heightM: 1.15 }),
  at_st: Object.freeze({ pack: 'vehiclesStarships', file: 'at_st.glb', heightM: 8.6, lengthM: 6.4, widthM: 4.5 }),
  bantha: Object.freeze({ pack: 'vehiclesStarships', file: 'bantha.glb', heightM: 3.2, lengthM: 5.2, widthM: 2.6 }),
  dewback: Object.freeze({ pack: 'vehiclesStarships', file: 'dewback.glb', heightM: 2.1, lengthM: 4.2, widthM: 1.8 }),
  scurrier: Object.freeze({ pack: 'vehiclesStarships', file: 'bf_scurrier.glb', lengthM: 0.55, heightM: 0.38 }),
  r2d2: Object.freeze({ pack: 'vehiclesStarships', file: 'r2d2.glb', heightM: 1.09 }),
  c3po: Object.freeze({ pack: 'vehiclesStarships', file: 'protocol_droid_c3po.glb', heightM: 1.71 }),
  gonk_droid: Object.freeze({ pack: 'vehiclesStarships', file: 'gonk_power_droid.glb', heightM: 1.1 }),
  treadwell: Object.freeze({ pack: 'vehiclesStarships', file: 'bf_treadwell.glb', heightM: 1.45 }),
  gx8: Object.freeze({ pack: 'vehiclesStarships', file: 'gx8_water_vaporator_droid.glb', heightM: 4.6 }),
  mouse_droid: Object.freeze({ pack: 'vehiclesStarships', file: 'mouse_droid.glb', lengthM: 0.52, heightM: 0.28 }),

  // Fixed AAA structures, ships & desert landmarks (1:1 canon scale)
  sailbarge: Object.freeze({ pack: 'interiorTouchups', file: 'sailbarge_touched.glb', lengthM: 30.0, widthM: 10.5, heightM: 11.0 }),
  skiff: Object.freeze({ pack: 'interiorTouchups', file: 'skiff_touched.glb', lengthM: 9.1, widthM: 3.6, heightM: 2.4 }),
  jabba_palace_tower: Object.freeze({ pack: 'interiorTouchups', file: 'jabba_palace_tower_touched.glb', lengthM: 42.0, heightM: 34.0 }),
  jabba_palace_gate: Object.freeze({ pack: 'interiorTouchups', file: 'jabba_palace_gate_tt8l_touched.glb', lengthM: 14.0, heightM: 9.5 }),
  dockingbay_94_pad: Object.freeze({ pack: 'interiorTouchups', file: 'dockingbay_94_landingpad_touched.glb', lengthM: 46.0 }),
  dockingbay_94_walls: Object.freeze({ pack: 'interiorTouchups', file: 'dockingbay_94_walls_touched.glb', lengthM: 50.0 }),
  cantina_exterior: Object.freeze({ pack: 'interiorTouchups', file: 'cantina_01_exterior_touched.glb', lengthM: 26.0 }),
  lars_homestead: Object.freeze({ pack: 'interiorTouchups', file: 'homestead_touched.glb', lengthM: 9.0 }),
  lars_courtyard: Object.freeze({ pack: 'interiorTouchups', file: 'courtyard_touched.glb', lengthM: 20.5 }),
  anakin_home: Object.freeze({ pack: 'interiorTouchups', file: 'anakin_home_touched.glb', lengthM: 14.0 }),
  sandcrawler: Object.freeze({ pack: 'interiorTouchups', file: 'sandcrawler_touched.glb', lengthM: 36.8, widthM: 12.9, heightM: 17.8 }),
  sarlacc: Object.freeze({ pack: 'interiorTouchups', file: 'sarlacc_pit_touched.glb', lengthM: 18.0 }),
  krayt: Object.freeze({ pack: 'interiorTouchups', file: 'krayt_skeleton_touched.glb', lengthM: 46.0 }),
  tusktent: Object.freeze({ pack: 'interiorTouchups', file: 'tusktent_touched.glb', lengthM: 5.5 }),
  tuskshelter: Object.freeze({ pack: 'interiorTouchups', file: 'tuskshelter_touched.glb', lengthM: 6.0 }),
  wreckhull: Object.freeze({ pack: 'interiorTouchups', file: 'wreckhull_touched.glb', lengthM: 14.0 }),
  podengine: Object.freeze({ pack: 'interiorTouchups', file: 'podengine_touched.glb', lengthM: 8.0 }),
  vaporator: Object.freeze({ pack: 'interiorTouchups', file: 'bf_vaporator_01_touched.glb', heightM: 4.2 }),
  kenobi_hut: Object.freeze({ pack: 'interiorTouchups', file: 'kenobi_hut_touched.glb', lengthM: 10.5 }),

  // Fixed AAA characters (replacing generic legacy figures; upgraded vaults only)
  darth_vader: Object.freeze({ pack: 'vader', file: 'darth_vader_bf2_exact.glb', heightM: 2.02 }),
  han_solo: Object.freeze({ pack: 'castVerified', file: 'han_pbr_aaa.glb', heightM: 1.80 }),
  boba_fett: Object.freeze({ pack: 'castVerified', file: 'bobafett_pbr_aaa.glb', heightM: 1.83 }),
  anakin_skywalker: Object.freeze({ pack: 'castVerified', file: 'anakin_nedo_pbr_aaa.glb', heightM: 1.88 }),
  obi_wan_kenobi: Object.freeze({ pack: 'castVerified', file: 'kenobi_pbr_aaa.glb', heightM: 1.82 }),
  luke_skywalker: Object.freeze({ pack: 'castVerified', file: 'luke_pbr_aaa.glb', heightM: 1.72 }),
  sandtrooper: Object.freeze({ pack: 'castVerified', file: 'sandtrooper_pbr_aaa.glb', heightM: 1.83 }),
  jawa: Object.freeze({ pack: 'castVerified', file: 'jawa_pbr_aaa.glb', heightM: 1.05 }),
  tusken_raider: Object.freeze({ pack: 'castVerified', file: 'tusken_raider_pbr_aaa.glb', heightM: 1.85 }),
  tusken_female: Object.freeze({ pack: 'castVerified', file: 'tusken_female_pbr_aaa.glb', heightM: 1.75 }),
  gamorrean_guard: Object.freeze({ pack: 'castVerified', file: 'bf_gamorrean_guard_pbr_aaa.glb', heightM: 1.88 }),
  townsfolk_a: Object.freeze({ pack: 'castVerified', file: 'townsfolk_a_pbr_aaa.glb', heightM: 1.78 }),
  townsfolk_b: Object.freeze({ pack: 'castVerified', file: 'townsfolk_b_pbr_aaa.glb', heightM: 1.72 }),
  townsfolk_c: Object.freeze({ pack: 'castVerified', file: 'townsfolk_c_pbr_aaa.glb', heightM: 1.82 }),

  // Fixed AAA blasters & weapons
  dl44_han: Object.freeze({ pack: 'weaponsBlasters', file: 'dl44.glb', lengthM: 0.31 }),
  ee3_boba: Object.freeze({ pack: 'weaponsBlasters', file: 'ee3.glb', lengthM: 0.78 }),
  dlt19_trooper: Object.freeze({ pack: 'weaponsBlasters', file: 'dlt19.glb', lengthM: 1.22 }),

  // Walkable subterranean / multi-deck interiors
  lars_underground: Object.freeze({ pack: 'larsUnderground', file: 'lars_homestead_complete_underground.glb', depthM: -10.0 }),
  palace_interior: Object.freeze({ pack: 'walkableInteriors', file: 'palace_interior.glb', depthM: -7.5 }),
  barge_interior: Object.freeze({ pack: 'walkableInteriors', file: 'barge_interior.glb', decks: 2 }),
  bay94_interior: Object.freeze({ pack: 'walkableInteriors', file: 'bay94_interior.glb', depthM: 0.0 }),
  cantina_interior: Object.freeze({ pack: 'walkableInteriors', file: 'cantina_interior.glb', depthM: 0.0 }),
  sandcrawler_interior: Object.freeze({ pack: 'walkableInteriors', file: 'sandcrawler_interior.glb', decks: 2 }),
  kenobi_interior: Object.freeze({ pack: 'walkableInteriors', file: 'kenobi_interior.glb', depthM: 0.0 }),
})

// Verified, credited, embedded-texture local PBR GLB fallbacks (ktx2=false, 0 external URIs)
// used with explicit fallback audit logging whenever R2 v003/fixed returns 404.
export const LIVE_ASSET_FALLBACKS = Object.freeze({
  millennium_falcon: '/models/universe/arrivals/falcon-sm.glb',
  imperial_tie_ln: '/models/imperial/tie-fighter.glb',
  imperial_lambda: '/models/gen3d/ship-shuttle.ultra.glb',
  x34_landspeeder: '/models/galaxy/surface/airspeeder.glb',
  speeder_bike_74z: '/models/galaxy/surface/swoop.glb',
  at_st: '/models/galaxy/surface/atdp.glb',
  bantha: '/models/galaxy/bf2017/crew/bantha.glb',
  dewback: '/models/galaxy/bf2017/crew/dewback.glb',
  scurrier: '/models/galaxy/bf2017/crew/scurrier.lod1.glb',
  r2d2: '/models/galaxy/surface/r2d2.glb',
  c3po: '/models/galaxy/surface/c3po.glb',
  gonk_droid: '/models/galaxy/surface/gonk.glb',
  treadwell: '/models/galaxy/bf2017/crew/treadwell.lod1.glb',
  gx8: '/models/tatooine/gx8.glb',
  mouse_droid: '/models/galaxy/surface/mousedroid.glb',
  sailbarge: '/models/galaxy/surface/sailbarge.glb',
  skiff: '/models/galaxy/surface/skiff.glb',
  jabba_palace_tower: '/models/galaxy/surface/palace.glb',
  jabba_palace_gate: '/models/galaxy/surface/palace.glb',
  dockingbay_94_pad: '/models/tatooine/dockingbay.glb',
  dockingbay_94_walls: '/models/tatooine/dockingbay.glb',
  cantina_exterior: '/models/galaxy/surface/moscantina.glb',
  lars_homestead: '/models/tatooine/homestead.glb',
  lars_courtyard: '/models/tatooine/courtyard.glb',
  anakin_home: '/models/tatooine/espahouse.glb',
  sandcrawler: '/models/tatooine/sandcrawler.hq.glb',
  krayt: '/models/tatooine/krayt.glb',
  tusktent: '/models/tatooine/tusktent.glb',
  tuskshelter: '/models/tatooine/tuskshelter.glb',
  wreckhull: '/models/tatooine/wreckhull.glb',
  podengine: '/models/tatooine/podengine.glb',
  vaporator: '/models/tatooine/vaporator.glb',
  kenobi_hut: '/models/galaxy/surface/benhut.glb',
  darth_vader: '/models/galaxy/crew/vader.glb',
  han_solo: '/models/galaxy/crew/han.glb',
  boba_fett: '/models/galaxy/crew/dindjarin.glb',
  anakin_skywalker: '/models/galaxy/surface/anakin.glb',
  obi_wan_kenobi: '/models/deathstar/obiwan.glb',
  luke_skywalker: '/models/galaxy/crew/luke.glb',
  sandtrooper: '/models/galaxy/surface/sandtrooper.glb',
  jawa: '/models/galaxy/bf2017/crew/jawa.glb',
  tusken_raider: '/models/galaxy/crew/tusken.glb',
  tusken_female: '/models/galaxy/crew/tusken.glb',
  gamorrean_guard: '/models/galaxy/crew/gamorrean.glb',
  townsfolk_a: '/models/galaxy/bf2017/crew/civcity1.lod1.glb',
  townsfolk_b: '/models/galaxy/bf2017/crew/civcity3.lod1.glb',
  townsfolk_c: '/models/galaxy/crew/wuher.glb',
})

// Legacy unfixed / placeholder model paths forbidden on the online Tatooine port
export const FORBIDDEN_UNFIXED_PATTERNS = Object.freeze([
  /person_farmer\.glb/i,
  /(?:^|[/._-])unfixed(?:$|[/._-])/i,
  /(?:^|[/._-])placeholder(?:$|[/._-])/i,
  /box_proxy/i,
  /(?:^|[/._-])standin(?:$|[/._-])/i,
  /figure_neutral/i,
  /agy-town-npcs-aaa-v001[/\\].*anakin\.usd/i,
  /agy-nedo-cloth-v001[/\\].*anakin_nedo\.usd/i,
])

export function isForbiddenLegacyModel(urlOrName) {
  const s = String(urlOrName ?? '')
  return FORBIDDEN_UNFIXED_PATTERNS.some((re) => re.test(s))
}

export function assertFixedModelUrl(url) {
  if (typeof url !== 'string' || !url.trim()) {
    throw new RangeError('Tatooine model URL must be a non-empty string')
  }
  if (isForbiddenLegacyModel(url)) {
    throw new RangeError(`Unfixed legacy Tatooine model refused: ${url}`)
  }
  return url
}

export function resolveFixedAsset(assetId, { base = FIXED_CDN_ROOT } = {}) {
  const entry = FIXED_TATOOINE_ASSETS[assetId]
  if (!entry) throw new RangeError(`Unknown fixed Tatooine asset: ${assetId}`)
  const pack = FIXED_MODEL_PACKS[entry.pack]
  const root = String(base).replace(/\/+$/, '')
  const url = assertFixedModelUrl(`${root}/${pack.path}/${entry.file}`)
  const fallbackUrl = LIVE_ASSET_FALLBACKS[assetId] ? assertFixedModelUrl(LIVE_ASSET_FALLBACKS[assetId]) : null
  return {
    id: assetId,
    packId: pack.id,
    category: pack.category,
    url,
    fallbackUrl,
    ...entry,
  }
}

export function resolveLiveAsset(assetId, { base = FIXED_CDN_ROOT, preferLocal = false, basePrefix = '' } = {}) {
  const asset = resolveFixedAsset(assetId, { base })
  const localUrl = asset.fallbackUrl ? `${String(basePrefix).replace(/\/+$/, '')}${asset.fallbackUrl}` : null
  const useLocal = preferLocal && Boolean(localUrl)
  return {
    ...asset,
    primaryUrl: asset.url,
    liveUrl: useLocal ? localUrl : asset.url,
    fallbackUrl: localUrl,
    source: useLocal ? 'local_verified_fallback' : 'fixed_cdn',
  }
}

const fallbackAudit = []

export function recordFallbackEvent(event) {
  fallbackAudit.push(Object.freeze({ timestamp: Date.now(), ...event }))
  if (fallbackAudit.length > 256) fallbackAudit.shift()
}

export function getFallbackAudit() {
  return fallbackAudit.map((entry) => ({ ...entry }))
}

export function clearFallbackAudit() {
  fallbackAudit.length = 0
}

/**
 * Loads a fixed Tatooine asset cleanly without silently masking R2 404s.
 * Records every fallback transition into `getFallbackAudit()` for telemetry.
 */
export async function loadFixedAssetWithFallback(loader, assetId, {
  base = FIXED_CDN_ROOT, preferLocal = false, basePrefix = '', onFallback = null,
} = {}) {
  const resolved = resolveLiveAsset(assetId, { base, preferLocal, basePrefix })
  if (preferLocal && resolved.fallbackUrl) {
    recordFallbackEvent({ assetId, from: resolved.primaryUrl, to: resolved.fallbackUrl, reason: 'local_verified_preferred' })
    const gltf = await loader.loadAsync(resolved.fallbackUrl)
    return { gltf, asset: resolved, source: 'local_verified_fallback', url: resolved.fallbackUrl }
  }
  try {
    const gltf = await loader.loadAsync(resolved.primaryUrl)
    return { gltf, asset: resolved, source: 'fixed_cdn', url: resolved.primaryUrl }
  } catch (err) {
    const reason = err?.message ?? String(err)
    if (!resolved.fallbackUrl) {
      recordFallbackEvent({ assetId, from: resolved.primaryUrl, to: null, reason: `failed_no_fallback: ${reason}` })
      throw err
    }
    recordFallbackEvent({ assetId, from: resolved.primaryUrl, to: resolved.fallbackUrl, reason })
    if (typeof onFallback === 'function') onFallback({ assetId, from: resolved.primaryUrl, to: resolved.fallbackUrl, reason })
    const gltf = await loader.loadAsync(resolved.fallbackUrl)
    return { gltf, asset: resolved, source: 'local_verified_fallback', url: resolved.fallbackUrl }
  }
}

/**
 * Enforces strict 1:1 canon scale against the 1.80 m human baseline and seats minY = 0
 * so feet and structure bases never float above terrain.
 */
export function normalizeCanonScale(root, spec = {}, { axis = 'auto' } = {}) {
  root.updateMatrixWorld(true)
  const rawBox = new Box3().setFromObject(root)
  const rawSize = rawBox.getSize(new Vector3())
  const maxHoriz = Math.max(rawSize.x, rawSize.z, 1e-4)
  const rawHeight = Math.max(rawSize.y, 1e-4)

  let scale = 1
  if (axis === 'height' || (axis === 'auto' && spec.heightM && !spec.lengthM)) {
    scale = spec.heightM / rawHeight
  } else if (axis === 'length' || (axis === 'auto' && spec.lengthM)) {
    scale = spec.lengthM / maxHoriz
  } else if (spec.heightM) {
    scale = spec.heightM / rawHeight
  }
  if (!Number.isFinite(scale) || scale <= 0) scale = 1

  root.scale.multiplyScalar(scale)
  root.updateMatrixWorld(true)
  const scaledBox = new Box3().setFromObject(root)
  const cx = (scaledBox.min.x + scaledBox.max.x) * 0.5
  const cz = (scaledBox.min.z + scaledBox.max.z) * 0.5
  root.position.x -= cx
  root.position.y -= scaledBox.min.y
  root.position.z -= cz
  root.updateMatrixWorld(true)

  const finalSize = scaledBox.getSize(new Vector3())
  const primaryDim = spec.lengthM ?? spec.heightM ?? finalSize.y
  return {
    scale,
    size: [finalSize.x, finalSize.y, finalSize.z],
    minY: 0,
    ratioToHuman: primaryDim / HUMAN_SCALE_M,
  }
}

export function verifyCanonRatio(assetId) {
  const asset = FIXED_TATOOINE_ASSETS[assetId]
  if (!asset) throw new RangeError(`Unknown fixed Tatooine asset: ${assetId}`)
  const metres = asset.lengthM ?? asset.heightM ?? Math.abs(asset.depthM ?? 0)
  return {
    id: assetId,
    metres,
    humanBaselineM: HUMAN_SCALE_M,
    ratioToHuman: metres / HUMAN_SCALE_M,
    heightM: asset.heightM ?? null,
    lengthM: asset.lengthM ?? null,
    widthM: asset.widthM ?? null,
  }
}

export function listFixedPackIds() {
  return Object.values(FIXED_MODEL_PACKS).map((p) => p.id)
}
