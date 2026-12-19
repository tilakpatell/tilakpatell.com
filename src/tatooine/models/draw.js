// Everything that stands on the land, drawn in real time: the Houdini
// world's placements (web/models/<version>/, scripts/tatooine/port/models/)
// streamed a 512 m cell at a time, each model instanced once per cut, the cut
// picked per instance by its error on screen (lod.js) with a dithered
// cross-fade, scatter thinned with distance, each instance dropped onto the
// curved land.
//
//   createModels({ scene, renderer, base, quality, material, origin, radius })
//     -> { ready, update(camera, viewHeight), stats(), dispose(), index }
//
// `base` is the URL of web/models/<version>/ (from source.js: url('models', '')).
// `material(gltfMaterial, { key, cut })` turns a glTF material into the node
// material drawn (site-materials' modelMaterial; until it lands, a
// MeshStandardNodeMaterial with the glTF's own maps). The fade is added to
// whatever it returns. `origin()` gives the camera-relative origin the scene
// is drawn about (site-light's); instance matrices are written relative to it.

import * as THREE from 'three/webgpu'
import { attribute, float, hash, screenCoordinate, select } from 'three/tsl'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { composeInto, readRecord } from './pack.js'
import { fadeAt, keepFraction, landmarkLodRanges, lodRanges, ULTRA_LOD_CONFIG } from './lod.js'
import { planesToWorld } from './collide.js'

const R_PLANET = 5232500

// how fine each quality draws: pixels of error a cut may show, pixels a whole model must cover to be drawn,
// and how far scatter (stones, shrubs, talus) reaches before thinning out.
// Ultra pulls directly from centralized ULTRA_LOD_CONFIG (RTX 5090 Ultra AAA bar).
export const QUALITY = {
  ultra: {
    pixels: ULTRA_LOD_CONFIG.pixels,
    cull: ULTRA_LOD_CONFIG.cull,
    scatterNear: ULTRA_LOD_CONFIG.scatterNear,
    scatterFar: ULTRA_LOD_CONFIG.scatterFar,
    fadeBand: ULTRA_LOD_CONFIG.fadeBand,
  },
  high: { pixels: 1.5, cull: 2, scatterNear: 90, scatterFar: 450, fadeBand: 0.1 },
  mid: { pixels: 2.5, cull: 3, scatterNear: 60, scatterFar: 300, fadeBand: 0.1 },
  low: { pixels: 4, cull: 4, scatterNear: 40, scatterFar: 200, fadeBand: 0.1 },
}

const SCATTER = /^(models\/(sandstone|cap|talus|boulder|namaqualand|brush|scrub|tuft|litter|marl|shale)|region\/plants)/
export const LANDMARK_PATTERN = /(homestead|anakin_home|jabba|palace|sandcrawler|sarlacc|krayt|tusktent|tuskshelter|wreckhull|podengine|imperial_atst|imperial_lambda|imperial_tie|sailbarge|khetanna|skiff|cantina|dockingbay|eisleytower|eisleydome|vaporator)/i
const BLOCK = 64 // sub-blocks a cell's instances are sorted into, for culling

// a material's fade: an instance's `fade` a >= 0 keeps pixels whose screen hash is >= a (fading out),
// a < 0 keeps those < -a (fading in), so two cuts in a cross-fade share every pixel between them
function withFade(material) {
  const a = attribute('fade', 'float')
  const h = hash(screenCoordinate.xy.floor())
  const keep = select(a.greaterThanEqual(float(0)), h.greaterThanEqual(a), h.lessThan(a.negate()))
  material.maskNode = material.maskNode ? material.maskNode.and(keep) : keep
  return material
}

export function defaultMaterial(src) {
  const m = new THREE.MeshStandardNodeMaterial()
  for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap']) if (src[k]) m[k] = src[k]
  m.color.copy(src.color)
  m.roughness = src.roughness
  m.metalness = src.metalness
  if (src.normalScale) m.normalScale.copy(src.normalScale)
  m.emissive.copy(src.emissive ?? new THREE.Color(0))
  m.side = src.side
  m.transparent = false
  m.alphaTest = src.alphaTest
  m.vertexColors = src.vertexColors
  m.name = src.name
  return m
}

