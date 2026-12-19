// Tatooine's three render tiers, one controller (Wave 3, #3001):
//   Tier 1, gameplay at 60 to 120 fps: hybrid reflections on the hero chrome
//     (speeders, ships, the cantina's bar, the vaporators), a warm ochre SSGI
//     bounce for the canyons and a single-pass AgX - Punchy 33³ LUT.
//   Tier 2, ?pt=live: interactive WebGPU path tracing, ReSTIR DI over the twin
//     suns and the town's lamps, a two-level BVH refitting only what moves,
//     and a temporal upscaler.
//   Tier 3, ?pt=1 / ?pt=on / ?pt=settle: Cycles-matched 1:1 refinement with
//     OIDN once the camera rests, yielding to the raster on the motion frame.
// The shared core (Wave 1's livePathTracer, hybridReflections, webgpuParity)
// lives outside Tatooine's import fence, so it is handed in (`core` or `gfx`);
// without it every tier degrades to the raster frame. Pure JS and TSL.
// gal_119, the Star Wars capture, reaches all three in five groups (GAL119_ASSET_GROUPS): Mos Eisley's street and
// its droids, the herds and their fur cards, the sandcrawler and its scrapyard, the cantina, the hero craft and
// walkers. prepareGal119Assets readies them (shadows, fur cutoffs, anisotropy); auditGal119RtPtCoverage says what
// each group reaches (reflections, ReSTIR DI, the static or dynamic BVH).

import { Box3, Color, DataUtils, FloatType, HalfFloatType, NoColorSpace, Quaternion, Vector3 } from 'three'
import { clamp, exp, exp2, float, log2, max, mix, texture3D, uniform, vec3, vec4 } from 'three/tsl'
import { ssgi } from 'three/addons/tsl/display/SSGINode.js'
import { lut3D } from 'three/addons/tsl/display/Lut3DNode.js'
import { SUNS, sunPositions } from '../sky/suns.js'
import { blackbodyColor } from '../sky/spectrum.js'

export const TATOOINE_RENDER_TIERS = Object.freeze({ TIER1: 'tier1_realtime', TIER2: 'tier2_live_pt', TIER3: 'tier3_cycles_refine' })
export const TATOOINE_PT_MODES = Object.freeze({ OFF: 'off', SETTLE: 'settle', LIVE: 'live', ON: 'on' })
/** Blender 5.2 OCIO AgX log2 allocation, [min EV, max EV] (webgpuParity's). */
export const AGX_LOG2 = Object.freeze([-12.47393, 12.5260688117])
export const DEFAULT_AGX_LUT_URL = '/luts/agx_punchy_33.cube'
export const DEFAULT_OIDN_WEIGHTS_URL = '/oidn/weights/rt_ldr_alb_nrm.tza'
export const PT_PACKAGES = Object.freeze({ pathtracer: '@pmndrs/pathtracer@0.3.0', upscaler: '@pmndrs/upscaler@0.6.2', reflections: '@pmndrs/reflections@0.1.0' })

const { TIER1, TIER2, TIER3 } = TATOOINE_RENDER_TIERS
const QUALITIES = ['ultra', 'high', 'mid', 'low']
const qualityOf = (q) => (QUALITIES.includes(q) ? q : 'ultra')
const clamp01 = (v) => Math.min(1, Math.max(0, v))
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
// an [a, b, c] from an array, a Vector3 ({x, y, z}) or a Color ({r, g, b})
const tripleOf = (v) => (Array.isArray(v) ? [v[0], v[1], v[2]] : !v || typeof v !== 'object' ? null : 'x' in v ? [v.x, v.y, v.z] : 'r' in v ? [v.r, v.g, v.b] : null)
const xyz = (v) => [v.x, v.y, v.z]
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
const safely = (fn) => {
  try { return fn() } catch { return undefined }
}
// the first kinds are always tallied; a gal_119 kind joins once the scene holds one, so the old tally keeps its shape
const tally = (byKey, always) => Object.fromEntries(Object.entries(byKey).filter(([k, v]) => always.includes(k) || v.length).map(([k, v]) => [k, v.length]))
const union = (...res) => new RegExp(res.map((r) => r.source).join('|'), 'i')

// ---------------------------------------------------------------- tier resolution
const PT_ALIASES = new Map([['live', 'live'], ['1', 'on'], ['on', 'on'], ['true', 'on'], ['settle', 'settle'], ['rest', 'settle'], ['0', 'off'], ['off', 'off'], ['false', 'off'], ['', 'off']])

/** A `?pt=` value (or Wave-1 mode object / mode name) as one of TATOOINE_PT_MODES; anything unknown is 'off'. */
export function normalizePtMode(value) {
  if (value == null) return 'off'
  const raw = typeof value === 'object' && 'mode' in value ? value.mode : value
  if (raw == null) return 'off'
  const norm = String(raw).trim().toLowerCase()
  const hit = PT_ALIASES.get(norm)
  if (hit) return hit
  const n = Number(norm)
  if (Number.isInteger(n) && n >= 2 && n <= 256) return 'on'
  return 'off'
}

/** The `pt` parameter of a query string (supports both `?pt=...` and `#/route?pt=...`). */
export function parsePtMode(search = '') {
  const s = String(search ?? '')
  const q = s.includes('?') ? s.slice(s.indexOf('?')) : s
  return normalizePtMode(safely(() => new URLSearchParams(q).get('pt')))
}

function parsePtSamples(search = '') {
  const s = String(search ?? '')
  const q = s.includes('?') ? s.slice(s.indexOf('?')) : s
  const n = Number(safely(() => new URLSearchParams(q).get('pt')))
  return Number.isInteger(n) && n >= 2 && n <= 256 ? n : null
}

function tierFor(mode, hasWebGPU) {
  const m = hasWebGPU ? mode : 'off'
  if (m === 'live') return { mode: m, tier: TIER2, requiresPathTracer: true, interactivePt: true, restRefine: false }
  if (m === 'on' || m === 'settle') return { mode: m, tier: TIER3, requiresPathTracer: true, interactivePt: false, restRefine: true }
  return { mode: 'off', tier: TIER1, requiresPathTracer: false, interactivePt: false, restRefine: false }
}

/** The mode asked for (Wave 1's reader when handed in, else `mode`, else `?pt=`) and the tier it runs. */
export function resolveTatooineRenderMode({ search = '', mode = null, hasWebGPU = true, core = null } = {}) {
  const reader = core?.livePathTracer?.readPathTracerMode
  const queryPart = String(search ?? '')
  const hashPart = queryPart.startsWith('#') ? queryPart : ''
  const readerArgs = hashPart ? { search: '', hash: hashPart, mode } : { search: queryPart, mode }
  const readResult = typeof reader === 'function' ? reader(readerArgs) : null
  const requestedMode = readResult != null ? normalizePtMode(readResult) : mode != null ? normalizePtMode(mode) : parsePtMode(queryPart)
  const targetSamples = (readResult && typeof readResult === 'object' && Number.isInteger(readResult.targetSamples) && readResult.targetSamples > 0)
    ? readResult.targetSamples
    : parsePtSamples(queryPart)
  const resolved = tierFor(requestedMode, hasWebGPU !== false)
  const fallbackReason = hasWebGPU === false && requestedMode !== 'off' ? 'no-webgpu' : null
  return { ...resolved, requestedMode, targetSamples, fallbackReason }
}

// ---------------------------------------------------------------- name classification
// A label chain from the object outward: itself (with its materials' names), then each
// parent but the scene. An owner word (the speeder, the cantina) anywhere up the chain
// beats a part word (chrome, lantern) on the object, so a speeder's chrome trim is the speeder's.
function chainOf(obj, mats = []) {
  const self = [obj.name, ...mats.map((m) => m?.name)].filter(Boolean).join(' ')
  const out = [{ node: obj, label: self }]
  for (let p = obj.parent; p && !p.isScene; p = p.parent) out.push({ node: p, label: p.name ?? '' })
  return out
}

// a kind's `except` turns its word away on that link (an IG-88 dispenser is a fitting, not a droid)
function classifyChain(chain, kinds) {
  for (const field of ['owner', 'part']) {
    for (const link of chain) for (const kind of kinds) if (link.label && kind[field]?.test(link.label) && !kind.except?.test(link.label)) return { key: kind.key, root: link.node }
  }
  return null
}

