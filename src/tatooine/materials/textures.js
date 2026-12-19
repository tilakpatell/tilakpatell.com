// The surface sets on the GPU: the web export's KTX2 files
// (scripts/tatooine/port/surfaces/convert.mjs: colour with height in alpha,
// normal, ARM; UASTC and ETC1S) transcoded to the chip's own compressed
// format, and for the land put together as three compressed texture arrays,
// one layer a set, so the ground reads any set through three samplers.
// The town's sets stay single textures for the model material.

import * as THREE from 'three'
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import { TextureNode } from 'three/webgpu'
import { Fn, If, nodeObject, texture, uniform, vec4 } from 'three/tsl'
import { arrayMipmaps, layerStats, qualitySize } from './sets.js'

let loader = null

/** The one KTX2 loader, its formats read from `renderer` (initialised). */
export function ktx2For(renderer) {
  if (!loader) {
    loader = new KTX2Loader()
    loader.setWorkerLimit(Math.max(1, Math.min(4, (globalThis.navigator?.hardwareConcurrency ?? 2) - 1)))
    loader.detectSupport(renderer)
  }
  return loader
}

const MAPS = ['colorh', 'normal', 'arm']

export function setupTexture(t, map, maxAnisotropy = 16) {
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.anisotropy = Math.max(1, Math.min(16, maxAnisotropy))
  t.generateMipmaps = false
  t.colorSpace = map === 'colorh' ? THREE.SRGBColorSpace : THREE.NoColorSpace
  t.needsUpdate = true
  return t
}

export const LAND_BOOT_LIMIT = 24_000_000
export const LAND_BOOT_SETS = Object.freeze(['sand', 'ripples', 'gravel', 'hardpan', 'outcrop', 'saltcrust'])
const AREA_SETS = [null, 'ripples', 'gravel', 'outcrop', 'saltcrust', 'hardpan', 'outcrop', 'sand']
const BOOT_PROXIES = {
  lag: 'sand', pavement: 'gravel', rubble: 'gravel', mudstone: 'outcrop',
  bedded: 'outcrop', sandstone: 'outcrop', softrock: 'outcrop', badlands: 'outcrop', saltmargin: 'saltcrust',
}
const shaderSamples = new WeakMap()

// Ground's hex taps can keep using texture(...).depth(layer).grad(dx, dy).
// Both samplers have stable bindings while the promoted compressed mips change.
class LandTextureNode extends TextureNode {
  setup(builder) {
    const state = shaderSamples.get(this.value)
    if (!state || !this.depthNode) return super.setup(builder)
    const read = (source, depth = null) => {
      let sample = texture(source, this.uvNode, this.levelNode, this.biasNode)
      if (depth) sample = sample.depth(depth)
      if (this.gradNode) sample = sample.grad(...this.gradNode)
      return sample
    }
    return Fn(() => {
      const result = vec4().toVar()
      If(this.depthNode.equal(state.layer), () => {
        result.assign(read(state.promoted))
      }).Else(() => {
        result.assign(read(this.value, this.depthNode))
      })
      return result
    })()
  }

  generate(builder, output) {
    const { outputNode } = builder.getNodeProperties(this)
    return outputNode ? outputNode.build(builder, output) : super.generate(builder, output)
  }
}

function bootPlan(index, layers, { allSets = false, bootSize = '1k' } = {}) {
  if (allSets) return [...layers]
  const available = Object.keys(index?.sets ?? {})
  const sources = LAND_BOOT_SETS.filter((set) => layers.includes(set) || available.includes(set))
  for (const set of layers) {
    if (sources.length === LAND_BOOT_SETS.length) break
    if (!sources.includes(set)) sources.push(set)
  }
  const fileBytes = sources.flatMap((set) => MAPS.map((map) => index?.sets?.[set]?.files?.[`${map}.${bootSize}`]?.bytes ?? 0))
  if (fileBytes.reduce((total, bytes) => total + bytes, 0) > LAND_BOOT_LIMIT) throw new Error('Land textures exceed the 24 MB boot budget')
  return sources
}

/**
 * Stage A loads the land compressed texture arrays. Default keeps the 24 MB boot budget with six 1K sets;
 * desktop Ultra (`allSets: true, bootSize: '2k'`) loads all 15 layers natively at 2K (~240 MB BC7 VRAM) with zero proxy collapse.
 * Stage B still promotes the nearest biome to 4K on Ultra.
 */
