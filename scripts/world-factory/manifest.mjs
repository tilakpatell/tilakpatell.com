const SCHEMA = 'world.factory.v1'
const TILE_SCHEMA = 'v003.t3tile'
const ROOT = 'https://assets.tilakpatell.com/worlds'

const worlds = {
  tatooine: { radiusM: 5232500, gravityG: 1, dayHours: 23, axialTiltDeg: 12, weather: 'sandstorm' },
  hoth: { radiusM: 3600000, dayHours: 23, weather: 'blizzard' },
  naboo: { datum: 'sea', seaLevelM: 0, weather: 'rain' },
  mustafar: { datum: 'lava', seaLevelM: 0, weather: 'volcanicAsh' },
  coruscant: { radiusM: 6120000, gravityG: 1, dayHours: 24, weather: 'rain' },
  endor: { weather: 'rain' },
  bespin: { datum: 'cloud-deck', seaLevelM: 0, weather: 'clouds' },
  kamino: { radiusM: 9635000, gravityG: 1, dayHours: 27, datum: 'sea', seaLevelM: 0, weather: 'rain' },
}

export const WORLD_IDS = Object.freeze(Object.keys(worlds))
const WEATHER = new Set(Object.values(worlds).map(({ weather }) => weather))
const AREA_IDS = ['erg', 'jundland', 'mesas', 'chott', 'flats', 'ranges', 'canyons']
const PHYSICS_IDS = ['sand', 'dune_sand', 'gravel', 'hardpan', 'salt_crust', 'mud', 'rock']
const SET_IDS = ['sand', 'ripples', 'gravel', 'hardpan', 'outcrop', 'saltcrust']
const SITES = [
  ['lars', 3000, -3600, 0, 162.611, -80, -80, 80, 80],
  ['palace', 4090, 18290, 200, -60.905, -22, -18.5, 22, 34],
  ['barge', 10090, 28682, 0, 25.109, -39.156, -39.192, 39.156, 39.192],
  ['cantina', -1400, -2330, 0, 64.237, -28, -32, 28, 34],
  ['bay94', -1460, -2400, 0, 64.525, -46, -46, 46, 46],
  ['sandcrawler', 5300, 1500, 0, 56.297, -32, -32, 32, 34],
  ['kenobi', 7800, 2600, 0, 74.907, -22, -20, 22, 20],
]

const FIXED_PACKS = [
  'agy-vader-bf2-exact-v001',
  'agy-blender-eyes-arms-saber-verifier-v001',
  'agy-vehicles-starships-ilm-pbr-fix-v001',
  'agy-weapons-blasters-aaa-v001',
  'agy-r2-interior-touchups-v001',
  'agy-lars-underground-interior-v001',
  'agy-interiors-palace-barge-cantina-v001',
]
const FORBIDDEN_UNFIXED = /person_farmer\.glb|(?:^|[/._-])(unfixed|placeholder|standin)(?:$|[/._-])|figure_neutral/i

function table(ids) {
  return Object.fromEntries(ids.map((id, index) => [index + 1, id]))
}