// What gal_119's things are called. `tie`, `n-1`, `at-st`, `stall` and `arch` are held to whole words, so untied
// rope, a flatstone, an install or a search light is none of them; `fur`, `hair` and `mane` skip furniture, a chair
// and anything permanent.
const TIE = /(?:^|[^a-z])tie(?:[/-]?ln)?(?![a-z])/i
const AT_ST = /(?:^|[^a-z])at[_ -]?st(?![a-z])/i
const SPEEDER_WORDS = /speeder|landspeeder|swoop|(?:^|[^a-z0-9])x-?34/i
const ENGINE_CRAFT_WORDS = union(/ship|starfighter|(?:^|[^a-z0-9])n-?1(?![0-9])|nubian|falcon|yt-?1300|freighter|x-?wing/, TIE, /destroyer|lambda|tydirium|shuttle/)
const SHIP_WORDS = union(ENGINE_CRAFT_WORDS, AT_ST, /walker/)
const DROID_WORDS = /c[_ -]?3po|r2[_ -]?d2|astromech|protocol[_ -]?droid|gonk|ig[_ -]?88|droid/i
const SANDCRAWLER_WORDS = /sandcrawler|crawler|scrapyard|scrap[_ -]?pile|jawa[_ -]?hulk/i
const STREET_WORDS = /mos[_ -]?eisley|(?:^|[^a-z])stalls?(?![a-z])|dome|tower|adobe|(?:^|[^a-z])arch(?:way|es)?(?![a-z])|market|street/i
const CREATURE_WORDS = /bantha|dewback|tusken|eopie|ronto/i
const VAPORATOR_WORDS = /vaporator|condenser|evaporator/i
const FUR_WORDS = /fur(?!n)|(?<!c)hair|mane(?!nt)|tassel|tuft/i
const ENGINE_PARTS = union(/engine[_ -]?bar|cyan.*engine|sublight|ion[_ -]?engine|lambda.*engine|falcon.*engine/, /(?:^|[^a-z])tie.*engine/)

const materialsOf = (obj) => (Array.isArray(obj.material) ? obj.material.filter(Boolean) : obj.material ? [obj.material] : [])
const visibleChain = (obj) => {
  for (let o = obj; o; o = o.parent) if (o.visible === false) return false
  return true
}

// ---------------------------------------------------------------- tier 1: reflections
/** The hero surfaces the hybrid reflections cover: the craft and walkers (the Lambda, the AT-ST, the TIE/ln, the Falcon), the
 * cantina's brushed metal (its bar top, its IG-88 dispenser), the droids' plating and the sandcrawler's rusted hull. */
export const TATOOINE_REFLECTION_CATEGORIES = Object.freeze({
  speeders: Object.freeze({ key: 'speeders', owner: SPEEDER_WORDS }),
  ships: Object.freeze({ key: 'ships', owner: SHIP_WORDS }),
  vaporators: Object.freeze({ key: 'vaporators', owner: VAPORATOR_WORDS }),
  cantina: Object.freeze({ key: 'cantina', owner: /cantina|bar[_ -]?top/i, part: /chrome|dispenser|brass|mirror|ig[_ -]?88|(?:^|[^a-z])taps?(?![a-z])/i }),
  droids: Object.freeze({ key: 'droids', owner: DROID_WORDS, except: /dispenser/i }),
  sandcrawler: Object.freeze({ key: 'sandcrawler', owner: SANDCRAWLER_WORDS }),
})
const RC = TATOOINE_REFLECTION_CATEGORIES
// a droid or a rusted hull names itself, so it is read first (a scrapyard speeder is scrap)
const REFLECTION_KINDS = [RC.droids, RC.sandcrawler, RC.speeders, RC.ships, RC.vaporators, RC.cantina]
const REFLECTION_ORDER = ['speeders', 'ships', 'droids', 'cantina', 'vaporators', 'sandcrawler', 'other']
const CORE_REFLECTION_KEYS = ['speeders', 'ships', 'cantina', 'vaporators', 'other']

/** Per level, the same reflections made cheaper: probe size, probe count, ray budgets. */
export const TATOOINE_REFLECTION_QUALITY = Object.freeze({
  ultra: Object.freeze({ probeResolution: 256, maxProbes: 32, ssrSteps: 64, ssrResolutionScale: 1, rtResolutionScale: 0.5 }),
  high: Object.freeze({ probeResolution: 256, maxProbes: 24, ssrSteps: 48, ssrResolutionScale: 0.75, rtResolutionScale: 0.5 }),
  mid: Object.freeze({ probeResolution: 128, maxProbes: 16, ssrSteps: 32, ssrResolutionScale: 0.5, rtResolutionScale: 0.35 }),
  low: Object.freeze({ probeResolution: 128, maxProbes: 12, ssrSteps: 24, ssrResolutionScale: 0.5, rtResolutionScale: 0.25 }),
})

const isGlossy = (m) => (Number(m.metalness) >= 0.65 && Number(m.roughness) <= 0.35) || Number(m.clearcoat) >= 0.5
const [BOX, CENTER, SIZE] = [new Box3(), new Vector3(), new Vector3()]
const TEMP_BOX = new Box3()
function fastBoxFromObject(root, target) {
  target.makeEmpty()
  if (typeof root?.traverse !== 'function') return target
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry) return
    if (o.isBatchedMesh || o.isInstancedMesh) {
      if (o.boundingBox) {
        TEMP_BOX.copy(o.boundingBox).applyMatrix4(o.matrixWorld)
        target.union(TEMP_BOX)
      }
      return
    }
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox?.()
    if (o.geometry.boundingBox) {
      TEMP_BOX.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)
      target.union(TEMP_BOX)
    }
  })
  return target
}

// a root's bounding sphere: its bounds' centre, or its position and half a metre when it has no extent
function sphereOf(root) {
  fastBoxFromObject(root, BOX)
  const empty = BOX.isEmpty()
  if (empty) root.getWorldPosition(CENTER)
  else BOX.getCenter(CENTER)
  return { name: root.name ?? '', center: xyz(CENTER), radius: empty ? 0.5 : Math.max(0.5, BOX.getSize(SIZE).length() / 2) }
}

/** Every reflective hero mesh under `scene`, by category, with one probe per hero (largest first). */
export function collectReflectiveTargets(scene, { maxProbes = Infinity } = {}) {
  const byCategory = Object.fromEntries(REFLECTION_ORDER.map((k) => [k, []]))
  const targets = []
  const entries = []
  const heroes = new Map()
  if (typeof scene?.traverse !== 'function') return { targets, byCategory, entries, probeCenters: [], totalCount: 0 }
  scene.updateMatrixWorld?.(true)
  scene.traverse((obj) => {
    if (!obj.isMesh) return
    const mats = materialsOf(obj)
    const hit = classifyChain(chainOf(obj, mats), REFLECTION_KINDS)
    const glossy = mats.some(isGlossy)
    if (!hit && !glossy) return
    const category = hit?.key ?? 'other'
    const root = hit?.root ?? obj
    targets.push(obj)
    byCategory[category].push(obj)
    entries.push({ object: obj, category, root, glossy })
    const hero = heroes.get(root) ?? heroes.set(root, { category, root, count: 0 }).get(root)
    hero.count += 1
  })
  const probeCenters = [...heroes.values()]
    .map(({ category, root, count }) => ({ category, ...sphereOf(root), targetCount: count }))
    .sort((a, b) => REFLECTION_ORDER.indexOf(a.category) - REFLECTION_ORDER.indexOf(b.category) || b.radius - a.radius)
    .slice(0, maxProbes)
  return { targets, byCategory, entries, probeCenters, totalCount: targets.length }
}

/** The options Wave 1's createHybridReflections / gfx.attachHybridReflections take for Tatooine. */
export function buildHybridReflectionConfig(scene, { quality = 'ultra', maxAnisotropy = 16, tiers = null, collected = null } = {}) {
  const q = qualityOf(quality)
  const preset = TATOOINE_REFLECTION_QUALITY[q]
  const found = collected ?? collectReflectiveTargets(scene, { maxProbes: preset.maxProbes })
  return {
    package: PT_PACKAGES.reflections, mode: 'hybrid', quality: q, tier: tiers?.[q] ?? tiers?.[q.toUpperCase()] ?? q,
    targets: found.targets, categories: tally(found.byCategory, CORE_REFLECTION_KEYS),
    probes: found.probeCenters.slice(0, preset.maxProbes).map((p) => ({ ...p, resolution: preset.probeResolution, boxProjection: true })),
    ssr: { enabled: true, maxSteps: preset.ssrSteps, resolutionScale: preset.ssrResolutionScale, thickness: 0.12, fadeEdges: true },
    rayTracing: { enabled: true, fallback: true, requireWebGPU: true, resolutionScale: preset.rtResolutionScale },
    temporal: true,
    maxAnisotropy: Math.min(16, Math.max(1, Math.round(Number(maxAnisotropy) || 1))),
  }
}

