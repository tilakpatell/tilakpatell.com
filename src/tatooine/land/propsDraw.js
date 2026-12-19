// What stands on the land, drawn (props.js places it). Each model is
// instanced twice: the quality's own cut near the camera, the 20k-triangle
// cut further out. Which instances each tier draws is chosen again whenever
// the camera has moved 20 m, so a field of thousands of rocks costs what the
// few in reach cost. Every material gets the light lane's air.

import * as THREE from 'three'
import { MeshStandardNodeMaterial } from 'three/webgpu'
import {
  cameraViewMatrix, clamp, dot, float, int, ivec2, mix, mx_noise_float, normalize, normalWorld,
  positionWorld, sin, smoothstep, texture, textureLoad, uv, vec2, vec3, vec4,
} from 'three/tsl'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { ALBEDO, ROCK_BEDS } from './albedo.js'
import { heightBlend2 } from '../materials/weathering.js'
import { ORIGIN } from '../world/origin.js'
import { modelFile } from './props.js'

const NEAR = 120 // metres: the quality's cut within this
const FAR = 900 // metres: the light cut out to this; none past it
const SITE_FAR = 6000 // buildings and machines are seen from further
// manifest.json's name for each quality's cut
const TIER = { ultra: 'ultra', high: 'hq', mid: 'mid', low: 'lo' }
// Scanned rock/talus models whose raw photogrammetry scans are pale limestone and must calibrate to Sentinel-2 sandstone
const ROCK_MODELS = new Set(['boulder1', 'boulder2', 'honeycomb', 'talus1', 'talus2'])
// Cliff-kit pieces requiring deeper talus embedding (PR #3534 caveat: hide vertical foot-skirt transitions)
const DEEP_SKIRT_CLIFFS = new Set(['mountainside', 'rock_face_02'])

const lin = (c) => vec3(c[0], c[1], c[2])
const viewN = (worldN) => normalize(cameraViewMatrix.mul(vec4(worldN, 0)).xyz)

function setAnisotropy(mat, maxAnisotropy) {
  for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) {
    if (mat?.[k]?.isTexture) {
      mat[k].anisotropy = maxAnisotropy
      mat[k].needsUpdate = true
    }
  }
}

// Frostbite terrain-to-mesh heightfield lookup (0 extra samplers via textureLoad).
function sampleGroundField(groundField, P) {
  const { heights, n, size } = groundField
  const cell = size / (n - 1)
  const g = vec2(P.x, P.z).add(size / 2).div(cell)
  const i = g.floor()
  const f = g.sub(i)
  const q = ivec2(int(i.x), int(i.y))
  const at = (p) => textureLoad(heights, clamp(p, ivec2(0, 0), ivec2(n - 1, n - 1))).r
  const h00 = at(q), h10 = at(q.add(ivec2(1, 0))), h01 = at(q.add(ivec2(0, 1))), h11 = at(q.add(ivec2(1, 1)))
  const h = mix(mix(h00, h10, f.x), mix(h01, h11, f.x), f.y)
  const dx = mix(h10.sub(h00), h11.sub(h01), f.y).div(cell)
  const dz = mix(h01.sub(h00), h11.sub(h10), f.x).div(cell)
  return { h, normal: normalize(vec3(dx.negate(), 1, dz.negate())) }
}

/**
 * Calibrate a scanned rock prop (or layer Frostbite terrain-to-mesh contact blending onto an
 * already Sentinel-2 calibrated photogrammetry cliff piece) in pure TSL.
 */
