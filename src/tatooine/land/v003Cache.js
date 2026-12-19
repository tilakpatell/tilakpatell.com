import {
  DataArrayTexture, DataTexture, NearestFilter, RedIntegerFormat, UnsignedByteType, UnsignedIntType, UnsignedShortType, Vector3,
} from 'three'
import { floor, int, ivec2, textureLoad } from 'three/tsl'
import { gutteredChannel, V003_TILE_SIZE } from './v003Tile.js'

export const V003_CACHE = Object.freeze({
  ultra: { slots: 384, uploads: 12 }, high: { slots: 384, uploads: 10 },
  mid: { slots: 256, uploads: 8 }, low: { slots: 160, uploads: 8 },
})
export const V003_SLOT_BYTES = 512 * 1024
const CONTINUOUS = ['albedo', 'masks0', 'masks1', 'weatherWear', 'horizonAO']

function setup(tex, type) {
  tex.format = RedIntegerFormat
  tex.type = type
  tex.magFilter = tex.minFilter = NearestFilter
  tex.generateMipmaps = false
  tex.needsUpdate = true
  return tex
}

function rectangularArray(width, height, layers, type) {
  const texture = setup(new DataArrayTexture(null, width, height, layers), type)
  texture.source.dataReady = false
  return texture
}

function packedContinuous(tile, address, getTile, width) {
  const packed = new Uint32Array(width ** 2 * CONTINUOUS.length)
  for (const [plane, name] of CONTINUOUS.entries()) {
    const { data } = gutteredChannel({ tile, name, ...address, getTile, interior: width - 2 })
    const rgb = name === 'albedo'
    for (let i = 0, p = 0; i < width ** 2; i++, p += rgb ? 3 : 4) {
      packed[plane * width ** 2 + i] = data[p] | (data[p + 1] << 8) | (data[p + 2] << 16) | ((rgb ? 255 : data[p + 3]) << 24)
    }
  }
  return packed
}