export function createManifest(world = 'tatooine', { version = 'v003' } = {}) {
  if (!WORLD_IDS.includes(world)) throw new Error('Unknown world ' + world)
  if (typeof version !== 'string' || !/^[a-z\d]+(?:[.-][a-z\d]+)*$/i.test(version)) {
    throw new Error('Invalid world version')
  }
  const root = ROOT + '/' + world + '/' + version
  const tatooine = world === 'tatooine'
  const { weather, ...body } = worlds[world]
  const siteUrl = root + '/interiors/'
  const surfaces = root + '/surfaces/'
  return {
    schema: SCHEMA,
    id: world,
    body: { radiusM: null, gravityG: null, dayHours: null, axialTiltDeg: null, datum: 'radial', seaLevelM: null, ...body },
    planetTiles: {
      schema: TILE_SCHEMA, levels: [0, 7], heroLevels: [8, 10],
      heightEncoding: { minM: tatooine ? -1000 : null, stepM: tatooine ? 0.1 : null },
      coverageUrl: root + '/coverage.json',
      tileUrlTemplate: root + '/tiles/{level}/{face}/{row}_{column}.t3tile',
      areaTable: table(tatooine ? AREA_IDS : []),
      physicsTable: table(tatooine ? PHYSICS_IDS : []),
    },
    surfaces: {
      progressiveBaseSize: 1024, maxSize: 4096, microFadeM: [80, 260],
      sets: tatooine ? SET_IDS.map((id) => ({
        id, metres: null,
        colorh: surfaces + id + '/colorh.{size}.ktx2',
        normal: surfaces + id + '/normal.{size}.ktx2',
        arm: surfaces + id + '/arm.{size}.ktx2',
      })) : [],
    },
    atmosphere: {
      suns: tatooine ? [
        { kelvin: 5770, angularDeg: 0.53, relativeFlux: 0.56, orbit: null },
        { kelvin: 5560, angularDeg: 0.51, relativeFlux: 0.44, orbit: null },
      ] : [],
      rayleigh: null, mie: null, mieG: null, ozone: null, weather,
    },
    districts: { placesUrl: root + '/places.json', cellsUrl: root + '/cells.json', roadsUrl: root + '/roads.json' },
    interiors: tatooine ? SITES.map(([id, x, z, yawDeg, oracleGroundH_m, minX, minZ, maxX, maxZ]) => ({
      id, worldAnchor: { x, z, yawDeg, groundY: null, oracleGroundH_m }, footprintXZ: [[minX, minZ], [maxX, maxZ]],
      cutoutMaskUrl: siteUrl + id + '.cutouts.ktx2',
      interiorGlbUrl: siteUrl + id + '.glb',
      collisionBinUrl: siteUrl + id + '.colbin.gz',
      portalsJsonUrl: siteUrl + 'tatooine_interiors_portals.json',
      probesUrl: siteUrl + id + '.probes.json',
    })) : [],
    cast: {
      sharedClipsUrl: root + '/cast/clips.glb', rosterUrl: root + '/cast/roster.json',
      ...(tatooine && {
        forceFxSpecUrl: root + '/cast/force_fx_realtime_webgl_spec_v002.json',
        fixedPacks: [...FIXED_PACKS],
      }),
    },
    parity: {
      camerasUrl: root + '/parity/cameras.json', karmaSha256: null, cyclesSha256: null,
      ssim: null, gpuMs1440p: null, peakVramMB: null,
    },
  }
}

function requireAt(valid, path, expected) {
  if (!valid) throw new Error(path + ' must be ' + expected)
}

function object(value, path) {
  requireAt(value !== null && typeof value === 'object' && !Array.isArray(value), path, 'an object')
  return value
}

function number(value, path, min, max = Infinity, allowNull = true) {
  if (allowNull && value === null) return
  requireAt(Number.isFinite(value) && value >= min && value <= max, path, 'a finite number in range')
}

function positive(value, path) {
  number(value, path, Number.MIN_VALUE)
}

function url(value, path, optional = false) {
  if (optional && (value === null || value === undefined)) return
  requireAt(typeof value === 'string' && /^https?:\/\/[^\s]+$/.test(value) && URL.canParse(value), path, 'an HTTP(S) asset URL')
}

function tuple(value, length, path) {
  requireAt(Array.isArray(value) && value.length === length && value.every(Number.isFinite), path, 'a finite ' + length + '-tuple')
}

function rows(value, path, validateRow) {
  requireAt(Array.isArray(value), path, 'an array')
  const ids = new Set()
  for (const [index, row] of value.entries()) {
    const at = path + '[' + index + ']'
    object(row, at)
    requireAt(typeof row.id === 'string' && /^[a-z][a-z\d_-]*$/.test(row.id) && !ids.has(row.id), at + '.id', 'a unique asset id')
    ids.add(row.id)
    validateRow(row, at)
  }
}