function buildRockOrCliffMaterial(src, { maxAnisotropy = 16, groundField = null, calibrate = true } = {}) {
  setAnisotropy(src, maxAnisotropy)
  const mat = new MeshStandardNodeMaterial({ roughness: 0.9, metalness: 0 })
  if (src?.normalMap) {
    mat.normalMap = src.normalMap
    mat.normalScale = src.normalScale ? src.normalScale.clone().multiplyScalar(calibrate ? 1.2 : 1.55) : new THREE.Vector2(1.5, 1.5)
  }
  if (src?.aoMap) mat.aoMap = src.aoMap
  const P = positionWorld.add(ORIGIN)
  const N = normalize(normalWorld)
  let stone
  let rockRough = float(0.88)
  if (calibrate) {
    const beds = sin(P.y.mul(0.95).add(mx_noise_float(P.mul(0.08)).mul(1.6)))
    const hard = smoothstep(-0.2, 0.55, beds)
    stone = mix(lin(ROCK_BEDS.median), lin(ROCK_BEDS.pale), hard.mul(0.55))
    stone = mix(stone, lin(ROCK_BEDS.rust), smoothstep(-0.4, 0.6, mx_noise_float(P.mul(0.18))).mul(0.35))
    if (src?.map) {
      const raw = texture(src.map, uv()).rgb
      const luma = dot(raw, vec3(0.2126, 0.7152, 0.0722))
      stone = stone.mul(clamp(luma.div(0.42), 0.5, 1.38))
    }
  } else {
    stone = src?.map ? texture(src.map, uv()).rgb : lin(ROCK_BEDS.median)
    if (src?.roughnessMap) rockRough = clamp(texture(src.roughnessMap, uv()).g, 0.55, 0.98)
  }
  // Warm ground-bounce radiosity on undersides + sunlit Sentinel-2 sand dust on upward-facing facets
  const under = smoothstep(0.15, -0.5, N.y)
  stone = mix(stone, stone.add(lin(ALBEDO.sand).mul(0.12)), under.mul(0.6))
  const dustNoise = mx_noise_float(P.mul(2.1)).mul(0.08)
  const upDust = smoothstep(0.55, 0.92, N.y.add(dustNoise)).mul(calibrate ? 0.68 : 0.42)
  let sandMask = upDust
  let bounce = float(0)
  let targetNormal = null
  if (groundField?.heights) {
    // Frostbite 0.0-1.8 m terrain-to-mesh height-blended contact skirt + terrain normal morph
    const gf = sampleGroundField(groundField, P)
    const above = P.y.sub(gf.h)
    const contactZone = smoothstep(1.8, -0.1, above.add(dustNoise.mul(3.5)))
    const rockH = clamp(dot(stone, vec3(0.299, 0.587, 0.114)).mul(1.8), 0.1, 0.95)
    const sandH = mx_noise_float(P.mul(1.4)).mul(0.25).add(0.52)
    const contactBlend = heightBlend2(contactZone, rockH, sandH, 0.22)
    sandMask = sandMask.max(contactBlend.mul(0.92))
    bounce = contactZone.mul(0.55)
    targetNormal = gf.normal
  }
  const litStone = mix(stone, stone.add(lin(ALBEDO.sand).mul(0.06)), bounce)
  mat.colorNode = mix(litStone, lin(ALBEDO.sand), sandMask)
  mat.roughnessNode = mix(rockRough, float(0.95), sandMask)
  // Subtle physical sand bounce only (0.03, matching standInGround) so photogrammetry cliffs keep deep crisp crevice contrast
  mat.emissiveNode = litStone.mul(lin(ALBEDO.sand)).mul(under.mul(0.45).add(0.18)).mul(sandMask.mul(0.4).oneMinus()).mul(0.03)
  if (targetNormal && !src?.normalMap) {
    mat.normalNode = viewN(normalize(mix(N, targetNormal, sandMask.mul(0.45))))
  }
  mat.name = `${src?.name || 'tatooine_rock'}_${calibrate ? 'calibrated' : 'cliff_blend'}`
  return mat
}