/** Strict LRU for cube tiles. Only touched or explicitly wanted keys survive flight churn. */
export function createV003Cache({ renderer, quality = 'high', size = V003_TILE_SIZE, slotLimit, concurrency = 4, fetchTile, onError = () => {} }) {
  const budget = V003_CACHE[quality] ?? V003_CACHE.high
  const hardwareLimit = renderer.backend?.device?.limits?.maxTextureArrayLayers
    ?? renderer.backend?.gl?.getParameter(renderer.backend.gl.MAX_ARRAY_TEXTURE_LAYERS) ?? budget.slots
  const slots = Math.min(budget.slots, slotLimit ?? Infinity)
  if (!Number.isInteger(slots) || slots < 1 || !Number.isInteger(size) || size < 2 || size > V003_TILE_SIZE) throw new RangeError('Invalid v003 cache dimensions')
  const exactWidth = size + 2
  // Share one R32UI texture for the five RGBA planes. At 256 samples, make each
  // plane 126 squared including the border to leave room for both exact planes.
  const continuousWidth = Math.min(size / 2 + 2, Math.floor(Math.sqrt((V003_SLOT_BYTES - exactWidth ** 2 * 3) / (CONTINUOUS.length * 4))))
  if (!Number.isInteger(continuousWidth)) throw new RangeError('v003 cache size must be even')
  const banks = []
  const gpu = renderer.backend?.isWebGPUBackend
  for (let offset = 0; offset < slots; offset += hardwareLimit) {
    const count = Math.min(hardwareLimit, slots - offset)
    const bank = {
      height: rectangularArray(exactWidth, exactWidth, count, UnsignedShortType),
      categoricalId: rectangularArray(exactWidth, exactWidth, count, UnsignedByteType),
      continuous: rectangularArray(continuousWidth, continuousWidth * CONTINUOUS.length, count, UnsignedIntType),
    }
    if (gpu) {
      bank.height.internalFormat = 'r16uint'
      bank.categoricalId.internalFormat = 'r8uint'
      bank.continuous.internalFormat = 'r32uint'
      // Three's WebGPU binding layout recognizes integer samplers by type.
      // The explicit GPU format still dictates the storage and copy stride.
      bank.height.type = bank.categoricalId.type = UnsignedIntType
    }
    banks.push(bank)
  }
  const textures = banks[0]
  const bytesPerSlot = exactWidth ** 2 * 3 + continuousWidth ** 2 * CONTINUOUS.length * 4
  const resident = new Map(), pending = new Map(), ready = new Map()
  const free = Array.from({ length: slots }, (_, i) => slots - i - 1)
  const destination = new Vector3()
  let disposed = false, initialized = false, lastUploads = 0, evictions = 0, aborted = 0

  function touch(key) {
    if (!resident.has(key)) return -1
    const slot = resident.get(key)
    resident.delete(key)
    resident.set(key, slot)
    return slot
  }

  function queue(key, tile, address = { level: 0, face: 0, row: 0, column: 0 }, getTile, refresh = false) {
    if (disposed || resident.has(key) !== refresh) return
    if (tile.size !== size) throw new RangeError('v003 tile does not match cache dimensions')
    if (refresh && ready.size >= slots && !ready.has(key)) return
    if (ready.size >= slots && !ready.has(key)) ready.delete(ready.keys().next().value)
    ready.set(key, { tile, address, getTile, refresh })
  }

  function copy(dst, data, width, height) {
    const src = setup(new DataTexture(data, width, height), dst.type)
    src.internalFormat = dst.internalFormat
    try {
      renderer.copyTextureToTexture(src, dst, null, destination)
    } finally {
      src.dispose()
    }
  }

  function uploadFrame(maximum = budget.uploads) {
    lastUploads = 0
    if (disposed || !ready.size || maximum <= 0) return 0
    if (!initialized) {
      for (const bank of banks) for (const texture of Object.values(bank)) renderer.initTexture(texture)
      initialized = true
    }
    for (const [key, { tile, address, getTile, refresh }] of ready) {
      if (lastUploads >= Math.min(maximum, budget.uploads)) break
      ready.delete(key)
      const previous = resident.get(key)
      if (refresh !== (previous !== undefined)) continue
      if (!refresh && !free.length) {
        const oldest = resident.keys().next().value
        free.push(resident.get(oldest))
        resident.delete(oldest)
        evictions++
      }
      const slot = refresh ? previous : free.pop()
      destination.set(0, 0, slot % hardwareLimit)
      const bank = banks[Math.floor(slot / hardwareLimit)]
      try {
        for (const name of ['height', 'categoricalId']) {
          const { data, width } = gutteredChannel({ tile, name, ...address, getTile })
          copy(bank[name], data, width, width)
        }
        copy(bank.continuous, packedContinuous(tile, address, getTile, continuousWidth), continuousWidth, continuousWidth * CONTINUOUS.length)
        resident.set(key, slot)
      } catch (error) {
        if (!refresh) free.push(slot)
        onError(error, key)
      }
      lastUploads++
    }
    return lastUploads
  }

  /** Input is the current view's ordered list of { key, level, face, row, column }. */
  function request(wanted) {
    if (disposed || !fetchTile) return
    const keys = new Set(wanted.map(({ key }) => key))
    for (const [key, job] of pending) {
      if (keys.has(key)) continue
      pending.delete(key)
      job.abort()
      aborted++
    }
    for (const key of ready.keys()) if (!keys.has(key)) ready.delete(key)
    for (const item of wanted) {
      const { key } = item
      if (touch(key) >= 0 || ready.has(key) || pending.has(key) || pending.size >= concurrency) continue
      const job = new AbortController()
      pending.set(key, job)
      Promise.resolve()
        .then(() => fetchTile(item, job.signal))
        .then((tile) => {
          if (tile && !job.signal.aborted) queue(key, tile, item)
        })
        .catch((error) => { if (!job.signal.aborted) onError(error, key) })
        .finally(() => { if (pending.get(key) === job) pending.delete(key) })
    }
  }

  return {
    textures, banks, slots, size, continuousWidth, bytesPerSlot, request, queue, uploadFrame,
    layerOf: touch,
    get stats() {
      return { slots, bytes: slots * bytesPerSlot, resident: resident.size, waiting: ready.size, pending: pending.size, uploads: lastUploads, evictions, aborted }
    },
    dispose() {
      disposed = true
      for (const job of pending.values()) job.abort()
      pending.clear()
      ready.clear()
      resident.clear()
      for (const bank of banks) for (const texture of Object.values(bank)) texture.dispose()
    },
  }
}

/** UV covers the interior of a cube tile. Integer loads never sample a neighbor ID. */
export function categoricalTileNode(cache, uv, layer, bank = 0) {
  const pixel = floor(uv.clamp(0, 1).mul(cache.size)).min(cache.size - 1).add(1)
  const raw = textureLoad(cache.banks[bank].categoricalId, ivec2(int(pixel.x), int(pixel.y))).depth(layer).x
  return { raw, areaId: raw.shiftRight(4), physicsId: raw.bitAnd(15) }
}