function categoryTable(value, path, minimumEntries) {
  const entries = Object.entries(object(value, path))
  requireAt(entries.length >= minimumEntries && entries.length <= 7, path, 'a table of up to seven identifiers')
  const ids = new Set()
  for (const [index, [key, id]] of entries.entries()) {
    requireAt(key === String(index + 1) && typeof id === 'string' && /^[a-z][a-z\d_-]*$/.test(id) && !ids.has(id),
      path + '.' + key, 'a unique identifier with contiguous one-based numbering')
    ids.add(id)
  }
}

function validateTerrain(tiles, surfaces, tatooine) {
  const tilePath = 'planetTiles.'
  requireAt(tiles.schema === TILE_SCHEMA, tilePath + 'schema', TILE_SCHEMA)
  tuple(tiles.levels, 2, tilePath + 'levels')
  tuple(tiles.heroLevels, 2, tilePath + 'heroLevels')
  const [first, last] = tiles.levels
  const [heroFirst, heroLast] = tiles.heroLevels
  requireAt(first === 0 && [last, heroFirst, heroLast].every(Number.isInteger) &&
    last >= first && heroFirst === last + 1 && heroLast >= heroFirst && heroLast <= 30, tilePath + 'heroLevels', 'contiguous with base levels')
  const height = object(tiles.heightEncoding, tilePath + 'heightEncoding')
  number(height.minM, tilePath + 'heightEncoding.minM', -Infinity)
  positive(height.stepM, tilePath + 'heightEncoding.stepM')
  url(tiles.coverageUrl, tilePath + 'coverageUrl')
  url(tiles.tileUrlTemplate, tilePath + 'tileUrlTemplate')
  requireAt(['{level}', '{face}', '{row}', '{column}'].every((part) => tiles.tileUrlTemplate.includes(part)),
    tilePath + 'tileUrlTemplate', 'a level, face, row and column template')
  categoryTable(tiles.areaTable, tilePath + 'areaTable', tatooine ? 7 : 0)
  categoryTable(tiles.physicsTable, tilePath + 'physicsTable', tatooine ? 7 : 0)
  requireAt(surfaces.progressiveBaseSize === 1024 && [1024, 2048, 4096].includes(surfaces.maxSize),
    'surfaces', 'a 1024px progressive base with a supported maximum')
  tuple(surfaces.microFadeM, 2, 'surfaces.microFadeM')
  requireAt(surfaces.microFadeM[0] >= 0 && surfaces.microFadeM[0] < surfaces.microFadeM[1], 'surfaces.microFadeM', 'an increasing distance range')
  rows(surfaces.sets, 'surfaces.sets', (set, path) => {
    positive(set.metres, path + '.metres')
    for (const map of ['colorh', 'normal', 'arm']) url(set[map], path + '.' + map)
  })
}

function validateAtmosphere(atmosphere, tatooine) {
  requireAt(Array.isArray(atmosphere.suns) && atmosphere.suns.length <= 2 && (!tatooine || atmosphere.suns.length === 2),
    'atmosphere.suns', 'an array of supported stars')
  for (const [index, sun] of atmosphere.suns.entries()) {
    const path = 'atmosphere.suns[' + index + ']'
    object(sun, path)
    for (const field of ['kelvin', 'angularDeg', 'relativeFlux']) {
      number(sun[field], path + '.' + field, Number.MIN_VALUE, field === 'angularDeg' ? 180 : Infinity, false)
    }
    if (sun.orbit !== null) object(sun.orbit, path + '.orbit')
  }
  for (const field of ['rayleigh', 'mie', 'ozone']) {
    const value = atmosphere[field]
    const path = 'atmosphere.' + field
    if (Array.isArray(value)) {
      tuple(value, 3, path)
      for (const coefficient of value) number(coefficient, path, 0)
    } else number(value, path, 0)
  }
  number(atmosphere.mieG, 'atmosphere.mieG', -1, 1)
  requireAt(WEATHER.has(atmosphere.weather), 'atmosphere.weather', 'a supported weather preset')
  url(atmosphere.lutUrl, 'atmosphere.lutUrl', true)
}

