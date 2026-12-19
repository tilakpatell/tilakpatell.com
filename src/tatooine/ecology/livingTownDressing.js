// The living desert, built from a plan: every rock in one BatchedMesh, the
// still things instanced, and the herds, patrols, droids and speeders walked
// from the shared clock. The caller steps update(); nothing here owns a loop.
//
// Actors bind only to the fixed packs (cast/fixedModels.js). Given a `loader`
// (a GLTFLoader set up for the packs' compression) each actor's model replaces
// its silhouette; with none (headless, offline) or a failed load the silhouette
// stays. The registry has no mouse droid and no 74-Z, so those two are only
// ever silhouettes.

import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js'
import { assertFixedModelUrl, loadFixedAssetWithFallback, resolveFixedAsset } from '../cast/fixedModels.js'
import { hash2 } from '../land/noise.js'
import { planDesertEcology, ROCK_VARIANTS } from './desertGeology.js'
import {
  createBrazierGeometry, createCargoCrateGeometry, createDesertScrubGeometry, createMarketAwningGeometry,
  createMoistureVaporatorGeometry, createRibcageGeometry, FAR_DETAIL, LOD_NEAR, ROCK_BUILDERS,
} from './rockGeometry.js'
import {
  createBleachedBoneMaterial, createBrazierBowlMaterial, createBrazierEmberMaterial, createCargoCrateMaterial,
  createDesertScrubMaterial, createDustWakeMaterial, createHeatHazePlumeMaterial, createSandstoneRockMaterial,
  createVaporatorMetalMaterial, createWindAwningMaterial, loadEcologyTextures,
} from './ecologyMaterials.js'

const UP = new THREE.Vector3(0, 1, 0)
const WAKE_PUFFS = 320
const WAKE_LIFE = 1.5
const WAKE_EVERY = 0.05
const ACTOR_RANGE = 220

/** The fixed asset each actor kind wears; null means none exists yet. */
export const ACTOR_ASSETS = Object.freeze({
  bantha: 'bantha', dewback: 'dewback', sandtrooper: 'sandtrooper', r2d2: 'r2d2', c3po: 'c3po',
  gonk_droid: 'gonk_droid', jawa: 'jawa', x34_landspeeder: 'x34_landspeeder', mouse_droid: null, speeder_bike_74z: null,
})

// --- silhouettes: rough smooth shapes at true size, forward +z, feet at y = 0

const ball = (rx, ry, rz, x, y, z) => new THREE.SphereGeometry(1, 14, 10).scale(rx, ry, rz).translate(x, y, z)
const post = (r, h, x, y, z) => new THREE.CylinderGeometry(r, r, h, 10).translate(x, y, z)
const quad = (r, h, x, z) => [-1, 1].flatMap((sx) => [-1, 1].map((sz) => post(r, h, sx * x, h / 2, sz * z)))