export async function loadLandArrays({ renderer, base, index, layers, quality = 'high', allSets = false, bootSize = '1k', fetcher = globalThis.fetch, ktx2 = ktx2For(renderer) }) {
  if (!layers.length) throw new Error('No land surface layers are exported')
  const maxAniso = Math.min(16, renderer?.capabilities?.getMaxAnisotropy?.() ?? renderer?.backend?.getMaxAnisotropy?.() ?? 16)
  const sources = bootPlan(index, layers, { allSets, bootSize })
  const controller = new AbortController()
  let bootBytes = 0
  async function readMap(set, map, size, signal, boot = false) {
    const url = `${base}/${set}/${map}.${size}.ktx2`
    const response = await fetcher(url, { signal })
    if (!response.ok) throw new Error(`Land texture ${url}: ${response.status}`)
    const bytes = await response.arrayBuffer()
    if (boot) {
      bootBytes += bytes.byteLength
      if (!allSets && bootBytes > LAND_BOOT_LIMIT) throw new Error('Land textures exceed the 24 MB boot budget')
    }
    signal.throwIfAborted()
    const result = await new Promise((resolve, reject) => ktx2.parse(bytes, resolve, reject))
    if (signal.aborted) {
      result.dispose()
      signal.throwIfAborted()
    }
    return setupTexture(result, map, maxAniso)
  }
  async function loadMaps(set, size, signal, boot) {
    const parts = await Promise.allSettled(MAPS.map((map) => readMap(set, map, size, signal, boot)))
    const rejected = parts.find(({ status }) => status === 'rejected')
    if (rejected) {
      for (const part of parts) part.value?.dispose()
      throw rejected.reason
    }
    return Object.fromEntries(MAPS.map((map, i) => [map, parts[i].value]))
  }
  const boot = await Promise.allSettled(sources.map((set) => loadMaps(set, bootSize, controller.signal, true)))
  const disposeMaps = (maps) => { if (maps) for (const tex of Object.values(maps)) tex.dispose() }
  const failed = boot.find(({ status }) => status === 'rejected')
  if (failed) {
    for (const part of boot) disposeMaps(part.value)
    throw failed.reason
  }
  const bootSets = new Map(sources.map((set, i) => [set, boot[i].value]))
  const textures = {}, sampleTextures = {}, overlays = {}
  const activeLayer = uniform(-1, 'int')
  for (const map of MAPS) {
    const first = boot[0].value[map]
    const parts = layers.map((set) => (bootSets.get(set) ?? bootSets.get(BOOT_PROXIES[set]) ?? boot[0].value)[map])
    const mipmaps = arrayMipmaps(parts.map((part) => part.mipmaps))
    const arr = new THREE.CompressedArrayTexture(mipmaps, first.image.width, first.image.height, layers.length, first.format, first.type)
    textures[map] = setupTexture(arr, map, maxAniso)
    overlays[map] = texture(first)
    shaderSamples.set(arr, { layer: activeLayer, promoted: overlays[map] })
    sampleTextures[map] = nodeObject(new LandTextureNode(arr))
  }
  for (const parts of [...bootSets.values()].slice(1)) disposeMaps(parts)

  let requested = null, active = null, promoted = null, disposed = false
  const telemetry = { bootBytes, active: null, loading: null, error: null }
  function upgradeLandLayer(set) {
    if (disposed || !layers.includes(set) || qualitySize(quality) === '1k') return Promise.resolve(null)
    if (requested?.set === set) return requested.promise
    requested?.controller.abort()
    const job = { set, controller: new AbortController() }
    requested = job
    telemetry.loading = set
    telemetry.error = null
    const sizes = qualitySize(quality) === '4k' ? (bootSize === '2k' ? ['4k'] : ['2k', '4k']) : (bootSize === '2k' ? [] : ['2k'])
    job.promise = (async () => {
      for (const size of sizes) {
        if (active?.set === set && active.size === size) continue
        const maps = await loadMaps(set, size, job.controller.signal, false)
        if (job.controller.signal.aborted) {
          disposeMaps(maps)
          return null
        }
        disposeMaps(promoted)
        promoted = maps
        for (const map of MAPS) overlays[map].value = maps[map]
        activeLayer.value = layers.indexOf(set)
        active = { set, size }
        const upgradedBytes = Object.values(maps).flatMap((map) => map.mipmaps).reduce((sum, mip) => sum + mip.data.byteLength, 0)
        telemetry.active = { ...active, bytes: upgradedBytes }
      }
      return telemetry.active
    })().catch((error) => {
      if (!job.controller.signal.aborted) {
        telemetry.error = error.message
        if (requested === job) requested = null
      }
      return null
    }).finally(() => {
      if (requested === job || !requested) telemetry.loading = null
    })
    return job.promise
  }

  function streamActiveBiomeMips(areas) {
    const closest = areas.filter(({ areaId, distanceM }) => layers.includes(AREA_SETS[areaId]) && distanceM >= 0 && distanceM <= 5000)
      .sort((a, b) => a.distanceM - b.distanceM)[0]
    if (closest) return upgradeLandLayer(AREA_SETS[closest.areaId])
    requested?.controller.abort()
    requested = null
    active = null
    telemetry.active = null
    telemetry.loading = null
    activeLayer.value = -1
    for (const map of MAPS) overlays[map].value = boot[0].value[map]
    disposeMaps(promoted)
    promoted = null
    return Promise.resolve(null)
  }

  return {
    textures, sampleTextures, layers, size: bootSize, stats: layerStats(index, layers),
    telemetry, upgradeLandLayer, streamActiveBiomeMips,
    dispose() {
      disposed = true
      controller.abort()
      requested?.controller.abort()
      disposeMaps(textures)
      disposeMaps(boot[0].value)
      disposeMaps(promoted)
    },
  }
}

/** One set's three maps as single textures (the town's sets on models). */
export async function loadSet({ renderer, base, set, quality = 'high' }) {
  const ktx2 = ktx2For(renderer)
  const size = qualitySize(quality)
  const out = {}
  await Promise.all(MAPS.map(async (map) => (out[map] = setupTexture(await ktx2.loadAsync(`${base}/${set}/${map}.${size}.ktx2`), map))))
  return out
}

/**
 * The binding's rock column and laminae (float32 RGBA a texel, `n` texels) as
 * textures read texel by texel (ground.js interpolates the column itself), in
 * rows of COLUMN_ROW: the column is longer than a texture may be wide.
 */
export const COLUMN_ROW = 2048
export function columnTextures(column, laminae) {
  const n = column.length / 4
  const rows = Math.ceil(n / COLUMN_ROW)
  const pack = (src) => {
    const data = new Float32Array(COLUMN_ROW * rows * 4)
    data.set(src)
    const t = new THREE.DataTexture(data, COLUMN_ROW, rows, THREE.RGBAFormat, THREE.FloatType)
    t.magFilter = t.minFilter = THREE.NearestFilter
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
    t.generateMipmaps = false
    t.needsUpdate = true
    return t
  }
  return { column: pack(column), laminae: pack(laminae), texels: n }
}