/** Resolve PR #3534 CLIFF_KIT_MANIFEST.json (`tiers.ultra` + `cliffs[]`) into loadable piece specs. */
export function resolveCliffKitSpecs(manifest, quality = 'ultra', base = '') {
  if (!manifest) return []
  const prefix = base ? base.replace(/\/$/, '') : ''
  const toUrl = (rel, url) => {
    if (url) return url
    if (!rel) return null
    const clean = rel.replace(/^public\//, '').replace(/^\/+/, '')
    return `${prefix}/${clean}`
  }
  if (manifest.tiers) {
    const tierObj = manifest.tiers[quality] ?? manifest.tiers.ultra
    const cliffMap = tierObj?.cliffs ?? {}
    const metaById = new Map((manifest.cliffs ?? []).map((c) => [c.id, c]))
    return Object.entries(cliffMap).map(([id, entry]) => {
      const meta = metaById.get(id)
      const url = toUrl(entry.repo_relative_path, entry.url)
      const skirtMargin = meta?.skirt_margin_m ?? 0.65
      const extraSink = DEEP_SKIRT_CLIFFS.has(id) ? 1.15 : 0.2
      return {
        id,
        url,
        role: meta?.role ?? 'cliff',
        bounds: meta?.bounds_m ?? null,
        skirtMargin,
        extraSink,
        placements: entry.placements ?? meta?.placements ?? [],
      }
    }).filter((s) => Boolean(s.url))
  }
  if (manifest.pieces?.length) {
    return manifest.pieces.filter((p) => p?.url).map((p) => ({
      id: p.id ?? 'cliff',
      url: p.url,
      role: p.role ?? 'cliff',
      bounds: p.bounds ?? null,
      skirtMargin: p.skirtMargin ?? 0.65,
      extraSink: DEEP_SKIRT_CLIFFS.has(p.id) ? 1.15 : 0.2,
      placements: p.placements ?? [],
    }))
  }
  return []
}

// Auto-place manifest LOD0 photogrammetry cliff walls embedded into mid-to-lower canyon scarps & mountain buttresses:
// verifies taller ground uphill behind every placement and sizes strictly below scarp height so ONLY sculpted front faces
// emerge organically from canyon slopes — zero boxy silhouettes sticking up above mesa rims.
function placeCliffKitOnScarps(specs, ground, seed = 1977, center = [0, 0]) {
  if (!specs.length || !ground?.sample) return
  const [cx, cz] = center
  const at = [0, 0, 0, 0]
  const up = [0, 0, 0, 0]
  const spots = []
  let s = seed | 0
  const rng = () => ((s = (s * 1664525 + 1013904223) | 0), ((s >>> 0) / 4294967296))
  const scanRing = (span, step, minDist) => {
    for (let gx = -span; gx <= span; gx += step) {
      for (let gz = -span; gz <= span; gz += step) {
        const x = cx + gx + (rng() - 0.5) * step * 0.45
        const z = cz + gz + (rng() - 0.5) * step * 0.45
        const dist0 = Math.hypot(x - cx, z - cz)
        if (dist0 < minDist) continue
        ground.sample(x, z, at)
        if (!Number.isFinite(at[0]) || !Number.isFinite(at[1]) || !Number.isFinite(at[2]) || !Number.isFinite(at[3])) continue
        const hLen = Math.hypot(at[1], at[3])
        const slopeDeg = Math.atan2(hLen, Math.max(1e-4, at[2])) * (180 / Math.PI)
        if (slopeDeg < 24 || slopeDeg > 68 || hLen < 1e-4) continue
        // Outward horizontal normal (nx, nz) points downhill; verify taller cliff wall uphill behind this point
        const nx = at[1] / hLen, nz = at[3] / hLen
        ground.sample(x - nx * 16, z - nz * 16, up)
        if (!Number.isFinite(up[0])) continue
        const scarpRise = up[0] - at[0]
        if (scarpRise < 5.5) continue
        const turn = Math.atan2(nx, nz)
        spots.push({ x, z, y: at[0], nx, nz, turn, slopeDeg, scarpRise, dist0 })
      }
    }
  }
  scanRing(560, 42, Math.hypot(cx, cz) > 400 ? 45 : 90)
  scanRing(1080, 64, 520)
  spots.sort((a, b) => (b.scarpRise * 0.9 + b.slopeDeg * 0.4 - b.dist0 * 0.022) - (a.scarpRise * 0.9 + a.slopeDeg * 0.4 - a.dist0 * 0.022))
  const chosen = []
  for (const spot of spots) {
    if (chosen.length >= 72) break
    if (chosen.some((c) => Math.hypot(c.x - spot.x, c.z - spot.z) < 42)) continue
    chosen.push(spot)
    const spec = specs[chosen.length % specs.length]
    const pieceH = Math.max(4, spec.bounds?.size?.[1] ?? 10)
    const pieceD = Math.max(2, spec.bounds?.size?.[2] ?? 4)
    // Fit cliff height beneath local scarp rise so photogrammetry rock faces dress scarps cleanly
    const scale = Math.max(0.42, Math.min(1.05, (spot.scarpRise / pieceH) * 0.72))
    // Tuck back into the uphill slope so only the sculpted photogrammetry front face emerges
    const tuck = pieceD * scale * 0.34
    spec.placements.push({ x: spot.x - spot.nx * tuck, z: spot.z - spot.nz * tuck, turn: spot.turn, scale })
  }
}

export function createProps({
  scene, light, placements, ground, heightFn = null, quality = 'high', manifest = {},
  base = '', maxAnisotropy = 16, groundField = null, cliffKitManifest = null, center = [0, 0],
}) {
  const group = new THREE.Group()
  group.name = 'tatooine-props'
  scene.add(group)
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const byModel = new Map()
  for (const p of placements) (byModel.get(p.model) ?? byModel.set(p.model, []).get(p.model)).push(p)

  // each placement's matrix, its feet on the final (post-cliff-lift) ground, sunk by the model's sink + slope & perimeter margin
  const at = [0, 0, 0, 0]
  const sampleH = (x, z) => {
    if (heightFn) return heightFn(x, z)
    ground.sample(x, z, at)
    return at[0]
  }
  const matrixOf = (p) => {
    ground.sample(p.x, p.z, at)
    let groundY = sampleH(p.x, p.z)
    const isRock = ROCK_MODELS.has(p.model)
    if (isRock) {
      // Check 4 perimeter points so scanned rocks on convex outcrops or canyon rims never overhang/float
      const r = Math.max(0.5, (p.scale ?? 1) * 0.65)
      groundY = Math.min(groundY, sampleH(p.x + r, p.z), sampleH(p.x - r, p.z), sampleH(p.x, p.z + r), sampleH(p.x, p.z - r))
    }
    const slopeTan = Math.min(1.2, Math.hypot(at[1], at[3]) / Math.max(0.15, at[2]))
    const rockSink = Math.max(manifest[p.model]?.sink ?? 0, 0.36) + slopeTan * 0.28
    const y = groundY + (p.lift ?? -(isRock ? rockSink : (manifest[p.model]?.sink ?? 0)) * p.scale)
    const turn = p.basis
      ? new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...p.basis.x), new THREE.Vector3(...p.basis.y), new THREE.Vector3(...p.basis.z)))
      : new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.turn)
    return new THREE.Matrix4().compose(new THREE.Vector3(p.x, y, p.z), turn, new THREE.Vector3(p.scale, p.scale, p.scale))
  }

  const tiers = [] // { list, matrices, meshes, lo, hi }
  // a model's meshes often share a material: the air goes into each one once
  const aired = new WeakSet()
  const calibrated = new WeakMap()
  const air = (mat) => {
    if (aired.has(mat)) return
    aired.add(mat)
    setAnisotropy(mat, maxAnisotropy)
    light?.applyAir?.(mat)
  }
  const load = (url) => new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject))
  // a cut the bucket holds (manifest.json's url: the Ultra cuts) is asked there
  // first, then the site's copy, then for Ultra the site's next cut down (git
  // keeps no Ultra cut, scripts/tatooine/remote.mjs)
  const urlsOf = (model, q) => {
    const url = manifest[model]?.cuts?.[TIER[q]]?.url
    return [...new Set([url, base + modelFile(model, q), q === 'ultra' ? base + modelFile(model, 'high') : null].filter(Boolean))]
  }
  const loadAny = ([first, ...rest]) => load(first).catch((e) => (rest.length ? loadAny(rest) : Promise.reject(e)))
  const meshesOf = (gltf, count, model, { cliffKit = false } = {}) => {
    const out = []
    const isRock = ROCK_MODELS.has(model)
    gltf.scene.updateMatrixWorld(true)
    gltf.scene.traverse((m) => {
      if (!m.isMesh) return
      let material = m.material
      if (isRock || cliffKit) {
        const swap = (src) => {
          const hit = calibrated.get(src)
          if (hit) return hit
          const built = buildRockOrCliffMaterial(src, { maxAnisotropy, groundField, calibrate: isRock && !cliffKit })
          calibrated.set(src, built)
          return built
        }
        material = Array.isArray(m.material) ? m.material.map(swap) : swap(m.material)
      }
      const im = new THREE.InstancedMesh(m.geometry, material, count)
      im.userData.local = m.matrixWorld.clone()
      im.count = 0
      im.castShadow = true
      im.receiveShadow = true
      im.frustumCulled = false
      for (const mat of Array.isArray(material) ? material : [material]) air(mat)
      group.add(im)
      out.push(im)
    })
    return out
  }

  for (const [model, list] of byModel) {
    const matrices = list.map(matrixOf)
    const isSite = list.length < 12
    const reach = isSite ? SITE_FAR : FAR
    loadAny(urlsOf(model, quality))
      .then((g) => tiers.push({ list, matrices, meshes: meshesOf(g, list.length, model), lo: 0, hi: isSite ? reach : NEAR }))
      .catch(() => {})
    if (!isSite && quality !== 'low') {
      loadAny(urlsOf(model, 'low'))
        .then((g) => tiers.push({ list, matrices, meshes: meshesOf(g, list.length, model), lo: NEAR, hi: reach }))
        .catch(() => {})
    }
  }

  // Photogrammetry cliff-kit hook wired directly to PR #3534 CLIFF_KIT_MANIFEST.json (`tiers.ultra`).
  // Sinks mountainside & rock_face_02 1.15 m into sloped talus and layers Frostbite terrain-to-mesh contact blending.
  const cliffSpecs = resolveCliffKitSpecs(cliffKitManifest, quality, base)
  if (cliffSpecs.length) {
    if (cliffSpecs.every((s) => !s.placements.length)) placeCliffKitOnScarps(cliffSpecs, ground, ground.seed ?? 1977, center)
    // Load LOD0 cliff GLBs sequentially so peak 4K WebP decode RAM stays lean
    ;(async () => {
      for (const spec of cliffSpecs) {
        if (!spec.placements.length) continue
        const matrices = spec.placements.map((p) => {
          const sink = (spec.extraSink + Math.max(0, spec.skirtMargin * 0.45)) * (p.scale ?? 1)
          return matrixOf({ ...p, model: spec.id, lift: p.lift ?? -sink })
        })
        await load(spec.url)
          .then((g) => tiers.push({ list: spec.placements, matrices, meshes: meshesOf(g, spec.placements.length, spec.id, { cliffKit: true }), lo: 0, hi: FAR * 2.5 }))
          .catch(() => {})
      }
    })()
  }

  const last = new THREE.Vector3(Infinity, 0, 0)
  const m = new THREE.Matrix4()
  let loaded = 0
  /** Choose the instances each tier draws, when the camera has moved 20 m or a model has come. */
  function update(camera) {
    if (camera.position.distanceTo(last) < 20 && tiers.length === loaded) return
    last.copy(camera.position)
    loaded = tiers.length
    for (const t of tiers) {
      let n = 0
      for (let i = 0; i < t.list.length; i++) {
        const d = Math.hypot(t.list[i].x - camera.position.x, t.list[i].z - camera.position.z)
        if (d < t.lo || d >= t.hi) continue
        for (const im of t.meshes) im.setMatrixAt(n, m.multiplyMatrices(t.matrices[i], im.userData.local))
        n++
      }
      for (const im of t.meshes) {
        im.count = n
        im.instanceMatrix.needsUpdate = true
      }
    }
  }

  function dispose() {
    scene.remove(group)
    group.traverse((o) => o.isInstancedMesh && o.dispose())
  }

  return { group, update, dispose, get count() { return tiers.reduce((s, t) => s + (t.meshes[0]?.count ?? 0), 0) } }
}