const SILHOUETTES = {
  bantha: [0x5a4634, () => [ball(1.2, 1.15, 1.9, 0, 2, 0), ball(0.6, 0.65, 0.7, 0, 1.8, 2), ...quad(0.34, 1.4, 0.7, 1.1)]],
  dewback: [0x7c6b4c, () => [ball(0.75, 0.7, 1.6, 0, 1.25, 0), ball(0.45, 0.42, 0.65, 0, 1.5, 1.8), ball(0.22, 0.2, 1.1, 0, 0.9, -1.9), ...quad(0.2, 0.85, 0.55, 0.8)]],
  sandtrooper: [0xd9d2c0, () => [post(0.11, 0.85, -0.14, 0.43, 0), post(0.11, 0.85, 0.14, 0.43, 0), ball(0.28, 0.42, 0.2, 0, 1.22, 0), ball(0.17, 0.18, 0.17, 0, 1.73, 0)]],
  r2d2: [0xc9ced6, () => [post(0.27, 0.6, 0, 0.55, 0), ball(0.27, 0.24, 0.27, 0, 0.85, 0), post(0.07, 0.5, -0.32, 0.25, 0), post(0.07, 0.5, 0.32, 0.25, 0)]],
  c3po: [0xc79a2e, () => [post(0.08, 0.85, -0.12, 0.43, 0), post(0.08, 0.85, 0.12, 0.43, 0), ball(0.22, 0.38, 0.16, 0, 1.18, 0), ball(0.13, 0.16, 0.13, 0, 1.63, 0)]],
  gonk_droid: [0x6d6558, () => [ball(0.38, 0.42, 0.34, 0, 0.68, 0), post(0.09, 0.3, -0.18, 0.15, 0), post(0.09, 0.3, 0.18, 0.15, 0)]],
  jawa: [0x6a4326, () => [new THREE.CylinderGeometry(0.18, 0.3, 0.72, 10).translate(0, 0.36, 0), ball(0.19, 0.21, 0.19, 0, 0.86, 0)]],
  mouse_droid: [0x24262b, () => [ball(0.2, 0.13, 0.3, 0, 0.16, 0), ball(0.12, 0.07, 0.14, 0, 0.29, -0.04)]],
  x34_landspeeder: [0xa9623b, () => [ball(0.95, 0.3, 1.7, 0, 0.3, 0), ball(0.55, 0.28, 0.6, 0, 0.56, -0.2), ...[-1, 0, 1].map((i) => post(0.24, 0.9, 0, 0, 0).rotateX(Math.PI / 2).translate(i * 0.8, 0.42 + (i === 0 ? 0.34 : 0), -1.3))]],
  speeder_bike_74z: [0x6b5a48, () => [ball(0.22, 0.2, 1.3, 0, 0.35, 0), ball(0.26, 0.2, 0.4, 0, 0.55, -0.5), post(0.05, 1.5, 0, 0, 0).rotateX(Math.PI / 2).translate(0, 0.3, 1.6), ball(0.3, 0.22, 0.06, 0, 0.35, 2.3)]],
}

function silhouetteGeometry(kind) {
  const parts = SILHOUETTES[kind][1]()
  const g = mergeGeometries(parts)
  for (const p of parts) p.dispose()
  return g
}

// --- routes: arc length along a road, walked there and back

function measure(points) {
  const at = [0]
  for (let i = 1; i < points.length; i++) at.push(at[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]))
  return { points, at, length: at.at(-1) }
}

// out = position, unit heading and travel sense at distance s of an endless
// there-and-back walk; `lane` keeps to the right of travel
function walk(route, s, lane, out) {
  const L = route.length || 1
  const m = ((s % (2 * L)) + 2 * L) % (2 * L)
  const sense = m <= L ? 1 : -1
  const d = m <= L ? m : 2 * L - m
  let i = 1
  while (i < route.at.length - 1 && route.at[i] < d) i++
  const a = route.points[i - 1], b = route.points[i]
  const seg = route.at[i] - route.at[i - 1] || 1
  const t = (d - route.at[i - 1]) / seg
  out.hx = ((b[0] - a[0]) / seg) * sense
  out.hz = ((b[1] - a[1]) / seg) * sense
  out.x = a[0] + (b[0] - a[0]) * t - out.hz * lane
  out.z = a[1] + (b[1] - a[1]) * t + out.hx * lane
  return out
}

const AWNING_TINTS = [0xd67d4f, 0xe0b26a, 0xa86140, 0x8a9596, 0xd4a672]

