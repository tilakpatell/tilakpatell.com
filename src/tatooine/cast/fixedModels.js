// Canonical fixed AAA model registry for Tatooine (zero unfixed legacy models).
// Every character, vehicle, starship, blaster, prop and interior resolves solely
// to the verified fixed packs published on R2 CDN (assets.tilakpatell.com).
// Pure JS (obeys src/tatooine/fence.test.js, +0 GLSL sites, +0 KB bundled JSON).

export const FIXED_CDN_ROOT = 'https://assets.tilakpatell.com/worlds/tatooine/v003/fixed'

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
  // Hero starships, vehicles & droids (1:1 canon meter scale)
  millennium_falcon: Object.freeze({ pack: 'vehiclesStarships', file: 'millennium_falcon.glb', lengthM: 34.75 }),
  x34_landspeeder: Object.freeze({ pack: 'vehiclesStarships', file: 'x34_landspeeder.glb', lengthM: 3.4 }),
  at_st: Object.freeze({ pack: 'vehiclesStarships', file: 'at_st.glb', heightM: 8.6 }),
  bantha: Object.freeze({ pack: 'vehiclesStarships', file: 'bantha.glb', heightM: 3.2 }),
  dewback: Object.freeze({ pack: 'vehiclesStarships', file: 'dewback.glb', heightM: 2.1 }),
  r2d2: Object.freeze({ pack: 'vehiclesStarships', file: 'r2d2.glb', heightM: 1.09 }),
  c3po: Object.freeze({ pack: 'vehiclesStarships', file: 'protocol_droid_c3po.glb', heightM: 1.71 }),
  gonk_droid: Object.freeze({ pack: 'vehiclesStarships', file: 'gonk_power_droid.glb', heightM: 1.1 }),

  // Fixed AAA structures & landmarks
  sailbarge: Object.freeze({ pack: 'interiorTouchups', file: 'sailbarge_touched.glb', lengthM: 30.0 }),
  skiff: Object.freeze({ pack: 'interiorTouchups', file: 'skiff_touched.glb', lengthM: 9.5 }),
  jabba_palace_tower: Object.freeze({ pack: 'interiorTouchups', file: 'jabba_palace_tower_touched.glb', lengthM: 42.0 }),
  jabba_palace_gate: Object.freeze({ pack: 'interiorTouchups', file: 'jabba_palace_gate_tt8l_touched.glb', lengthM: 14.0 }),
  dockingbay_94_pad: Object.freeze({ pack: 'interiorTouchups', file: 'dockingbay_94_landingpad_touched.glb', lengthM: 46.0 }),
  dockingbay_94_walls: Object.freeze({ pack: 'interiorTouchups', file: 'dockingbay_94_walls_touched.glb', lengthM: 50.0 }),
  cantina_exterior: Object.freeze({ pack: 'interiorTouchups', file: 'cantina_01_exterior_touched.glb', lengthM: 26.0 }),
  lars_homestead: Object.freeze({ pack: 'interiorTouchups', file: 'homestead_touched.glb', lengthM: 14.0 }),
  lars_courtyard: Object.freeze({ pack: 'interiorTouchups', file: 'courtyard_touched.glb', lengthM: 20.5 }),
  sandcrawler: Object.freeze({ pack: 'interiorTouchups', file: 'sandcrawler_touched.glb', lengthM: 36.8 }),

  // Fixed AAA characters (replacing generic person_farmer.glb)
  darth_vader: Object.freeze({ pack: 'vader', file: 'darth_vader_bf2_exact.glb', heightM: 2.02 }),
  han_solo: Object.freeze({ pack: 'castVerified', file: 'han_pbr_aaa.glb', heightM: 1.80 }),
  boba_fett: Object.freeze({ pack: 'castVerified', file: 'bobafett_pbr_aaa.glb', heightM: 1.83 }),
  anakin_skywalker: Object.freeze({ pack: 'castVerified', file: 'anakin_nedo_pbr_aaa.glb', heightM: 1.88 }),
  obi_wan_kenobi: Object.freeze({ pack: 'castVerified', file: 'kenobi_pbr_aaa.glb', heightM: 1.82 }),
  luke_skywalker: Object.freeze({ pack: 'castVerified', file: 'luke_pbr_aaa.glb', heightM: 1.72 }),
  sandtrooper: Object.freeze({ pack: 'castVerified', file: 'sandtrooper_pbr_aaa.glb', heightM: 1.83 }),
  jawa: Object.freeze({ pack: 'castVerified', file: 'jawa_pbr_aaa.glb', heightM: 1.05 }),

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

// Legacy unfixed / placeholder model paths forbidden on the online Tatooine port
export const FORBIDDEN_UNFIXED_PATTERNS = Object.freeze([
  /person_farmer\.glb/i,
  /(?:^|[/._-])unfixed(?:$|[/._-])/i,
  /(?:^|[/._-])placeholder(?:$|[/._-])/i,
  /box_proxy/i,
  /(?:^|[/._-])standin(?:$|[/._-])/i,
  /figure_neutral/i,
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
  return {
    id: assetId,
    packId: pack.id,
    category: pack.category,
    url,
    ...entry,
  }
}

export function listFixedPackIds() {
  return Object.values(FIXED_MODEL_PACKS).map((p) => p.id)
}