/** Validate the asset plan. Null values reserve measurements and inputs still to be authored. */
export function validateManifest(manifest) {
  object(manifest, 'manifest')
  requireAt(manifest.schema === SCHEMA, 'schema', SCHEMA)
  requireAt(WORLD_IDS.includes(manifest.id), 'id', 'a supported world')
  const { body, planetTiles, surfaces, atmosphere, districts, interiors, cast, parity } = manifest
  const tatooine = manifest.id === 'tatooine'
  object(body, 'body')
  for (const key of ['radiusM', 'gravityG', 'dayHours']) positive(body[key], 'body.' + key)
  number(body.axialTiltDeg, 'body.axialTiltDeg', 0, 180)
  number(body.seaLevelM, 'body.seaLevelM', -Infinity)
  requireAt(typeof body.datum === 'string' && body.datum.trim() !== '', 'body.datum', 'a named datum')
  validateTerrain(object(planetTiles, 'planetTiles'), object(surfaces, 'surfaces'), tatooine)
  validateAtmosphere(object(atmosphere, 'atmosphere'), tatooine)
  object(districts, 'districts')
  for (const key of ['placesUrl', 'cellsUrl', 'roadsUrl']) url(districts[key], 'districts.' + key)
  rows(interiors, 'interiors', (site, path) => {
    const anchor = object(site.worldAnchor, path + '.worldAnchor')
    for (const axis of ['x', 'z', 'yawDeg']) number(anchor[axis], path + '.worldAnchor.' + axis, -Infinity, Infinity, false)
    number(anchor.groundY, path + '.worldAnchor.groundY', -Infinity)
    if (anchor.oracleGroundH_m !== undefined) number(anchor.oracleGroundH_m, path + '.worldAnchor.oracleGroundH_m', -Infinity)
    const footprint = site.footprintXZ
    requireAt(Array.isArray(footprint) && footprint.length === 2, path + '.footprintXZ', 'an XZ bounds pair')
    for (const point of footprint) tuple(point, 2, path + '.footprintXZ')
    requireAt(footprint[0][0] < footprint[1][0] && footprint[0][1] < footprint[1][1], path + '.footprintXZ', 'increasing XZ bounds')
    for (const key of ['cutoutMaskUrl', 'interiorGlbUrl', 'collisionBinUrl', 'portalsJsonUrl', 'probesUrl']) url(site[key], path + '.' + key)
  })
  object(cast, 'cast')
  for (const key of ['sharedClipsUrl', 'rosterUrl']) {
    url(cast[key], 'cast.' + key)
    requireAt(!FORBIDDEN_UNFIXED.test(cast[key]), 'cast.' + key, 'a fixed AAA asset URL (no legacy unfixed placeholders)')
  }
  url(cast.forceFxSpecUrl, 'cast.forceFxSpecUrl', true)
  if (cast.fixedPacks !== undefined) {
    requireAt(Array.isArray(cast.fixedPacks) && cast.fixedPacks.length > 0 && cast.fixedPacks.every((p) => typeof p === 'string' && p.trim() !== ''), 'cast.fixedPacks', 'a non-empty list of verified fixed pack IDs')
  }
  object(parity, 'parity')
  url(parity.camerasUrl, 'parity.camerasUrl')
  for (const key of ['karmaSha256', 'cyclesSha256']) {
    requireAt(parity[key] === null || (typeof parity[key] === 'string' && /^[a-f\d]{64}$/i.test(parity[key])),
      'parity.' + key, 'a SHA-256 hex digest or null')
  }
  number(parity.ssim, 'parity.ssim', -1, 1)
  positive(parity.gpuMs1440p, 'parity.gpuMs1440p')
  positive(parity.peakVramMB, 'parity.peakVramMB')
  return manifest
}