// alphaMap too: a fur card's cutout shimmers at grazing angles without it
const ANISO_SLOTS = Object.freeze(['map', 'alphaMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'bumpMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap', 'sheenColorMap', 'specularIntensityMap', 'specularColorMap'])

/** Anisotropic filtering on every mipmapped map under `root` (webgpuParity's when handed in). */
export function applyTatooineAnisotropy(root, maxAnisotropy = 16, { webgpuParity = null } = {}) {
  if (typeof webgpuParity?.applyAnisotropy === 'function') return webgpuParity.applyAnisotropy(root, maxAnisotropy)
  if (typeof root?.traverse !== 'function') return 0
  const target = Math.min(16, Math.max(1, Number(maxAnisotropy) || 1))
  const seen = new Set()
  let updated = 0
  root.traverse((obj) => {
    for (const mat of materialsOf(obj)) {
      for (const slot of ANISO_SLOTS) {
        const tex = mat[slot]
        if (!tex?.isTexture || seen.has(tex)) continue
        seen.add(tex)
        const mips = tex.generateMipmaps !== false || tex.mipmaps?.length > 0
        if (!mips || tex.anisotropy === target) continue
        Object.assign(tex, { anisotropy: target, needsUpdate: true })
        updated += 1
      }
    }
  })
  return updated
}

// ---------------------------------------------------------------- tier 1: SSGI
/** SSGINode per level (with TRAA): the same bounce, fewer slices and steps lower down. */
export const TATOOINE_SSGI_PRESETS = Object.freeze({
  ultra: Object.freeze({ sliceCount: 3, stepCount: 16, radius: 14, aoIntensity: 1.0, giIntensity: 0.92, useTemporalFiltering: true }),
  high: Object.freeze({ sliceCount: 2, stepCount: 12, radius: 13, aoIntensity: 1.0, giIntensity: 0.92, useTemporalFiltering: true }),
  mid: Object.freeze({ sliceCount: 2, stepCount: 8, radius: 12, aoIntensity: 1.0, giIntensity: 0.92, useTemporalFiltering: true }),
  low: Object.freeze({ sliceCount: 1, stepCount: 12, radius: 10, aoIntensity: 1.0, giIntensity: 0.92, useTemporalFiltering: true }),
})
/** How much a second bounce off sandstone adds where the walls close in (bounded, at most 1 + 0.5·tint). */
const MULTI_BOUNCE = 0.5

const setUniform = (u, v) => u && typeof u === 'object' && 'value' in u && (u.value = v)

// Three's SSGI with the canyon's warm bounce: light off ochre sandstone carries its colour into overhangs and arches
// (full tint where SSGI finds the walls close, a quarter on open sky-lit ground) plus a bounded second bounce, never oversaturating sunlit faces.
export function createTatooineSsgiNode({ beautyNode, depthNode, normalNode, camera, quality = 'ultra', bounceTint = [1.0, 0.84, 0.62], intensity = 0.85, ssgiFactory = null } = {}) {
  const preset = TATOOINE_SSGI_PRESETS[qualityOf(quality)]
  const node = (ssgiFactory ?? ssgi)(beautyNode, depthNode, normalNode, camera)
  for (const k of ['sliceCount', 'stepCount', 'radius', 'aoIntensity', 'giIntensity']) setUniform(node[k], preset[k])
  node.useTemporalFiltering = preset.useTemporalFiltering
  const tint = tripleOf(bounceTint) ?? [1.0, 0.84, 0.62]
  const tintUniform = uniform(new Color(tint[0], tint[1], tint[2]))
  const intensityUniform = uniform(Number(intensity) || 0)
  const aoNode = node.getAONode?.() ?? null
  const rawGi = node.getGINode?.() ?? node
  // SSGI's occlusion is a red-only target: 1 open, 0 enclosed
  const occlusion = aoNode ? float(1).sub(clamp(aoNode.r, 0, 1)) : float(0.5)
  const warm = mix(vec3(1), tintUniform, clamp(occlusion.mul(1.5).add(0.25), 0, 1))
  const secondBounce = vec3(1).add(tintUniform.mul(occlusion).mul(MULTI_BOUNCE))
  const giNode = vec3(rawGi.rgb).mul(warm).mul(secondBounce).mul(intensityUniform)
  return {
    node, aoNode, giNode, tintUniform, intensityUniform, preset,
    /** The colour darkened by SSGI's occlusion plus the diffuse (default: the colour) lit by the warm bounce. */
    apply(colorNode, { diffuseNode = null } = {}) {
      const base = vec4(colorNode)
      const albedo = diffuseNode ? vec4(diffuseNode).rgb : base.rgb
      const lit = aoNode ? base.rgb.mul(aoNode.r) : base.rgb
      return vec4(lit.add(albedo.mul(giNode)), base.a)
    },
    setTint(rgb) {
      const c = tripleOf(rgb)
      if (c) tintUniform.value.setRGB(c[0], c[1], c[2])
    },
    setIntensity: (v) => setUniform(intensityUniform, Number(v) || 0),
    dispose: () => node.dispose?.(),
  }
}

// ---------------------------------------------------------------- tier 1: AgX - Punchy
/** The CPU mirror of the AgX shaper: exposed linear value to its 0..1 place in the LUT. */
export function agxShape(linear, exposure = 0) {
  const [lo, hi] = AGX_LOG2
  const x = Math.max(linear * 2 ** exposure, 2 ** lo)
  return clamp01((Math.log2(x) - lo) / (hi - lo))
}

/** The `.cube` LUT as a real half-float 3D texture (webgpuParity's loader when handed in). */
export async function loadTatooineAgxLut(url = DEFAULT_AGX_LUT_URL, { webgpuParity = null, Loader = null } = {}) {
  if (typeof webgpuParity?.loadAgxLut === 'function') {
    const loaded = await webgpuParity.loadAgxLut(url, Loader ? { Loader } : {})
    return { ...loaded, url: loaded?.url ?? url, delegated: true }
  }
  const CubeLoader = Loader ?? (await import('three/addons/loaders/LUTCubeLoader.js')).LUTCubeLoader
  const lut = await new CubeLoader().setType(FloatType).loadAsync(url)
  const tex = lut?.texture3D
  const src = tex?.image?.data
  if (!src || typeof src.length !== 'number') throw new Error(`Invalid LUT data loaded from ${url}`)
  // LUTCubeLoader's HalfFloatType labels a Float32Array; pack true IEEE-754 halves instead
  const half = new Uint16Array(src.length)
  for (let i = 0; i < src.length; i++) half[i] = DataUtils.toHalfFloat(src[i])
  tex.image.data = half
  Object.assign(tex, { type: HalfFloatType, colorSpace: NoColorSpace, needsUpdate: true })
  return { texture: tex, size: lut.size ?? tex.image.width, url, delegated: false }
}

const AGX_TSL = Object.freeze({ clamp, exp, float, log2, max, texture3D, vec3, vec4 })
const lutSizeOf = (look) => look?.size ?? look?.texture?.image?.width ?? look?.image?.width ?? 33

// Scene-linear HDR to display sRGB in one pass: exposure (EV), the AgX log2 shaper, the Punchy 33³ LUT. The caller
// sets `pipeline.outputColorTransform = false` (returned as such) so nothing tone-maps twice.
export function createTatooineAgxNode(hdrNode, look, { exposure = 0, webgpuParity = null } = {}) {
  const lutTexture = look?.texture ?? look
  if (!lutTexture) throw new TypeError('createTatooineAgxNode needs the loaded AgX LUT (loadTatooineAgxLut)')
  const exposureNode = exposure?.isNode ? exposure : uniform(Number(exposure) || 0)
  const lutSize = lutSizeOf(look)
  let node
  const delegated = typeof webgpuParity?.agxLutNode === 'function'
  if (delegated) node = webgpuParity.agxLutNode(AGX_TSL, lut3D, hdrNode, look, exposureNode)
  else {
    const [lo, hi] = AGX_LOG2
    const exposed = vec4(hdrNode).rgb.mul(exp2(exposureNode))
    const shaped = clamp(log2(max(exposed, vec3(2 ** lo))).sub(lo).div(hi - lo), 0, 1)
    node = vec4(lut3D(vec4(shaped, 1), texture3D(lutTexture), lutSize, float(1)).rgb, 1)
  }
  return { node, exposureNode, outputColorTransform: false, lutSize, delegated, setExposure: (ev) => setUniform(exposureNode, Number(ev) || 0) }
}

// ---------------------------------------------------------------- tier 2: ReSTIR DI emitters
/** The emitters ReSTIR DI samples, in priority order (`pattern` the spec's; `owner` beats `part`). */
export const TATOOINE_EMITTER_PRESETS = Object.freeze({
  twin_sun: Object.freeze({ key: 'twin_sun', priority: 1, type: 'directional', importance: 1, minElevationRad: -0.05 }),
  cantina_lantern: Object.freeze({ key: 'cantina_lantern', priority: 2, temperatureK: 2600, importance: 0.6, radius: 0.08, pattern: /cantina|doorway.*lantern|lantern|sconce|bar.*glow|bar.*lamp|backlight|alcove.*light|table.*lamp/i, owner: /cantina/i, part: /lantern|sconce|bar.*glow|bar.*lamp|backlight|alcove.*light|table.*lamp/i }),
  speeder_turbine: Object.freeze({ key: 'speeder_turbine', priority: 3, temperatureK: 9500, importance: 0.45, radius: 0.12, pattern: /speeder|turbine|thruster|repulsor|plasma|engine.*glow/i, owner: SPEEDER_WORDS, part: /turbine|thruster|repulsor|plasma|engine.*glow/i }),
  vaporator_beacon: Object.freeze({ key: 'vaporator_beacon', priority: 4, temperatureK: null, color: Object.freeze([1, 0.08, 0.03]), importance: 0.3, radius: 0.04, pattern: /vaporator|beacon|nav.*light|marker.*light/i, owner: /vaporator/i, part: /beacon|nav.*light|marker.*light/i }),
  local_light: Object.freeze({ key: 'local_light', priority: 5, temperatureK: null, importance: 0.2, radius: 0.05 }),
  // the Lambda's engine bar, the Falcon's sublight bar, the TIE/ln's twin ion engines: cyan by default, ranked with the turbines
  engine_glow: Object.freeze({ key: 'engine_glow', priority: 3, temperatureK: null, color: Object.freeze([0.35, 0.85, 1.0]), importance: 0.5, radius: 0.15, pattern: ENGINE_PARTS, owner: ENGINE_CRAFT_WORDS, part: ENGINE_PARTS }),
})
const EP = TATOOINE_EMITTER_PRESETS
// an engine bar is read before the cantina's `bar.*glow`, so a lone engine_bar_glow is the craft's
const EMITTER_KINDS = [EP.engine_glow, EP.cantina_lantern, EP.speeder_turbine, EP.vaporator_beacon]
const EMITTER_KEYS = Object.keys(TATOOINE_EMITTER_PRESETS)
const CORE_EMITTER_KEYS = ['twin_sun', 'cantina_lantern', 'speeder_turbine', 'vaporator_beacon', 'local_light']
const NOON = Object.freeze({ dayFraction: 0.5, day: 0, yearFraction: 0 })

const BLACKBODY = new Map()
const kelvinRgb = (k) => (BLACKBODY.get(k) ?? BLACKBODY.set(k, blackbodyColor(k)).get(k)).slice()
const presetColor = (p) => (p.color ? [...p.color] : p.temperatureK ? kelvinRgb(p.temperatureK) : [1, 1, 1])

function sunEmitter(sun, i) {
  const base = SUNS.find((s) => s.name === sun.name) ?? SUNS[i] ?? SUNS[0]
  const d = tripleOf(sun.direction) ?? [0, 1, 0]
  const len = Math.hypot(d[0], d[1], d[2]) || 1
  const direction = [d[0] / len, d[1] / len, d[2] / len]
  const elevationRad = Math.asin(Math.max(-1, Math.min(1, direction[1])))
  if (elevationRad <= TATOOINE_EMITTER_PRESETS.twin_sun.minElevationRad) return null
  const name = sun.name ?? base.name
  const temperatureK = sun.temperatureK ?? base.temperatureK
  const illuminance = Number.isFinite(sun.illuminance) ? sun.illuminance : sun.illuminanceLux ?? base.illuminanceLux
  const angularRadiusDeg = sun.angularRadiusDeg ?? base.angularRadiusDeg
  const angularRadius = (angularRadiusDeg * Math.PI) / 180
  return {
    id: `twin_sun:${slug(name)}`, kind: 'twin_sun', type: 'directional', shape: 'disk', name, priority: TATOOINE_EMITTER_PRESETS.twin_sun.priority,
    direction, elevationRad, angularRadiusDeg, angularRadius, solidAngle: 2 * Math.PI * (1 - Math.cos(angularRadius)),
    temperatureK, color: tripleOf(sun.color) ?? kelvinRgb(temperatureK), illuminance, power: illuminance,
    importance: Math.min(1, Math.max(0.05, illuminance / SUNS[0].illuminanceLux)),
  }
}

function emissiveOf(mats, preset) {
  for (const m of mats) {
    const k = m.emissiveIntensity ?? 1
    const c = tripleOf(m.emissive)
    if (c && k > 0 && lum(c) * k > 1e-4) return { color: c, intensity: k }
    if (m.emissiveNode) return { color: presetColor(preset), intensity: k }
  }
  return null
}

const LIGHT_TYPE = (l) => (l.isSpotLight ? 'spot' : l.isRectAreaLight ? 'rect' : 'point')

function localEmitter(obj, kind, glow) {
  const preset = TATOOINE_EMITTER_PRESETS[kind]
  const p = new Vector3()
  const base = { id: `${kind}:${obj.uuid}`, kind, name: obj.name ?? '', object: obj, priority: preset.priority, importance: preset.importance, temperatureK: preset.temperatureK }
  if (obj.isLight) {
    obj.getWorldPosition(p)
    const color = tripleOf(obj.color) ?? presetColor(preset)
    const out = { ...base, type: LIGHT_TYPE(obj), position: xyz(p), color, intensity: obj.intensity, power: lum(color) * obj.intensity, radius: obj.userData?.radius ?? preset.radius, distance: obj.distance ?? 0, decay: obj.decay ?? 2 }
    const aim = obj.isSpotLight && (obj.target?.getWorldPosition?.(new Vector3()) ?? p.clone().setY(p.y - 1))
    if (aim) Object.assign(out, { direction: xyz(aim.sub(p).normalize()), angle: obj.angle, penumbra: obj.penumbra })
    if (obj.isRectAreaLight) Object.assign(out, { width: obj.width, height: obj.height })
    return out
  }
  const box = fastBoxFromObject(obj, new Box3())
  if (box.isEmpty()) obj.getWorldPosition(p)
  else box.getCenter(p)
  const radius = box.isEmpty() ? preset.radius : Math.max(0.01, box.getSize(new Vector3()).length() / 2)
  return { ...base, type: 'emissive_mesh', position: xyz(p), color: glow.color, intensity: glow.intensity, power: lum(glow.color) * glow.intensity * 4 * Math.PI * radius * radius, radius }
}

/** Twin suns plus the town's lanterns, turbines, engine bars and beacons, for ReSTIR DI, in priority order. */
export function collectTatooineRestirEmitters(scene, { skyState = null, time = null, latitudeDeg } = {}) {
  const suns = Array.isArray(skyState?.suns) && skyState.suns.length ? skyState.suns : sunPositions(time ?? skyState?.time ?? NOON, { latitudeDeg })
  const emitters = suns.map(sunEmitter).filter(Boolean)
  if (typeof scene?.traverse === 'function') {
    scene.updateMatrixWorld?.(true)
    scene.traverse((obj) => {
      if (obj.isScene || !visibleChain(obj)) return
      if (obj.isLight) {
        if (obj.isDirectionalLight || obj.isHemisphereLight || obj.isAmbientLight || obj.isLightProbe || !(obj.intensity > 0)) return
        const hit = classifyChain(chainOf(obj), EMITTER_KINDS)
        emitters.push(localEmitter(obj, hit?.key ?? 'local_light'))
      } else if (obj.isMesh) {
        const mats = materialsOf(obj)
        const hit = classifyChain(chainOf(obj, mats), EMITTER_KINDS)
        const glow = hit && emissiveOf(mats, TATOOINE_EMITTER_PRESETS[hit.key])
        if (glow) emitters.push(localEmitter(obj, hit.key, glow))
      }
    })
  }
  emitters.sort((a, b) => a.priority - b.priority || b.power - a.power)
  const byKind = Object.fromEntries(EMITTER_KEYS.map((k) => [k, []]))
  for (const e of emitters) byKind[e.kind].push(e)
  const countsByKind = tally(byKind, CORE_EMITTER_KEYS)
  // what makes the path tracer's lights stale: the suns to ~0.06° and 1% of their light, a lamp coming or going
  const signature = emitters
    .map((e) => (e.kind === 'twin_sun' ? `${e.id}@${e.direction.map((v) => v.toFixed(3)).join(',')}:${Math.round(Math.log(Math.max(e.illuminance, 1)) * 100)}` : `${e.id}:${e.power.toPrecision(3)}`))
    .join('|')
  return { emitters, byKind, countsByKind, total: emitters.length, signature }
}

// ---------------------------------------------------------------- tier 2: two-level BVH
/** What moves (refit per frame on the GPU): vehicles, ships and walkers, people and droids, creatures, cloth, loose rock. */
export const DYNAMIC_BVH_PATTERN = union(
  /speeder|swoop|(?:^|[^a-z0-9])x-?34|ship|starfighter|freighter|shuttle|npc|character|player|creature|bantha|dewback|eopie|ronto|rancor|krayt|womp|jawa|tusken|droid|trooper|cloth|cape|robe|cloak|banner|flag|awning|tarp|loose|debris|rubble|tumble/,
  /falcon|lambda|walker|c[_ -]?3po|r2[_ -]?d2/, AT_ST, TIE,
)
// a rusted hull holds still whatever else its name says (Jawa_Sandcrawler, jawa_hulk, speeder_wreck): its 80k triangles are built once
const STATIC_HULL_PATTERN = union(SANDCRAWLER_WORDS, /wreck|derelict/)

function bvhVerdict(obj) {
  const forced = obj.userData?.bvh
  if (forced === 'dynamic' || forced === 'static') return forced
  if (obj.userData?.dynamic === true || obj.userData?.treadAnimated === true || obj.isSkinnedMesh) return 'dynamic'
  if (STATIC_HULL_PATTERN.test(obj.name ?? '')) return null
  return DYNAMIC_BVH_PATTERN.test(obj.name ?? '') ? 'dynamic' : null
}

/** The scene's top-level BVH roots: dynamic subtrees refit each frame, the rest built once. */
export function classifyBvhRoots(scene) {
  const staticRoots = []
  const dynamicRoots = []
  const meshMemo = new Map()
  const dynMemo = new Map()
  const hasMesh = (o) => meshMemo.get(o) ?? meshMemo.set(o, Boolean(o.isMesh) || o.children.some(hasMesh)).get(o)
  const dynamicNow = (o, v = bvhVerdict(o)) => v === 'dynamic' || (v !== 'static' && o.children.some(hasDynamic))
  const hasDynamic = (o) => dynMemo.get(o) ?? dynMemo.set(o, dynamicNow(o)).get(o)
  const split = (o) => {
    if (!hasMesh(o)) return
    const v = bvhVerdict(o)
    if (v === 'dynamic') dynamicRoots.push(o)
    else if (v === 'static' || !o.children.some(hasDynamic)) staticRoots.push(o)
    else {
      // a mixed group opens up; a mesh's own triangles stay static beside its moving children
      if (o.isMesh) staticRoots.push(o)
      for (const c of o.children) split(c)
    }
  }
  for (const c of scene?.children ?? []) split(c)
  return { staticRoots, dynamicRoots, staticCount: staticRoots.length, dynamicCount: dynamicRoots.length }
}

/** Path-tracing budgets per level: the same light, fewer bounces and candidates lower down (indoors, two more bounces). */
export const TATOOINE_PT_QUALITY = Object.freeze({
  ultra: Object.freeze({ maxBounces: 8, interiorBounces: 10, initialCandidates: 32, spatialNeighbors: 5, upscaleScale: 0.67, refineSamples: 1024 }),
  high: Object.freeze({ maxBounces: 6, interiorBounces: 8, initialCandidates: 24, spatialNeighbors: 4, upscaleScale: 0.58, refineSamples: 512 }),
  mid: Object.freeze({ maxBounces: 5, interiorBounces: 7, initialCandidates: 16, spatialNeighbors: 3, upscaleScale: 0.5, refineSamples: 256 }),
  low: Object.freeze({ maxBounces: 4, interiorBounces: 6, initialCandidates: 8, spatialNeighbors: 2, upscaleScale: 0.5, refineSamples: 128 }),
})
/** A fur card's alpha cutoff when it has an alpha map and no alphaTest of its own. */
const FUR_CUTOFF = 0.35
const cutoffOf = (v) => (Number(v) > 0 && Number(v) < 1 ? Number(v) : FUR_CUTOFF)
/** Indoors the lamps are small and the walls close: more of their light survives, so it is clamped later. */
const INTERIOR_CLAMP_INDIRECT = 16

/** Options for Wave 1's live path tracer (`@pmndrs/pathtracer` + `@pmndrs/upscaler`): `live` upscales; `on`/`settle` refine at 1:1.
 * `haircards` (collectAlphaTestedHaircards, or a count) and `interior` ({ volumes }) carry gal_119's fur cutouts and the cantina. */
export function buildLivePtConfig({ emitters = [], bvh = null, quality = 'ultra', upscaler = true, exposure = 0, oidnWeightsUrl = DEFAULT_OIDN_WEIGHTS_URL, mode = 'live', haircards = null, interior = null, furAlphaTestCutoff = FUR_CUTOFF } = {}) {
  const q = qualityOf(quality)
  const preset = TATOOINE_PT_QUALITY[q]
  const list = Array.isArray(emitters) ? emitters : emitters?.emitters ?? []
  const refine = mode === 'on' || mode === 'settle'
  const upscale = !refine && upscaler !== false
  const hair = typeof haircards === 'number' ? { haircardCount: haircards } : haircards ?? {}
  return {
    packages: { pathtracer: PT_PACKAGES.pathtracer, upscaler: PT_PACKAGES.upscaler },
    mode, quality: q, interactive: !refine, restRefine: refine,
    restirDI: true,
    restir: { initialCandidates: preset.initialCandidates, temporalReuse: true, spatialReuse: true, spatialNeighbors: preset.spatialNeighbors },
    emitters: list,
    twoLevelBvh: true,
    gpuRefit: true,
    bvh: { staticRoots: bvh?.staticRoots ?? [], dynamicRoots: bvh?.dynamicRoots ?? [], refit: 'dynamic' },
    // webgpuParity.createOptionalPathTracer reads these flat
    maxBounces: preset.maxBounces, minSamples: 1, maxSamples: preset.refineSamples, clampIndirect: 12, renderDelay: 0, fadeDuration: 0,
    upscaler: { enabled: upscale, mode: 'fsr', scale: upscale ? preset.upscaleScale : 1, temporal: true, ...(upscaler && typeof upscaler === 'object' ? upscaler : {}), ...(refine ? { enabled: false, scale: 1 } : {}) },
    denoise: Boolean(oidnWeightsUrl), oidnWeightsUrl,
    denoiser: { kind: 'oidn', enabled: Boolean(oidnWeightsUrl), weightsUrl: oidnWeightsUrl },
    exposure: Number(exposure) || 0,
    agxLut: { url: DEFAULT_AGX_LUT_URL, log2: AGX_LOG2, outputColorTransform: false },
    // gal_119: fur cards cut out for camera and shadow rays alike, skinned rigs refit with the dynamic BVH,
    // and the cantina's chiaroscuro given its extra bounces inside its volumes
    alphaTest: { enabled: true, haircardCount: hair.haircardCount ?? 0, cutoutCount: hair.cutoutCount ?? hair.haircardCount ?? 0, cutoffDefault: cutoffOf(furAlphaTestCutoff), shadowRays: true },
    skinnedMeshRefit: true, skinnedRigCount: hair.skinnedRigCount ?? 0,
    interiorChiaroscuro: {
      enabled: true, maxBounces: preset.maxBounces, interiorBounces: preset.interiorBounces, interiorClampIndirect: INTERIOR_CLAMP_INDIRECT,
      lanternCount: list.filter((e) => e?.kind === 'cantina_lantern').length, volumes: [...(interior?.volumes ?? [])],
    },
  }
}

// ---------------------------------------------------------------- tier 3: camera rest
const STILL = Object.freeze({ moved: false, resting: false, restDurationMs: 0, yielded: false, rebased: false })

/** Watches the camera: motion or input yields on that very frame; rest comes after `settleDelayMs` still. */
export function createCameraRestDetector({ posEps = 1e-4, rotEps = 1e-4, fovEps = 1e-4, settleDelayMs = 180 } = {}) {
  const [pos, nextPos, quat, nextQuat] = [new Vector3(), new Vector3(), new Quaternion(), new Quaternion()]
  let fov = NaN, zoom = NaN, primed = false, stillSince = 0, input = false, rebased = false, signalAt = -Infinity, last = STILL
  const read = (camera) => {
    if (camera?.isObject3D) {
      camera.getWorldPosition(nextPos)
      camera.getWorldQuaternion(nextQuat)
    } else {
      if (camera?.position) nextPos.copy(camera.position)
      if (camera?.quaternion) nextQuat.copy(camera.quaternion)
    }
  }
  return {
    sample(camera, nowMs = performance.now()) {
      const now = Number.isFinite(nowMs) ? nowMs : performance.now()
      read(camera)
      const f = Number(camera?.fov ?? 0)
      const z = Number(camera?.zoom ?? 1)
      // the baseline is the pose at rest, so a creep under eps a frame still counts once it adds up
      const moved = !primed || input || rebased || nextPos.distanceTo(pos) > posEps || quat.angleTo(nextQuat) > rotEps || Math.abs(f - fov) > fovEps || Math.abs(z - zoom) > fovEps
      if (moved) {
        pos.copy(nextPos)
        quat.copy(nextQuat)
        fov = f
        zoom = z
        primed = true
        stillSince = Math.max(now, signalAt)
      }
      const restDurationMs = moved ? 0 : Math.max(0, now - stillSince)
      last = { moved, resting: !moved && restDurationMs >= settleDelayMs, restDurationMs, yielded: moved, rebased }
      input = rebased = false
      return { ...last }
    },
    notifyInput(nowMs = performance.now()) {
      input = true
      signalAt = nowMs
    },
    /** A floating-origin shift: the pose is re-read as the new baseline and refinement starts over. */
    notifyRebase(nowMs = performance.now()) {
      rebased = true
      signalAt = nowMs
    },
    reset() {
      primed = input = rebased = false
      signalAt = -Infinity
      last = STILL
    },
    getState: () => ({ ...last, primed, settleDelayMs }),
  }
}

// ---------------------------------------------------------------- gal_119: fur cards and rigs
// who wears cards: the herds, the dewbacks, the Tuskens' wraps, and anything named fur, hair, mane, tassel or tuft
const FUR_HAIRCARD_PATTERN = union(CREATURE_WORDS, FUR_WORDS)

/** The alpha-tested cutouts the path tracer honours (`cutoutCount`), the fur cards among them (`haircards`, and the
 * materials still at alphaTest 0 under an alpha map, `needsCutoff`), and the skinned rigs the dynamic BVH refits. */
export function collectAlphaTestedHaircards(scene) {
  const out = { haircards: [], haircardCount: 0, cutoutCount: 0, needsCutoff: [], rigs: [], skinnedRigCount: 0, cutoffDefault: FUR_CUTOFF }
  if (typeof scene?.traverse !== 'function') return out
  const skeletons = new Set()
  const uncut = new Set()
  scene.traverse((obj) => {
    if (!obj.isMesh) return
    const mats = materialsOf(obj)
    if (obj.isSkinnedMesh) {
      out.rigs.push(obj)
      skeletons.add(obj.skeleton ?? obj)
    }
    const tested = mats.some((m) => m.alphaTest > 0)
    const mapped = mats.filter((m) => m.alphaMap?.isTexture && !(m.alphaTest > 0))
    const fur = (tested || mapped.length > 0) && chainOf(obj, mats).some((l) => FUR_HAIRCARD_PATTERN.test(l.label))
    if (tested || fur) out.cutoutCount += 1
    if (!fur) return
    out.haircards.push(obj)
    for (const m of mapped) uncut.add(m)
  })
  return Object.assign(out, { haircardCount: out.haircards.length, needsCutoff: [...uncut], skinnedRigCount: skeletons.size })
}

// ---------------------------------------------------------------- gal_119: the five groups
const frozenList = (a) => Object.freeze([...a])
/** gal_119, the Star Wars capture, in five groups: who belongs (owner beats part, as above) and which reflection
 * categories and ReSTIR DI emitters reach them. */
export const GAL119_ASSET_GROUPS = Object.freeze({
  mosEisleyDroids: Object.freeze({ key: 'mosEisleyDroids', label: 'Mos Eisley street & droids', owner: union(DROID_WORDS, STREET_WORDS), except: RC.droids.except, reflections: frozenList(['droids']), emitters: frozenList([]) }),
  creaturesAndFur: Object.freeze({ key: 'creaturesAndFur', label: 'Bantha herds, dewbacks, Tuskens & vaporators', owner: union(CREATURE_WORDS, VAPORATOR_WORDS), part: FUR_WORDS, reflections: frozenList(['vaporators']), emitters: frozenList(['vaporator_beacon']) }),
  sandcrawlerScrapyard: Object.freeze({ key: 'sandcrawlerScrapyard', label: 'Jawa sandcrawler & scrapyard', owner: SANDCRAWLER_WORDS, part: /wreck|derelict/i, reflections: frozenList(['sandcrawler']), emitters: frozenList([]) }),
  cantinaInterior: Object.freeze({ key: 'cantinaInterior', label: 'Mos Eisley cantina interior', owner: RC.cantina.owner, part: union(RC.cantina.part, EP.cantina_lantern.part), reflections: frozenList(['cantina']), emitters: frozenList(['cantina_lantern']) }),
  heroCraftAndWalkers: Object.freeze({ key: 'heroCraftAndWalkers', label: 'Lambda shuttle, AT-ST, TIE/ln, Falcon & X-34', owner: union(SPEEDER_WORDS, SHIP_WORDS), part: union(ENGINE_PARTS, EP.speeder_turbine.part), reflections: frozenList(['ships', 'speeders']), emitters: frozenList(['engine_glow', 'speeder_turbine']) }),
})
const GAL119_KEYS = Object.keys(GAL119_ASSET_GROUPS)
// scrap before the craft (a scrapyard speeder is scrap), the craft before the cantina (an engine bar's glow is the
// craft's), the cantina before the street (it is Mos Eisley's too)
const GAL119_KINDS = ['sandcrawlerScrapyard', 'heroCraftAndWalkers', 'cantinaInterior', 'creaturesAndFur', 'mosEisleyDroids'].map((k) => GAL119_ASSET_GROUPS[k])

// what a tagged mesh is to the path tracer: a fur card, a droid, a street surface the sand bounce lands on, a rig, a surface
function roleOf(obj, chain, group, cards) {
  if (cards.has(obj)) return 'haircard'
  if (group === 'mosEisleyDroids') return chain.some((l) => DROID_WORDS.test(l.label)) ? 'droid' : 'giReceiver'
  return obj.isSkinnedMesh ? 'rig' : 'surface'
}
const trisOf = (g) => Math.floor((g?.index?.count ?? g?.attributes?.position?.count ?? 0) / 3)
// a mesh with any solid or cut-out material casts; glass and glows that only blend do not
const castsShadow = (mats) => mats.some((m) => m.transparent !== true || m.alphaTest > 0)
function meshesUnder(roots) {
  const set = new Set()
  for (const r of roots) r.traverse?.((o) => o.isMesh && set.add(o))
  return set
}
const blankGroup = (key) => ({
  key, label: GAL119_ASSET_GROUPS[key].label, present: false, covered: false, meshCount: 0, triangleCount: 0, reflectiveCount: 0, emitterCount: 0, emitterCountsByKind: {},
  dynamicMeshCount: 0, staticMeshCount: 0, bvh: 'none', shadowReadyCount: 0, furHaircardCount: 0, skinnedRigCount: 0, droidCount: 0, giReceiverCount: 0, volumes: [], issues: [],
})

function sealAudit(groups, hair, twinSunCount) {
  const list = GAL119_KEYS.map((k) => groups[k])
  for (const g of list) {
    g.present = g.meshCount > 0
    g.bvh = !g.present ? 'none' : !g.dynamicMeshCount ? 'static' : !g.staticMeshCount ? 'dynamic' : 'mixed'
    g.covered = g.present && g.issues.length === 0
    for (const k of ['emitterCountsByKind', 'issues', 'volumes']) Object.freeze(g[k])
    Object.freeze(g)
  }
  const present = list.filter((g) => g.present)
  return Object.freeze({
    ...groups, furHaircardCount: hair.haircardCount, skinnedRigCount: hair.skinnedRigCount, totalTaggedMeshes: list.reduce((n, g) => n + g.meshCount, 0),
    twinSunCount, groupsPresent: present.length, covered: present.length > 0 && present.every((g) => g.covered),
  })
}

/** What each gal_119 group reaches: hybrid reflections, ReSTIR DI emitters, the static or dynamic BVH, shadows, fur cutoffs
 * and rig refits, with what is missing as `issues`. Pass the controller's own scans (`collected`, `emitterSet`, `bvh`,
 * `haircards`) to skip scanning again. Frozen, and plain data only. */
export function auditGal119RtPtCoverage(scene, { skyState = null, time = null, collected = null, emitterSet = null, bvh = null, haircards = null } = {}) {
  const groups = Object.fromEntries(GAL119_KEYS.map((k) => [k, blankGroup(k)]))
  const hair = haircards ?? collectAlphaTestedHaircards(scene)
  if (typeof scene?.traverse !== 'function') return sealAudit(groups, hair, 0)
  scene.updateMatrixWorld?.(true)
  const reflective = new Set((collected ?? collectReflectiveTargets(scene)).targets)
  const lights = emitterSet ?? collectTatooineRestirEmitters(scene, { skyState, time })
  const moving = meshesUnder((bvh ?? classifyBvhRoots(scene)).dynamicRoots)
  const cards = new Set(hair.haircards)
  const uncut = new Set(hair.needsCutoff)
  const rigs = new Map(GAL119_KEYS.map((k) => [k, new Set()]))
  const gaps = new Map(GAL119_KEYS.map((k) => [k, { shadow: 0, cut: 0 }]))
  const rooms = new Set()
  scene.traverse((obj) => {
    if (!obj.isMesh) return
    const mats = materialsOf(obj)
    const chain = chainOf(obj, mats)
    const hit = classifyChain(chain, GAL119_KINDS)
    if (!hit) return
    const [g, gap, role] = [groups[hit.key], gaps.get(hit.key), roleOf(obj, chain, hit.key, cards)]
    g.meshCount += 1
    g.triangleCount += trisOf(obj.geometry)
    if (reflective.has(obj)) g.reflectiveCount += 1
    if (moving.has(obj)) g.dynamicMeshCount += 1
    else g.staticMeshCount += 1
    if (obj.castShadow && obj.receiveShadow) g.shadowReadyCount += 1
    else if (castsShadow(mats)) gap.shadow += 1
    if (role === 'haircard') g.furHaircardCount += 1
    if (role === 'haircard' && mats.some((m) => uncut.has(m))) gap.cut += 1
    if (role === 'droid') g.droidCount += 1
    if (role === 'giReceiver') g.giReceiverCount += 1
    if (obj.isSkinnedMesh) rigs.get(hit.key).add(obj.skeleton ?? obj)
    // the interior's volume is the outermost node called a cantina
    const room = hit.key === 'cantinaInterior' && [...chain].reverse().find((l) => /cantina/i.test(l.label))
    if (room) rooms.add(room.node)
  })
  for (const e of lights.emitters ?? []) {
    const hit = e.object && classifyChain(chainOf(e.object, materialsOf(e.object)), GAL119_KINDS)
    if (!hit) continue
    const g = groups[hit.key]
    g.emitterCount += 1
    g.emitterCountsByKind[e.kind] = (g.emitterCountsByKind[e.kind] ?? 0) + 1
  }
  for (const key of GAL119_KEYS) {
    const [g, { shadow, cut }] = [groups[key], gaps.get(key)]
    g.skinnedRigCount = rigs.get(key).size
    if (shadow) g.issues.push(`${shadow} solid mesh(es) without castShadow and receiveShadow`)
    if (cut) g.issues.push(`${cut} fur haircard(s) with an alpha map at alphaTest 0 (solid cards)`)
    if (key === 'cantinaInterior' && g.meshCount && !g.emitterCountsByKind.cantina_lantern) g.issues.push('no lantern for ReSTIR DI: only daylight through the doorway reaches the interior')
  }
  groups.cantinaInterior.volumes = [...rooms].map(sphereOf)
  return sealAudit(groups, hair, lights.countsByKind?.twin_sun ?? 0)
}

/** Readies gal_119 for the path tracer, non-destructively: fur cards under an alpha map get an alphaTest (`furAlphaTestCutoff`)
 * so they cut out instead of drawing solid; every solid or cut-out mesh in a group casts and receives shadows; maps get
 * `maxAnisotropy` (webgpuParity's when handed in); each tagged mesh gets `userData.rtPtGroup` and `userData.rtPtRole`. */
export function prepareGal119Assets(scene, { webgpuParity = null, maxAnisotropy = 16, furAlphaTestCutoff = FUR_CUTOFF } = {}) {
  const byGroup = Object.fromEntries(GAL119_KEYS.map((k) => [k, 0]))
  const report = { tagged: 0, byGroup, shadowsEnabled: 0, alphaTestNormalized: 0, anisotropyUpdated: 0, furHaircardCount: 0, skinnedRigCount: 0 }
  if (typeof scene?.traverse !== 'function') return report
  const hair = collectAlphaTestedHaircards(scene)
  const cutoff = cutoffOf(furAlphaTestCutoff)
  for (const m of hair.needsCutoff) Object.assign(m, { alphaTest: cutoff, needsUpdate: true })
  const cards = new Set(hair.haircards)
  scene.traverse((obj) => {
    if (!obj.isMesh) return
    const mats = materialsOf(obj)
    const chain = chainOf(obj, mats)
    const hit = classifyChain(chain, GAL119_KINDS)
    if (!hit) return
    Object.assign((obj.userData ??= {}), { rtPtGroup: hit.key, rtPtRole: roleOf(obj, chain, hit.key, cards) })
    report.tagged += 1
    byGroup[hit.key] += 1
    if (!castsShadow(mats) || (obj.castShadow && obj.receiveShadow)) return
    obj.castShadow = obj.receiveShadow = true
    report.shadowsEnabled += 1
  })
  return Object.assign(report, {
    alphaTestNormalized: hair.needsCutoff.length, furHaircardCount: hair.haircardCount, skinnedRigCount: hair.skinnedRigCount,
    anisotropyUpdated: applyTatooineAnisotropy(scene, maxAnisotropy, { webgpuParity }),
  })
}

// ---------------------------------------------------------------- the controller
// webgpuParity's createOptionalPathTracer handle, wearing Wave 1's live instance API
async function adaptOptionalPathTracer(handle, modeName) {
  if (!handle || handle.available === false) return handle ?? null
  const pt = handle.pathTracer
  const s = { ready: false, failed: false, mode: modeName }
  const load = async () => {
    s.ready = false
    try {
      await handle.setScene?.()
      s.ready = true
    } catch {
      s.failed = true
    }
  }
  await load()
  return {
    available: true, enabled: true, adapted: 'webgpuParity.createOptionalPathTracer',
    updateCamera: () => pt?.updateCamera?.(),
    notifyInput: () => pt?.reset?.(),
    refreshScene: load,
    setMode: (m) => { s.mode = m },
    setExposure: () => {},
    renderFrame() {
      if (!s.ready || s.failed || typeof pt?.renderSample !== 'function') return false
      pt.renderSample()
      return true
    },
    getState: () => ({ ...s, samples: pt?.samples ?? 0 }),
    dispose: () => handle.dispose?.(),
  }
}

const EMPTY_TARGETS = Object.freeze({ targets: [], byCategory: Object.fromEntries(REFLECTION_ORDER.map((k) => [k, []])), probeCenters: [], totalCount: 0 })
const EMPTY_EMITTERS = Object.freeze({ emitters: [], countsByKind: Object.fromEntries(CORE_EMITTER_KEYS.map((k) => [k, 0])), total: 0, signature: '' })
const EMPTY_HAIR = Object.freeze(collectAlphaTestedHaircards(null))
const EMPTY_COVERAGE = auditGal119RtPtCoverage(null, { haircards: EMPTY_HAIR })
const fnSet = (fn) => new Set(typeof fn === 'function' ? [fn] : [])

/** One controller over the three tiers; the Wave-1 core arrives as `core` or `gfx`. */
export function createTatooineRtPt({ renderer = null, scene = null, camera = null, core = {}, gfx = null, search = '', mode = null, quality = 'ultra', skyState = null, settleDelayMs = 180, exposure = 0, enableHybridReflections = true, onTierChange = null, onYield = null } = {}) {
  const deps = core ?? {}
  const q = qualityOf(quality)
  const rest = createCameraRestDetector({ settleDelayMs })
  const listeners = { tier: fnSet(onTierChange), yield: fnSet(onYield) }
  const st = { tier: TIER1, mode: 'off', requestedMode: normalizePtMode(mode), hasWebGPU: false, exposure: Number(exposure) || 0, yielded: false, resting: false, refining: false, frameTier: TIER1, initialized: false, disposed: false, rebaseCount: 0, anisotropyUpdated: 0, fallbackReason: null, warnings: [] }
  let reflections = null, pathTracer = null, ssgiHandle = null, agxHandle = null, initPromise = null, lastSize = null
  let targets = EMPTY_TARGETS, emitterSet = EMPTY_EMITTERS, bvh = { staticRoots: [], dynamicRoots: [] }, hair = EMPTY_HAIR, coverage = EMPTY_COVERAGE
  let sky = skyState, pendingMode = mode, modeSeq = 0

  const warn = (msg) => st.warnings.length < 32 && st.warnings.push(msg)
  const emit = (set, payload) => {
    for (const fn of [...set]) try { fn(payload) } catch (err) { warn(`listener: ${err?.message ?? err}`) }
  }
  const setTier = (resolved, reason) => {
    const { tier: previousTier, mode: previousMode } = st
    Object.assign(st, { tier: resolved.tier, mode: resolved.mode })
    if (reason === 'init' || previousTier !== st.tier || previousMode !== st.mode) emit(listeners.tier, { tier: st.tier, mode: st.mode, previousTier, previousMode, reason })
  }
  // the yield event fires once, as a refining frame gives way; motion that never refined is quiet
  const yieldNow = (reason, nowMs) => {
    const wasRefining = st.refining
    st.refining = false
    st.yielded = true
    if (wasRefining) emit(listeners.yield, { reason, nowMs, mode: st.mode })
  }
  const rescan = () => {
    targets = collectReflectiveTargets(scene, { maxProbes: TATOOINE_REFLECTION_QUALITY[q].maxProbes })
    emitterSet = collectTatooineRestirEmitters(scene, { skyState: sky })
    bvh = classifyBvhRoots(scene)
    hair = collectAlphaTestedHaircards(scene)
    coverage = auditGal119RtPtCoverage(scene, { skyState: sky, collected: targets, emitterSet, bvh, haircards: hair })
  }
  const drop = (inst) => {
    safely(() => inst?.dispose?.())
    return null
  }

  async function attachReflections() {
    const config = buildHybridReflectionConfig(scene, { quality: q, maxAnisotropy: 16, tiers: deps.hybridReflections?.REFLECTION_TIERS, collected: targets })
    // Wave-1 createHybridReflections expects string `tier` and boolean `rayTracing` (keeping full Tatooine metadata under `tatooine`)
    const wave1Opts = {
      ...config,
      tier: typeof config.tier === 'string' ? config.tier : q,
      rayTracing: typeof config.rayTracing === 'boolean' ? config.rayTracing : Boolean(config.rayTracing?.enabled),
      probes: undefined,
      tatooineProbes: config.probes,
    }
    let inst = null
    try {
      if (typeof gfx?.attachHybridReflections === 'function') inst = await gfx.attachHybridReflections(scene, camera, wave1Opts)
      else if (typeof deps.hybridReflections?.createHybridReflections === 'function') inst = await deps.hybridReflections.createHybridReflections(renderer, scene, camera, wave1Opts)
    } catch (err) {
      warn(`reflections: ${err?.message ?? err}`)
    }
    if (inst?.available === false) warn(`reflections: ${inst.reason ?? 'unavailable'}`)
    if (!inst || inst.available === false || st.disposed) return drop(inst)
    safely(() => inst.bake?.())
    return inst
  }

  async function attachPathTracer(modeName, targetSamples = null) {
    const interior = { volumes: coverage.cantinaInterior.volumes }
    const built = buildLivePtConfig({ emitters: emitterSet.emitters, bvh, quality: q, exposure: st.exposure, mode: modeName, haircards: hair, interior })
    const opts = {
      ...built,
      mode: modeName,
      backend: 'pmndrs',
      maxSamples: targetSamples ?? built.maxSamples,
      restDelayMs: modeName === 'live' ? 0 : settleDelayMs,
    }
    let inst = null
    try {
      if (typeof gfx?.attachPathTracer === 'function') inst = await gfx.attachPathTracer(scene, camera, opts)
      else if (typeof deps.livePathTracer?.createLivePathTracer === 'function') inst = await deps.livePathTracer.createLivePathTracer(renderer, scene, camera, opts)
      else if (typeof deps.webgpuParity?.createOptionalPathTracer === 'function') inst = await adaptOptionalPathTracer(await deps.webgpuParity.createOptionalPathTracer(renderer, scene, camera, opts), modeName)
      else st.fallbackReason = 'no-path-tracer'
    } catch (err) {
      st.fallbackReason = `path-tracer: ${err?.message ?? err}`
    }
    if (inst?.available === false) st.fallbackReason = inst.reason ?? 'path-tracer-unavailable'
    return !inst || inst.available === false || st.disposed ? drop(inst) : inst
  }

  function rasterFrame(width, height, rasterFallback) {
    if (reflections) {
      if (bvh.dynamicRoots.length) reflections.refit?.()
      reflections.render?.(camera, { width, height })
    }
    rasterFallback?.()
  }
  const frame = (tier, pathTraced, yielded) => ((st.frameTier = tier), { tier, pathTraced, yielded })

  const api = {
    async init() {
      if (st.disposed) return api.getState()
      initPromise ??= (async () => {
        st.hasWebGPU = Boolean(renderer?.backend?.isWebGPUBackend)
        const resolved = resolveTatooineRenderMode({ search, mode: pendingMode, hasWebGPU: st.hasWebGPU, core: deps })
        st.requestedMode = resolved.requestedMode
        st.fallbackReason = resolved.fallbackReason
        rescan()
        reflections = enableHybridReflections ? await attachReflections() : null
        let final = resolved
        if (resolved.requiresPathTracer && !st.disposed) {
          pathTracer = await attachPathTracer(resolved.mode, resolved.targetSamples)
          if (!pathTracer) final = tierFor('off', false)
        }
        if (st.disposed) return api.getState()
        if (q === 'ultra') st.anisotropyUpdated = applyTatooineAnisotropy(scene, Math.min(16, renderer?.getMaxAnisotropy?.() || 16), { webgpuParity: deps.webgpuParity })
        st.initialized = true
        setTier(final, 'init')
        return api.getState()
      })()
      return initPromise
    },
    /** Switches between off / settle / live / on; attaches the path tracer on first need. */
    async setMode(nextMode) {
      if (st.disposed) return api.getState()
      const wanted = (st.requestedMode = normalizePtMode(nextMode))
      if (!st.initialized) {
        pendingMode = wanted
        return api.getState()
      }
      const seq = ++modeSeq
      let resolved = tierFor(wanted, st.hasWebGPU)
      if (resolved.requiresPathTracer && !pathTracer) {
        const inst = await attachPathTracer(resolved.mode)
        if (st.disposed || seq !== modeSeq) return drop(inst) ?? api.getState()
        pathTracer = inst
        if (!inst) resolved = tierFor('off', false)
      }
      rest.reset()
      st.yielded = st.resting = st.refining = false
      pathTracer?.setMode?.(resolved.mode)
      setTier(resolved, 'setMode')
      return api.getState()
    },
    setExposure(ev) {
      const v = Number(ev)
      if (!Number.isFinite(v) || st.disposed) return st.exposure
      st.exposure = v
      agxHandle?.setExposure(v)
      pathTracer?.setExposure?.(v)
      return v
    },
    /** New sky (the suns move): re-collects the emitters and tells the path tracer when they changed. */
    syncEmitters(nextSkyState = sky) {
      if (st.disposed) return { dirty: false, emitterCount: 0, emitterCountsByKind: {} }
      sky = nextSkyState ?? sky
      const fresh = collectTatooineRestirEmitters(scene, { skyState: sky })
      const dirty = fresh.signature !== emitterSet.signature
      emitterSet = fresh
      if (dirty) coverage = Object.freeze({ ...coverage, twinSunCount: fresh.countsByKind.twin_sun })
      if (dirty && typeof pathTracer?.setEmitters === 'function') pathTracer.setEmitters(fresh.emitters)
      else if (dirty) pathTracer?.refreshScene?.()
      return { dirty, emitterCount: fresh.total, emitterCountsByKind: { ...fresh.countsByKind } }
    },
    notifyInput(nowMs = performance.now()) {
      if (st.disposed) return
      rest.notifyInput(nowMs)
      if (!pathTracer || st.mode === 'off') return
      pathTracer.notifyInput?.()
      if (st.tier === TIER3) yieldNow('input', nowMs)
    },
    /** floatingOrigin.js shifted the world by `delta`: restart accumulation, refit and rebake, re-read positions. */
    notifyOriginRebase(delta = null, nowMs = performance.now()) {
      if (st.disposed) return api.getState()
      st.rebaseCount += 1
      st.lastRebaseDelta = tripleOf(delta)
      rest.notifyRebase(nowMs)
      pathTracer?.refreshScene?.()
      pathTracer?.updateCamera?.()
      reflections?.refit?.()
      reflections?.bake?.()
      rescan()
      if (st.tier === TIER3) yieldNow('rebase', nowMs)
      return api.getState()
    },
    renderFrame({ width = 0, height = 0, nowMs = performance.now(), rasterFallback = null } = {}) {
      if (st.disposed) return { tier: TIER1, pathTraced: false, yielded: false }
      if (lastSize && (lastSize[0] !== width || lastSize[1] !== height)) {
        rest.notifyInput(nowMs)
        pathTracer?.updateCamera?.()
      }
      lastSize = [width, height]
      if (st.mode === 'off' || !pathTracer) {
        rasterFrame(width, height, rasterFallback)
        st.yielded = false
        return frame(TIER1, false, false)
      }
      const s = rest.sample(camera, nowMs)
      st.resting = s.resting
      if (st.mode === 'live') {
        if (s.moved) pathTracer.updateCamera?.()
        const pathTraced = pathTracer.renderFrame?.(width, height) === true
        if (!pathTraced) rasterFrame(width, height, rasterFallback)
        st.yielded = false
        return frame(TIER2, pathTraced, false)
      }
      // tier 3: 'on' refines on every still frame, 'settle' only after settleDelayMs of stillness
      if (s.moved || (st.mode === 'settle' && !s.resting)) {
        if (s.moved) {
          pathTracer.updateCamera?.()
          pathTracer.notifyInput?.()
        }
        rasterFrame(width, height, rasterFallback)
        yieldNow(s.rebased ? 'rebase' : 'motion', nowMs)
        return frame(TIER1, false, true)
      }
      st.yielded = false
      const pathTraced = pathTracer.renderFrame?.(width, height) === true
      st.refining = pathTraced
      if (!pathTraced) rasterFrame(width, height, rasterFallback)
      return frame(TIER3, pathTraced, false)
    },
    /** Tier 1's SSGI for the caller's post chain (disposed with the controller). */
    attachSsgi(opts = {}) {
      safely(() => ssgiHandle?.dispose())
      ssgiHandle = createTatooineSsgiNode({ camera, quality: q, ...opts })
      return ssgiHandle
    },
    /** Tier 1's AgX node on `hdrNode`; setExposure drives it from then on. */
    attachAgx(hdrNode, look) {
      agxHandle = createTatooineAgxNode(hdrNode, look, { exposure: st.exposure, webgpuParity: deps.webgpuParity })
      return agxHandle
    },
    /** Another listener for 'tier' or 'yield'; returns its unsubscribe. */
    subscribe(event, fn) {
      const set = event === 'yield' ? listeners.yield : listeners.tier
      if (typeof fn !== 'function') return () => {}
      set.add(fn)
      return () => set.delete(fn)
    },
    getState: () => ({
      tier: st.tier, mode: st.mode, requestedMode: st.requestedMode, frameTier: st.frameTier, hasWebGPU: st.hasWebGPU, quality: q, exposure: st.exposure,
      yielded: st.yielded, resting: st.resting, rebaseCount: st.rebaseCount, initialized: st.initialized, disposed: st.disposed, fallbackReason: st.fallbackReason,
      emitterCount: emitterSet.total, emitterCountsByKind: { ...emitterSet.countsByKind },
      reflectiveTargetCount: targets.totalCount, reflectiveCountsByCategory: tally(targets.byCategory, CORE_REFLECTION_KEYS),
      bvhDynamicCount: bvh.dynamicRoots.length, bvhStaticCount: bvh.staticRoots.length,
      furHaircardCount: hair.haircardCount, skinnedRigCount: hair.skinnedRigCount, gal119Coverage: coverage,
      hasHybridReflections: Boolean(reflections), hasPathTracer: Boolean(pathTracer), hasSsgi: Boolean(ssgiHandle), hasAgx: Boolean(agxHandle),
      pathTracerState: pathTracer?.getState?.() ?? null, reflectionsState: reflections?.getState?.() ?? null,
      anisotropyUpdated: st.anisotropyUpdated, warnings: [...st.warnings],
    }),
    dispose() {
      if (st.disposed) return
      st.disposed = true
      reflections = drop(reflections)
      pathTracer = drop(pathTracer)
      ssgiHandle = drop(ssgiHandle)
      agxHandle = null
      listeners.tier.clear()
      listeners.yield.clear()
    },
  }
  return api
}