function sphereOutside(frustum, x, y, z, r) {
  for (const p of frustum.planes) if (p.normal.x * x + p.normal.y * y + p.normal.z * z + p.constant < -r) return true
  return false
}

export function createModels({
  scene, renderer, base, quality = 'high', material = defaultMaterial,
  origin = () => [0, 0, 0], radius = R_PLANET, castShadow = true,
  groundHeight = null, groundSink = 0.04, maxFloatGapM = 0.08,
}) {
  const q = QUALITY[quality] ?? QUALITY.high
  const isUltra = quality === 'ultra'
  const root = base.replace(/\/?$/, '/')
  const group = new THREE.Group()
  group.name = 'tatooine-models'
  scene.add(group)

  const ktx2 = new KTX2Loader()
  // (the renderer is initialised before the models are made)
  const ktxReady = Promise.resolve(ktx2.detectSupport(renderer))
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(ktx2)

  const models = new Map() // key -> model
  const cells = new Map() // cellKey -> cell
  const materials = new Map() // sig -> node material
  const groundingAudit = { totalChecked: 0, snapped: 0, worstFloatFixedM: 0 }
  let index = null
  let viewKey = ''

  const ready = (async () => {
    await ktxReady
    index = await (await fetch(`${root}index.json`)).json()
    for (const [key, info] of Object.entries(index.models)) {
      models.set(key, {
        key,
        info,
        scatter: SCATTER.test(key),
        landmark: LANDMARK_PATTERN.test(key),
        cuts: info.cuts.map(() => ({ state: 'none', parts: null, meshes: [], cap: 0, n: 0 })),
        ranges: null,
        maxScale: 1,
      })
    }
    return index
  })()

  function loadCut(model, i) {
    const cut = model.cuts[i]
    if (cut.state !== 'none') return
    cut.state = 'loading'
    loader.loadAsync(root + model.info.cuts[i].file).then((gltf) => {
      const parts = []
      gltf.scene.updateMatrixWorld(true)
      gltf.scene.traverse((o) => {
        if (!o.isMesh) return
        const g = o.geometry.clone()
        g.applyMatrix4(o.matrixWorld)
        const src = o.material
        const sig = src.userData?.sig ?? src.uuid
        let m = materials.get(sig)
        if (!m) {
          m = withFade(material(src, { key: model.key, cut: i }))
          materials.set(sig, m)
        }
        parts.push({ geometry: g, material: m })
      })
      cut.parts = parts
      cut.state = 'ready'
      viewKey = '' // reselect with the new cut
    }).catch((e) => {
      cut.state = 'failed'
      console.warn(`tatooine models: ${model.key} cut ${i}: ${e.message ?? e}`)
    })
  }

  function ensureCapacity(model, i, n) {
    const cut = model.cuts[i]
    if (cut.cap >= n && cut.meshes.length) return cut
    const cap = Math.max(16, 2 ** Math.ceil(Math.log2(Math.max(n, 1))))
    for (const m of cut.meshes) {
      group.remove(m)
      m.geometry.dispose()
    }
    const matrices = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16)
    matrices.setUsage(THREE.DynamicDrawUsage)
    const fade = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1)
    fade.setUsage(THREE.DynamicDrawUsage)
    cut.meshes = cut.parts.map(({ geometry, material: m }) => {
      const g = geometry.clone()
      g.setAttribute('fade', fade)
      const mesh = new THREE.InstancedMesh(g, m, cap)
      mesh.instanceMatrix = matrices
      mesh.frustumCulled = false
      mesh.castShadow = castShadow && !model.scatter
      mesh.receiveShadow = true
      mesh.name = `${model.key}#${i}`
      group.add(mesh)
      return mesh
    })
    cut.matrices = matrices
    cut.fade = fade
    cut.cap = cap
    return cut
  }

  // ---- cells ----

  function loadCell(key) {
    const row = index.cells[key]
    const cell = { key, state: 'loading', sections: [] }
    cells.set(key, cell)
    fetch(root + row.file).then((r) => r.arrayBuffer()).then((buf) => {
      const view = new DataView(buf)
      const rec = { p: [0, 0, 0], q: [0, 0, 0, 1], s: [1, 1, 1], seed: 0 }
      for (const [mkey, start, count] of row.models) {
        const model = models.get(mkey)
        if (!model) continue
        // decode once, sorted into 64 m sub-blocks so a block out of view or out of reach costs one test
        const mats = new Float32Array(count * 16)
        const pos = new Float32Array(count * 3)
        const scale = new Float32Array(count)
        const rand = new Float32Array(count)
        const blockOf = new Int32Array(count)
        for (let i = 0; i < count; i++) {
          readRecord(view, start + i, rec)
          // Anti-float runtime grounding: fixes floating Houdini cell placements (e.g. bf_vaporator_01)
          if (typeof groundHeight === 'function') {
            const gy = groundHeight(rec.p[0], rec.p[2])
            if (Number.isFinite(gy)) {
              groundingAudit.totalChecked++
              const gap = rec.p[1] - gy
              if (gap > maxFloatGapM || gap < -2.5) {
                groundingAudit.snapped++
                groundingAudit.worstFloatFixedM = Math.max(groundingAudit.worstFloatFixedM, Math.abs(gap))
                rec.p[1] = gy - groundSink
              }
            }
          }
          composeInto(mats, i * 16, rec)
          pos.set(rec.p, i * 3)
          scale[i] = Math.max(Math.abs(rec.s[0]), Math.abs(rec.s[1]), Math.abs(rec.s[2]))
          rand[i] = ((Math.imul(rec.seed ^ 0x9e3779b9, 0x85ebca6b) >>> 0) % 65536) / 65536
          blockOf[i] = (Math.floor(rec.p[0] / BLOCK) & 0xffff) * 65536 + (Math.floor(rec.p[2] / BLOCK) & 0xffff)
          model.maxScale = Math.max(model.maxScale, scale[i])
        }
        const order = Array.from({ length: count }, (_, i) => i).sort((a, b) => blockOf[a] - blockOf[b] || rand[a] - rand[b])
        const sorted = { mats: new Float32Array(count * 16), pos: new Float32Array(count * 3), scale: new Float32Array(count), rand: new Float32Array(count) }
        order.forEach((j, i) => {
          sorted.mats.set(mats.subarray(j * 16, j * 16 + 16), i * 16)
          sorted.pos.set(pos.subarray(j * 3, j * 3 + 3), i * 3)
          sorted.scale[i] = scale[j]
          sorted.rand[i] = rand[j]
        })
        const blocks = []
        for (let i = 0; i < count;) {
          const b = blockOf[order[i]]
          let j = i
          let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], smax = 0
          while (j < count && blockOf[order[j]] === b) {
            for (let k = 0; k < 3; k++) {
              lo[k] = Math.min(lo[k], sorted.pos[j * 3 + k])
              hi[k] = Math.max(hi[k], sorted.pos[j * 3 + k])
            }
            smax = Math.max(smax, sorted.scale[j])
            j++
          }
          const r = model.info.radius * smax
          blocks.push({ start: i, end: j, c: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2], r: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 + r })
          i = j
        }
        cell.sections.push({ model, count, blocks, ...sorted })
      }
      cell.state = 'ready'
      viewKey = ''
    }).catch((e) => {
      cell.state = 'failed'
      console.warn(`tatooine models: cell ${key}: ${e.message ?? e}`)
    })
  }

  // ---- each frame ----

  const frustum = new THREE.Frustum()
  const pv = new THREE.Matrix4()
  const counts = new Map() // cut -> n
  let lastStats = { instances: 0, draws: 0, triangles: 0, cells: 0 }
  let reach = 0

  function rangesFor(model, fovY, height) {
    const errors = model.info.cuts.map((c) => c.error)
    if (isUltra && model.landmark) {
      return landmarkLodRanges({ errors, radius: model.info.radius, fovY, height, config: ULTRA_LOD_CONFIG })
    }
    return lodRanges({ errors, radius: model.info.radius, fovY, height, pixels: q.pixels, cull: q.cull })
  }

  function update(camera, height = renderer.domElement?.height ?? 1080) {
    if (!index) return
    const fovY = THREE.MathUtils.degToRad(camera.fov)
    // the camera in the stage frame (the scene is drawn about origin())
    const [ox, oy, oz] = origin()
    const cam = camera.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(ox, oy, oz))
    const key = `${cam.x.toFixed(1)},${cam.y.toFixed(1)},${cam.z.toFixed(1)},${camera.quaternion.toArray().map((v) => v.toFixed(4))},${height},${camera.fov},${ox},${oz}`
    if (key === viewKey) return
    viewKey = key
    camera.updateMatrixWorld()
    // the frustum in the stage frame: the camera's view moved back by the origin
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(new THREE.Matrix4().makeTranslation(-ox, -oy, -oz))
    frustum.setFromProjectionMatrix(pv)

    // each model's ranges at scale 1 for this view; the furthest any model reaches sets which cells stream
    reach = 0
    for (const m of models.values()) {
      m.ranges = rangesFor(m, fovY, height)
      const far = m.ranges.at(-1) * m.maxScale
      m.reach = m.scatter ? Math.min(far, q.scatterFar) : far
      reach = Math.max(reach, m.reach)
    }
    // stream cells in reach (and let go of those well past it)
    const size = index.cell
    const r = Math.min(reach, 40000)
    const c0 = Math.floor((cam.x - r) / size), c1 = Math.floor((cam.x + r) / size)
    const d0 = Math.floor((cam.z - r) / size), d1 = Math.floor((cam.z + r) / size)
    for (let cx = c0; cx <= c1; cx++) for (let cz = d0; cz <= d1; cz++) {
      const k = `${cx},${cz}`
      if (!index.cells[k] || cells.has(k)) continue
      const dx = Math.max(0, Math.abs(cam.x - (cx + 0.5) * size) - size / 2)
      const dz = Math.max(0, Math.abs(cam.z - (cz + 0.5) * size) - size / 2)
      const dCell = Math.hypot(dx, dz)
      // only cells some model in them can be seen from
      const far = Math.max(...index.cells[k].models.map(([mk]) => models.get(mk)?.reach ?? 0))
      if (dCell < far) loadCell(k)
    }
    for (const k of cells.keys()) {
      const [cx, cz] = k.split(',').map(Number)
      const dx = Math.max(0, Math.abs(cam.x - (cx + 0.5) * size) - size / 2)
      const dz = Math.max(0, Math.abs(cam.z - (cz + 0.5) * size) - size / 2)
      if (Math.hypot(dx, dz) > r * 1.5 + size) cells.delete(k)
    }

    // select: every instance in a ready cell, in view and in reach, into its cut (two cuts while it fades)
    counts.clear()
    const lists = new Map() // cut -> { model, i, items: [] }
    const push = (model, i, mats, at, fade, px, py, pz) => {
      let cut = model.cuts[i]
      if (cut.state !== 'ready') {
        loadCut(model, i)
        // until the cut is in, the nearest cut that is
        let best = -1
        for (let k = 0; k < model.cuts.length; k++) if (model.cuts[k].state === 'ready' && (best < 0 || Math.abs(k - i) < Math.abs(best - i))) best = k
        if (best < 0) return
        cut = model.cuts[best]
        fade = 0
      }
      let l = lists.get(cut)
      if (!l) lists.set(cut, (l = { model, cut, items: [] }))
      l.items.push(mats, at, fade, px, py, pz)
    }
    let instances = 0
    for (const cell of cells.values()) {
      if (cell.state !== 'ready') continue
      for (const s of cell.sections) {
        const model = s.model
        const ranges = model.ranges
        if (!ranges) continue
        for (const b of s.blocks) {
          const dc = Math.hypot(b.c[0] - cam.x, b.c[1] - cam.y, b.c[2] - cam.z) - b.r
          if (dc > model.reach) continue
          if (sphereOutside(frustum, b.c[0], b.c[1], b.c[2], b.r)) continue
          for (let j = b.start; j < b.end; j++) {
            const px = s.pos[j * 3], py = s.pos[j * 3 + 1], pz = s.pos[j * 3 + 2]
            const sc = s.scale[j]
            const rr = model.info.radius * sc
            const d = Math.hypot(px - cam.x, py - cam.y, pz - cam.z)
            if (d - rr > model.reach) continue
            if (model.scatter) {
              const keep = keepFraction(d, { near: q.scatterNear, far: q.scatterFar })
              if (s.rand[j] >= keep) continue
            }
            if (sphereOutside(frustum, px, py, pz, rr)) continue
            const ds = d / sc
            let i = 0
            while (i < ranges.length && ds >= ranges[i]) i++
            if (i >= ranges.length) continue
            const f = fadeAt(ranges, i, ds, q.fadeBand ?? 0.1)
            instances++
            if (f > 0 && i + 1 < ranges.length) {
              push(model, i, s.mats, j * 16, f, px, py, pz)
              push(model, i + 1, s.mats, j * 16, -f, px, py, pz)
            } else {
              push(model, i, s.mats, j * 16, i + 1 >= ranges.length ? f : 0, px, py, pz)
            }
          }
        }
      }
    }

    // write the lists into the instanced meshes, relative to the origin and dropped onto the curved land
    const seen = new Set()
    let draws = 0, triangles = 0
    const byModel = new Map()
    for (const l of lists.values()) {
      const n = l.items.length / 6
      const cut = ensureCapacity(l.model, l.model.cuts.indexOf(l.cut), n)
      const arr = cut.matrices.array
      const fa = cut.fade.array
      for (let k = 0; k < n; k++) {
        const mats = l.items[k * 6], at = l.items[k * 6 + 1]
        arr.set(mats.subarray(at, at + 16), k * 16)
        const dx = l.items[k * 6 + 3] - cam.x, dz = l.items[k * 6 + 5] - cam.z
        arr[k * 16 + 12] -= ox
        arr[k * 16 + 13] -= oy + (dx * dx + dz * dz) / (2 * radius)
        arr[k * 16 + 14] -= oz
        fa[k] = l.items[k * 6 + 2]
      }
      cut.matrices.needsUpdate = true
      cut.fade.needsUpdate = true
      for (const m of cut.meshes) {
        m.count = n
        m.visible = n > 0
        draws++
        const t = ((m.geometry.index?.count ?? 0) / 3) * n
        triangles += t
        byModel.set(l.model.key, (byModel.get(l.model.key) ?? 0) + t)
      }
      seen.add(cut)
    }
    for (const m of models.values()) for (const c of m.cuts) if (!seen.has(c)) for (const mesh of c.meshes) {
      mesh.count = 0
      mesh.visible = false
    }
    lastStats = {
      instances, draws, triangles,
      top: [...byModel].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, t]) => [k, Math.round(t / 1e3) + 'k']),
      cells: [...cells.values()].filter((c) => c.state === 'ready').length,
      loadingCells: [...cells.values()].filter((c) => c.state === 'loading').length,
      groundingAudit: { ...groundingAudit },
    }
  }

  // the walker's shapes within `r` of x, z, in the stage frame (collide.js pushOut takes them)
  const hullCache = new Map() // section, instance -> world planes
  function collidersNear(x, z, r = 6) {
    const out = []
    for (const cell of cells.values()) {
      if (cell.state !== 'ready') continue
      for (const s of cell.sections) {
        const info = s.model.info
        if (info.colliders) {
          for (const planes of info.colliders) out.push(planes)
          continue
        }
        if (!info.collider) continue
        for (const b of s.blocks) {
          if (Math.hypot(b.c[0] - x, b.c[2] - z) > b.r + r) continue
          for (let j = b.start; j < b.end; j++) {
            const reach = info.radius * s.scale[j] + r
            if (Math.abs(s.pos[j * 3] - x) > reach || Math.abs(s.pos[j * 3 + 2] - z) > reach) continue
            let hulls = hullCache.get(s)?.get(j)
            if (!hulls) {
              const e = s.mats.subarray(j * 16, j * 16 + 16)
              hulls = info.collider.hulls.map((h) => planesToWorld(h, e))
              if (!hullCache.has(s)) hullCache.set(s, new Map())
              hullCache.get(s).set(j, hulls)
            }
            out.push(...hulls)
          }
        }
      }
    }
    return out
  }

  function pending() {
    let n = 0
    for (const c of cells.values()) if (c.state === 'loading') n++
    for (const m of models.values()) for (const c of m.cuts) if (c.state === 'loading') n++
    return n
  }

  function dispose() {
    scene.remove(group)
    for (const m of models.values()) for (const c of m.cuts) for (const mesh of c.meshes) mesh.geometry.dispose()
    for (const m of materials.values()) m.dispose()
    ktx2.dispose()
  }

  return {
    ready,
    group,
    update,
    pending,
    collidersNear,
    stats: () => lastStats,
    get index() { return index },
    dispose,
  }
}