export function createLivingDesertEcology({
  heightFn, seed = 42, bounds, roads, settlements, maxRocks, cellSize,
  loader = null, fixedAssetBase, preferLocal = false, basePrefix = '', textures = null, textureBase = null, textureQuality = '1k',
  showSilhouettes = true, groundField = null, maxAnisotropy = 16,
} = {}) {
  const plan = planDesertEcology({ heightFn, seed, bounds, roads, settlements, maxRocks, cellSize })
  const group = new THREE.Group()
  group.name = 'tatooine_living_desert'
  const geometries = []
  const meshes = []
  const ownedTextures = new Set()
  const owned = (g) => (geometries.push(g), g)
  const assetOpts = fixedAssetBase ? { base: fixedAssetBase } : undefined

  const buildPbrMaterials = (sets) => {
    const awning = createWindAwningMaterial({ tintHex: 0xffffff, maps: sets?.awning ?? null })
    return {
      awningUniforms: awning.uniforms,
      rock: createSandstoneRockMaterial({ maps: sets?.rock ?? null, groundField }),
      bone: createBleachedBoneMaterial({ maps: sets?.bone ?? null }),
      scrub: createDesertScrubMaterial({ maps: sets?.scrub ?? null }),
      vaporator: createVaporatorMetalMaterial({ maps: sets?.vaporator ?? null }),
      crate: createCargoCrateMaterial({ maps: sets?.crate ?? null }),
      brazier: createBrazierBowlMaterial({ maps: sets?.brazier ?? null }),
      awning: awning.material,
    }
  }
  const initialPbr = buildPbrMaterials(textures)
  let awningUniforms = initialPbr.awningUniforms
  const ember = createBrazierEmberMaterial()
  const haze = createHeatHazePlumeMaterial()
  const materials = {
    rock: initialPbr.rock,
    bone: initialPbr.bone,
    scrub: initialPbr.scrub,
    vaporator: initialPbr.vaporator,
    crate: initialPbr.crate,
    brazier: initialPbr.brazier,
    awning: initialPbr.awning,
    ember: ember.material,
    haze: haze.material,
    dust: createDustWakeMaterial(),
    silhouettes: {},
  }

  const m4 = new THREE.Matrix4(), pos = new THREE.Vector3(), scl = new THREE.Vector3()
  const quat = new THREE.Quaternion(), tilt = new THREE.Quaternion(), upVec = new THREE.Vector3()
  const colour = new THREE.Color()
  const compose = (x, y, z, yaw, s, up) => {
    pos.set(x, y, z)
    quat.setFromAxisAngle(UP, yaw)
    if (up) quat.premultiply(tilt.setFromUnitVectors(UP, upVec.fromArray(up)))
    return m4.compose(pos, quat, scl.setScalar(s))
  }

  // --- rocks: every archetype's shapes, one batch (only the shapes the plan uses are built)
  const used = new Set(plan.rocks.map((r) => `${r.type}:${r.variant ?? 0}`))
  const archetypes = {}
  Object.keys(ROCK_BUILDERS).forEach((type, i) => {
    for (let v = 0; v < ROCK_VARIANTS[type]; v++) {
      if (!used.has(`${type}:${v}`)) continue
      archetypes[`${type}:${v}`] = ROCK_BUILDERS[type](seed + 1 + i, v)
      // the big rocks' lighter cut for the distance (and the shadow cascades that reach it)
      if (FAR_DETAIL[type]) archetypes[`${type}:${v}:far`] = ROCK_BUILDERS[type](seed + 1 + i, v, FAR_DETAIL[type])
    }
  })
  if (!Object.keys(archetypes).length) archetypes['cobble:0'] = ROCK_BUILDERS.cobble(seed)
  const shapes = Object.values(archetypes)
  const rockBatch = new THREE.BatchedMesh(
    Math.max(1, plan.rocks.length),
    shapes.reduce((n, g) => n + g.attributes.position.count, 0),
    shapes.reduce((n, g) => n + g.index.count, 0),
    materials.rock,
  )
  rockBatch.name = 'tatooine_rocks'
  rockBatch.sortObjects = false
  rockBatch.castShadow = rockBatch.receiveShadow = true
  const shapeIds = Object.fromEntries(Object.entries(archetypes).map(([type, g]) => [type, rockBatch.addGeometry(g)]))
  for (const g of shapes) g.dispose()
  const lods = []
  const rockIds = plan.rocks.map((r) => {
    const id = rockBatch.addInstance(shapeIds[`${r.type}:${r.variant ?? 0}`])
    lods.push(FAR_DETAIL[r.type] ? [shapeIds[`${r.type}:${r.variant ?? 0}`], shapeIds[`${r.type}:${r.variant ?? 0}:far`]] : null)
    rockBatch.setMatrixAt(id, compose(r.x, r.y, r.z, r.yaw, r.scale, r.up))
    rockBatch.setColorAt(id, colour.setRGB(0.88 + r.tint * 0.22, 0.88 + r.tint * 0.18, 0.88 + r.tint * 0.14))
    return id
  })
  group.add(rockBatch)

  // --- still things
  const instanced = (name, geometry, material, items, yOffset = 0, shadows = true) => {
    const mesh = new THREE.InstancedMesh(owned(geometry), material, Math.max(1, items.length))
    mesh.name = name
    mesh.count = items.length
    mesh.castShadow = mesh.receiveShadow = shadows
    items.forEach((it, i) => mesh.setMatrixAt(i, compose(it.x, it.y + yOffset, it.z, it.yaw, it.scale)))
    mesh.computeBoundingSphere()
    meshes.push(mesh)
    group.add(mesh)
    return mesh
  }
  const scrubMesh = instanced('tatooine_scrub', createDesertScrubGeometry(), materials.scrub, plan.scrub, -0.05)
  const ribcageMesh = instanced('tatooine_ribcages', createRibcageGeometry(), materials.bone, plan.ribcages)
  const vaporatorMesh = instanced('tatooine_vaporators', createMoistureVaporatorGeometry(), materials.vaporator, plan.vaporators, -0.1)
  const crateMesh = instanced('tatooine_crates', createCargoCrateGeometry(), materials.crate, plan.crates)
  const awningMesh = instanced('tatooine_awnings', createMarketAwningGeometry(), materials.awning, plan.awnings)
  plan.awnings.forEach((a, i) => awningMesh.setColorAt(i, colour.setHex(AWNING_TINTS[(a.tintIndex ?? i) % AWNING_TINTS.length])))
  if (awningMesh.instanceColor) awningMesh.instanceColor.needsUpdate = true
  const brazier = createBrazierGeometry()
  const brazierMesh = instanced('tatooine_braziers', brazier.bowl, materials.brazier, plan.braziers)
  instanced('tatooine_embers', brazier.ember, materials.ember, plan.braziers, 0, false)
  instanced('tatooine_heat_haze', brazier.plume, materials.haze, plan.braziers, 0, false)

  // --- dust wakes: a ring of puffs, reused oldest first
  const wakeGeometry = new THREE.SphereGeometry(1, 10, 8)
  const alpha = new THREE.InstancedBufferAttribute(new Float32Array(WAKE_PUFFS), 1)
  wakeGeometry.setAttribute('aAlpha', alpha)
  const wakeMesh = new THREE.InstancedMesh(owned(wakeGeometry), materials.dust, WAKE_PUFFS)
  wakeMesh.name = 'tatooine_dust_wake'
  wakeMesh.frustumCulled = false
  meshes.push(wakeMesh)
  group.add(wakeMesh)
  const puffs = Array.from({ length: WAKE_PUFFS }, () => ({ x: 0, y: 0, z: 0, age: WAKE_LIFE, size: 1 }))
  for (let i = 0; i < WAKE_PUFFS; i++) wakeMesh.setMatrixAt(i, m4.makeScale(0, 0, 0))
  let nextPuff = 0
  let emitted = 0

  // --- actors
  let disposed = false
  const silhouettes = {}
  const actors = []
  const mixers = []
  const cache = new Map()

  function addActor(kind, data) {
    const assetId = ACTOR_ASSETS[kind]
    const asset = assetId ? resolveFixedAsset(assetId, assetOpts) : null
    silhouettes[kind] ??= owned(silhouetteGeometry(kind))
    materials.silhouettes[kind] ??= new THREE.MeshStandardNodeMaterial({ color: SILHOUETTES[kind][0], roughness: 0.82 })
    const object = new THREE.Group()
    object.name = `tatooine_${kind}`
    object.rotation.order = 'YXZ'
    const silhouette = new THREE.Mesh(silhouettes[kind], materials.silhouettes[kind])
    silhouette.castShadow = silhouette.receiveShadow = true
    silhouette.visible = showSilhouettes
    object.add(silhouette)
    group.add(object)
    const actor = { kind, data, assetId, url: asset ? assertFixedModelUrl(asset.url) : null, asset, object, silhouette, model: null }
    actors.push(actor)
    return actor
  }

  for (const b of plan.banthas) addActor('bantha', b)
  for (const d of plan.dewbacks) {
    const route = measure(d.points)
    addActor('dewback', { ...d, route })
    // the trooper walks at the beast's flank: the pack has no seated pose
    addActor('sandtrooper', { ...d, route, s0: d.s0 - 1.5, lane: d.lane + 1.5 })
  }
  for (const d of plan.droids) addActor(d.kind, d)
  for (const j of plan.jawas ?? []) addActor('jawa', j)
  for (const s of plan.speeders) addActor(s.kind, { ...s, route: measure(s.points), since: 0 })

  // fit a loaded model to its registry size, feet on the ground
  function fit(actor, gltf) {
    const body = cloneSkinned(gltf.scene)
    body.updateMatrixWorld(true)
    body.traverse((o) => {
      if (o.isSkinnedMesh) o.skeleton?.update()
    })
    let box = new THREE.Box3().setFromObject(body)
    let size = box.getSize(new THREE.Vector3())
    const target = actor.asset.heightM ?? actor.asset.lengthM
    // Blender-exported USD SkinnedMeshes can carry a +90 X root rotation while bind vertices stay Y-up.
    if (actor.asset.heightM && size.y > 0 && target / size.y > 2.2) {
      const raw = new THREE.Box3()
      body.traverse((o) => {
        if (!o.isMesh) return
        o.geometry.computeBoundingBox()
        if (o.geometry.boundingBox) raw.union(o.geometry.boundingBox)
      })
      const rawSize = raw.getSize(new THREE.Vector3())
      if (rawSize.y > size.y && target / rawSize.y >= 0.4 && target / rawSize.y <= 2.2) {
        box = raw
        size = rawSize
      }
    }
    const have = actor.asset.heightM ? size.y : Math.max(size.x, size.z)
    const k = have > 0 ? Math.max(0.005, Math.min(25, target / have)) : 1
    body.scale.multiplyScalar(k)
    body.position.y -= box.min.y * k
    const organicActor = actor.kind === 'bantha' || actor.kind === 'dewback' || actor.kind === 'jawa'
    body.traverse((o) => {
      if (!o.isMesh) return
      o.castShadow = o.receiveShadow = true
      if (organicActor) {
        for (const mat of [o.material].flat()) {
          if (!mat) continue
          mat.metalness = 0
          mat.metalnessMap = null
          if (Number.isFinite(mat.roughness)) mat.roughness = Math.max(mat.roughness, 0.78)
        }
      }
    })
    actor.object.add(body)
    actor.model = body
    actor.silhouette.visible = false
    const clips = gltf.animations ?? []
    const clip = clips.find((c) => /walk/i.test(c.name)) ?? clips[0]
    if (clip) {
      // Drop .scale tracks and cm-scale .position tracks so stray rig keyframes never explode fitted actors.
      const safeTracks = clip.tracks.filter((tr) => {
        if (tr.name.endsWith('.scale')) return false
        if (tr.name.endsWith('.position')) {
          for (let i = 0; i < tr.values.length; i++) if (Math.abs(tr.values[i]) > 10) return false
        }
        return true
      })
      if (safeTracks.length) {
        const safeClip = new THREE.AnimationClip(clip.name, clip.duration, safeTracks)
        const mixer = new THREE.AnimationMixer(body)
        mixer.clipAction(safeClip).play()
        mixers.push(mixer)
      }
    }
  }

  function disposeGltf(gltf) {
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return
      o.geometry?.dispose()
      for (const mat of [o.material].flat()) {
        for (const value of Object.values(mat ?? {})) if (value?.isTexture) value.dispose()
        mat?.dispose()
      }
    })
  }

  function setTextures(sets) {
    if (disposed || !sets || !Object.keys(sets).length) return
    const next = buildPbrMaterials(sets)
    next.awningUniforms.uTime.value = awningUniforms.uTime.value
    next.awningUniforms.uWindStrength.value = awningUniforms.uWindStrength.value
    const targets = [
      ['rock', rockBatch], ['bone', ribcageMesh], ['scrub', scrubMesh],
      ['vaporator', vaporatorMesh], ['crate', crateMesh], ['brazier', brazierMesh], ['awning', awningMesh],
    ]
    for (const [key, target] of targets) {
      materials[key].dispose()
      materials[key] = next[key]
      target.material = next[key]
    }
    awningUniforms = next.awningUniforms
    api.uniforms.awning = awningUniforms
  }

  const failures = []
  const modelsReady = loader
    ? Promise.all(actors.filter((a) => a.url).map(async (actor) => {
      if (!cache.has(actor.url)) {
        cache.set(
          actor.url,
          preferLocal && actor.assetId
            ? loadFixedAssetWithFallback(loader, actor.assetId, { base: fixedAssetBase ?? undefined, preferLocal: true, basePrefix }).then((r) => r.gltf)
            : loader.loadAsync(actor.url),
        )
      }
      try {
        const gltf = await cache.get(actor.url)
        if (!disposed) fit(actor, gltf)
      } catch (error) {
        failures.push({ url: actor.url, error })
      }
    }))
    : Promise.resolve([])
  // the scans, once loaded; the ground's cliffs and floor wear the same ones (world/standInGround.js)
  let loadedSets = null
  const texturesReady = textureBase
    ? loadEcologyTextures(textureBase, { quality: textureQuality, anisotropy: maxAnisotropy }).then((sets) => {
      for (const s of Object.values(sets)) for (const t of Object.values(s)) if (t?.isTexture) ownedTextures.add(t)
      if (disposed) {
        for (const t of ownedTextures) t.dispose()
        return null
      }
      setTextures(sets)
      loadedSets = sets
      return sets
    })
    : Promise.resolve(null)
  const ready = Promise.all([modelsReady, texturesReady]).then(([m]) => m)

  // --- per frame
  const spot = { x: 0, z: 0, hx: 0, hz: 1 }
  const ahead = { x: 0, z: 0, hx: 0, hz: 1 }
  const culledAt = new THREE.Vector3(Infinity, 0, 0)

  function cull(camera) {
    if (!camera || culledAt.distanceToSquared(camera.position) < 16) return
    culledAt.copy(camera.position)
    let shown = 0
    for (let i = 0; i < rockIds.length; i++) {
      const r = plan.rocks[i]
      const reach = Math.max(80, r.scale * 130)
      const d2 = (r.x - culledAt.x) ** 2 + (r.z - culledAt.z) ** 2
      const near = d2 < reach * reach
      rockBatch.setVisibleAt(rockIds[i], near)
      if (near) shown++
      const lod = lods[i]
      if (lod) {
        const want = d2 < LOD_NEAR * LOD_NEAR ? lod[0] : lod[1]
        if (rockBatch.getGeometryIdAt(rockIds[i]) !== want) rockBatch.setGeometryIdAt(rockIds[i], want)
      }
    }
    api.stats.rocksInRange = shown
  }

  function emit(x, y, z, size = 1) {
    const p = puffs[nextPuff]
    nextPuff = (nextPuff + 1) % WAKE_PUFFS
    p.x = x
    p.y = y
    p.z = z
    p.size = size
    p.age = 0
    emitted++
    api.stats.dustEmitted = emitted
  }

  function stepWake(dt) {
    let dirty = false
    for (let i = 0; i < WAKE_PUFFS; i++) {
      const p = puffs[i]
      if (p.age >= WAKE_LIFE) continue
      dirty = true
      p.age += dt
      const t = Math.min(1, p.age / WAKE_LIFE)
      alpha.array[i] = 0.3 * (1 - t) * (1 - t)
      pos.set(p.x, p.y + t * 0.9 * p.size, p.z)
      // a puff spreads more than it rises: flattened, and grown as the sand settles out of it
      const r = t < 1 ? (0.3 + t * 1.25) * p.size : 0
      m4.compose(pos, quat.identity(), scl.set(r, r * 0.6, r))
      wakeMesh.setMatrixAt(i, m4)
    }
    if (dirty) {
      wakeMesh.instanceMatrix.needsUpdate = true
      alpha.needsUpdate = true
    }
  }

  function place(actor, t, dt, storm) {
    const { kind, data, object } = actor
    if (data.route) {
      const s = data.s0 + data.speed * t
      walk(data.route, s, data.lane, spot)
      const speeder = data.hover !== undefined
      const bob = speeder ? Math.sin(t * 3.1 + data.s0) * 0.05 : Math.abs(Math.sin(t * 3 + data.s0)) * 0.05
      object.position.set(spot.x, heightFn(spot.x, spot.z) + (speeder ? data.hover : 0) + bob, spot.z)
      object.rotation.y = Math.atan2(spot.hx, spot.hz)
      if (!speeder) return
      walk(data.route, s + 6, data.lane, ahead)
      const turn = Math.atan2(ahead.hx * spot.hz - ahead.hz * spot.hx, ahead.hx * spot.hx + ahead.hz * spot.hz)
      // a turnaround at a road's end is not a bend to lean into
      object.rotation.z = Math.abs(turn) > 2 ? 0 : Math.max(-0.35, Math.min(0.35, -turn * 0.6))
      data.since += dt
      if (data.since >= WAKE_EVERY) {
        data.since %= WAKE_EVERY
        const x = spot.x - spot.hx * 2, z = spot.z - spot.hz * 2
        emit(x, heightFn(x, z) + 0.15, z)
      }
      return
    }
    if (kind === 'bantha') {
      // graze: shuffle round a small loop, stopping with the head down
      const a = data.phase + (data.speed / data.radius) * (t + Math.sin(t * 0.13 + data.phase) * 5)
      const r = data.radius * (1 + 0.2 * data.wobble * Math.sin(a * 2))
      const x = data.homeX + Math.cos(a) * r, z = data.homeZ + Math.sin(a) * r
      object.position.set(x, heightFn(x, z), z)
      object.rotation.y = -a
      object.rotation.x = 0.04 + 0.04 * Math.sin(t * 0.9 + data.phase)
      return
    }
    // droids patrol a loop off their pad and go indoors in a sandstorm
    object.visible = !storm
    const a = data.phase + data.direction * (data.speed / data.radius) * t
    const x = data.homeX + Math.cos(a) * data.radius, z = data.homeZ + Math.sin(a) * data.radius
    object.position.set(x, heightFn(x, z) + (kind === 'gonk_droid' ? Math.abs(Math.sin(t * 4)) * 0.04 : 0), z)
    object.rotation.y = data.direction > 0 ? -a : Math.PI - a
    object.rotation.z = kind === 'r2d2' || kind === 'gonk_droid' ? Math.sin(t * 4 + data.phase) * 0.04 : 0
  }

  function update(tSeconds, dt = 0, camera, weatherState) {
    if (disposed) return
    const step = Math.min(0.1, Math.max(0, dt))
    const haboob = Math.min(1, Math.max(0, weatherState?.haboobIntensity ?? 0))
    const tMod = tSeconds % 3600
    awningUniforms.uTime.value = tMod
    ember.uniforms.uTime.value = tMod
    haze.uniforms.uTime.value = tMod
    awningUniforms.uWindStrength.value = 0.16 + haboob * 0.3
    cull(camera)
    for (const actor of actors) {
      place(actor, tSeconds, step, haboob > 0.55)
      if (camera && actor.object.visible !== false) {
        const far = (actor.object.position.x - camera.position.x) ** 2 + (actor.object.position.z - camera.position.z) ** 2 > ACTOR_RANGE ** 2
        actor.silhouette.visible = showSilhouettes && !far && !actor.model
        if (actor.model) actor.model.visible = !far
      }
    }
    for (const mixer of mixers) mixer.update(step)
    stepWake(step)
  }

  // a ring of dust kicked up at someone's feet (a rage taking hold): the wake's own puffs, so no new draw
  function burst(at, count = 10) {
    if (disposed || !at) return
    const [x, , z] = at
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + hash2(i, emitted, 911)
      const r = 0.35 + 0.55 * hash2(emitted, i, 913)
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r
      emit(px, heightFn(px, pz) + 0.05, pz, 0.45 + 0.25 * hash2(i, emitted, 917))
    }
  }

  function dispose() {
    if (disposed) return
    disposed = true
    for (const mixer of mixers) mixer.stopAllAction()
    for (const pending of cache.values()) pending.then(disposeGltf, () => {})
    for (const mesh of meshes) mesh.dispose()
    rockBatch.dispose()
    for (const t of ownedTextures) t.dispose()
    for (const g of geometries) g.dispose()
    const { silhouettes: worn, ...shared } = materials
    for (const m of [...Object.values(shared), ...Object.values(worn)]) m.dispose()
    group.removeFromParent()
    group.clear()
  }

  const api = {
    group,
    plan,
    rockBatch,
    materials,
    actors,
    uniforms: { awning: awningUniforms, ember: ember.uniforms, haze: haze.uniforms },
    setTextures,
    ready,
    texturesReady,
    get textures() {
      return loadedSets
    },
    failures,
    stats: { ...plan.stats, actors: actors.length, rocksInRange: rockIds.length, dustEmitted: 0, meshes: meshes.length + 1 },
    update,
    burst,
    dispose,
  }
  update(0, 0)
  return api
}
