import { describe, expect, it, vi } from 'vitest'
import { NearestFilter, RedIntegerFormat } from 'three'
import { cubeTexel } from './planetFootprint.js'
import { createV003Cache, V003_SLOT_BYTES } from './v003Cache.js'
import {
  gutteredChannel, nearestCategoricalId, packCategoricalId, parseV003Tile, T3TILE_FLAGS, T3TILE_MAGIC, t3tileFlags, t3tileLayout,
} from './v003Tile.js'

function fixture(size, id = 0x31) {
  const layout = t3tileLayout(size)
  const length = layout.reduce((count, layer) => count + layer.bytes, 0)
  const payload = new Uint8Array(12 + length)
  const header = new DataView(payload.buffer)
  header.setUint32(0, T3TILE_MAGIC, true)
  payload[4] = 3
  header.setUint16(6, size, true)
  header.setUint32(8, length, true)
  let offset = 12
  for (const { name, bytes } of layout) {
    if (name === 'categoricalId') payload.fill(id, offset, offset + bytes)
    if (name === 'height') header.setUint16(offset, 502, true)
    offset += bytes
  }
  return payload
}

// a version 4 tile: the same eight planes, then the optional ones its flags name, filled with `fill`
function fixtureV4(size, optional, fill = { wind: [131, 120, 0, 255], wear: [40, 90, 12, 7] }) {
  const layout = t3tileLayout(size, optional)
  const length = layout.reduce((count, layer) => count + layer.bytes, 0)
  const payload = new Uint8Array(16 + length)
  const header = new DataView(payload.buffer)
  header.setUint32(0, T3TILE_MAGIC, true)
  payload[4] = 4
  header.setUint16(6, size, true)
  header.setUint32(8, length, true)
  payload[12] = t3tileFlags(optional)
  let offset = 16
  for (const { name, bytes } of layout) {
    if (name === 'categoricalId') payload.fill(0x31, offset, offset + bytes)
    if (name === 'height') header.setUint16(offset, 502, true)
    if (fill[name]) for (let p = 0; p < bytes; p += 4) payload.set(fill[name], offset + p)
    offset += bytes
  }
  return payload
}

const renderer = (max = 256) => ({
  backend: { isWebGPUBackend: true, device: { limits: { maxTextureArrayLayers: max } } },
  initTexture: vi.fn(), copyTextureToTexture: vi.fn(),
})
const tick = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('v003 super tile', () => {
  it('decodes all eight planes and categorical sampling stays nearest at boundaries', async () => {
    const tile = await parseV003Tile(fixture(4))
    expect(Object.keys(tile)).toHaveLength(9)
    expect(tile.height[0]).toBe(502)
    expect(tile.scatterDensity).toHaveLength(64)
    tile.categoricalId[1] = packCategoricalId(5, 2)
    expect(nearestCategoricalId(tile, 0.2499, 0)).toEqual({ areaId: 3, physicsId: 1 })
    expect(nearestCategoricalId(tile, 0.25, 0)).toEqual({ areaId: 5, physicsId: 2 })
    await expect(parseV003Tile(fixture(4, 0x01))).rejects.toThrow('categorical ID')
    await expect(parseV003Tile(fixture(4).slice(0, -1))).rejects.toThrow('decoded length')
  })

  it('reads version 4: the version 3 planes as they were, then the winds and the wear it names', async () => {
    expect(t3tileLayout(4)).toEqual(t3tileLayout(4, {}))
    expect(t3tileLayout(4, { wind: true, wear: true }).map((l) => l.name).slice(-2)).toEqual(['wind', 'wear'])
    expect(t3tileFlags({ wind: true })).toBe(T3TILE_FLAGS.wind)
    const both = await parseV003Tile(fixtureV4(4, { wind: true, wear: true }))
    const v3 = await parseV003Tile(fixture(4))
    expect(both.height[0]).toBe(502)
    for (const name of ['albedo', 'masks0', 'masks1', 'weatherWear', 'horizonAO', 'categoricalId', 'scatterDensity']) expect(both[name]).toEqual(v3[name])
    expect(both.wind).toHaveLength(16)
    expect([...both.wind.slice(0, 4)]).toEqual([131, 120, 0, 255])
    expect([...both.wear.slice(4, 8)]).toEqual([40, 90, 12, 7])
    const windOnly = await parseV003Tile(fixtureV4(4, { wind: true }))
    expect(windOnly.wear).toBeUndefined()
    expect(Object.keys(windOnly)).toHaveLength(10)
    // a version 3 tile has neither, and its keys are as they were
    expect(v3.wind).toBeUndefined()
    expect(Object.keys(v3)).toHaveLength(9)
    // a stream this reader does not know is refused, not misread; so is a header cut short
    const unknown = fixtureV4(4, { wind: true })
    unknown[12] |= 8
    await expect(parseV003Tile(unknown)).rejects.toThrow('streams')
    await expect(parseV003Tile(fixtureV4(4, { wind: true }).slice(0, 14))).rejects.toThrow('header')
    // a flags byte that names more than the payload holds fails its length check
    const lying = fixtureV4(4, { wind: true })
    lying[12] = t3tileFlags({ wind: true, wear: true })
    await expect(parseV003Tile(lying)).rejects.toThrow('payload length')
  })

  it('gutters a version 4 wind plane like the other half-size planes', async () => {
    const tile = await parseV003Tile(fixtureV4(4, { wind: true }))
    const { data, width } = gutteredChannel({ tile, name: 'wind', level: 0, face: 0, row: 0, column: 0 })
    expect(width).toBe(4)
    expect(data).toHaveLength(64)
    expect([...data.slice(0, 4)]).toEqual([131, 120, 0, 255])
  })

  it('turns and copies every cube edge with nearest categorical gutters', async () => {
    const faces = await Promise.all(Array.from({ length: 6 }, (_, i) => parseV003Tile(fixture(4, packCategoricalId(i + 1, 1)))))
    for (const [face, tile] of faces.entries()) {
      for (let i = 0; i < tile.categoricalId.length; i++) tile.categoricalId[i] += i % 4
      const { data, width } = gutteredChannel({ tile, name: 'categoricalId', level: 0, face, row: 0, column: 0, getTile: (_level, f) => faces[f] })
      for (let i = 0; i < 4; i++) {
        for (const [x, y] of [[-1, i], [4, i], [i, -1], [i, 4]]) {
          const at = cubeTexel(4, 0, face, y, x)
          expect(at.face).not.toBe(face)
          expect(data[(y + 1) * width + x + 1] >> 4).toBe(at.face + 1)
        }
      }
      expect(data[0]).toBe(tile.categoricalId[0])
    }
  })

  it('retains tier slot counts on a 256-layer WebGPU limit and excludes scatter', () => {
    for (const [quality, wanted] of [['ultra', 384], ['high', 384], ['mid', 256], ['low', 160]]) {
      const cache = createV003Cache({ renderer: renderer(), quality })
      expect(cache.slots).toBe(wanted)
      expect(cache.bytesPerSlot).toBeLessThanOrEqual(V003_SLOT_BYTES)
      expect(cache.banks).toHaveLength(Math.ceil(wanted / 256))
      for (const { categoricalId } of cache.banks) {
        expect(categoricalId.format).toBe(RedIntegerFormat)
        expect(categoricalId.internalFormat).toBe('r8uint')
        expect(categoricalId.magFilter).toBe(NearestFilter)
      }
      expect(cache.textures.scatterDensity).toBeUndefined()
      cache.dispose()
    }
  })

  it('uploads only the frame budget, uses the second bank and evicts the least recent tile', async () => {
    const gpu = renderer(1)
    const cache = createV003Cache({ renderer: gpu, size: 4, slotLimit: 2 })
    const tile = await parseV003Tile(fixture(4))
    cache.queue('a', tile); cache.queue('b', tile)
    expect(cache.uploadFrame(1)).toBe(1)
    expect(cache.layerOf('a')).toBe(0)
    expect(cache.layerOf('b')).toBe(-1)
    expect(cache.uploadFrame()).toBe(1)
    expect(gpu.copyTextureToTexture.mock.calls[4][1]).toBe(cache.banks[1].categoricalId)
    cache.layerOf('a')
    cache.queue('c', tile)
    cache.uploadFrame()
    expect(cache.layerOf('b')).toBe(-1)
    expect(cache.layerOf('c')).toBe(1)
    expect(cache.stats.evictions).toBe(1)
    cache.dispose()
  })

  it('aborts tiles which leave the flight view', async () => {
    const gpu = renderer()
    const tile = await parseV003Tile(fixture(4))
    const fetchTile = vi.fn((address, signal) => address.key === 'slow'
      ? new Promise((resolve) => signal.addEventListener('abort', () => resolve(tile), { once: true }))
      : Promise.resolve(tile))
    const cache = createV003Cache({ renderer: gpu, size: 4, slotLimit: 2, fetchTile })
    const slow = { key: 'slow', face: 0, row: 0, column: 0, level: 0 }
    cache.request([slow])
    await tick()
    cache.request([{ ...slow, key: 'new' }])
    await tick()
    cache.uploadFrame()
    expect(fetchTile.mock.calls[0][1].aborted).toBe(true)
    expect(cache.layerOf('slow')).toBe(-1)
    expect(cache.layerOf('new')).toBe(0)
    expect(cache.stats.aborted).toBe(1)
    cache.dispose()
  })

  it('refreshes a resident gutter after its neighbor arrives under the existing upload limit', async () => {
    const gpu = renderer()
    const cache = createV003Cache({ renderer: gpu, size: 4, slotLimit: 2 })
    const tile = await parseV003Tile(fixture(4))
    const neighbor = await parseV003Tile(fixture(4, 0x41))
    const address = { level: 0, face: 0, row: 0, column: 0 }
    cache.queue('a', tile, address)
    cache.uploadFrame()
    expect(gpu.copyTextureToTexture.mock.calls[1][0].image.data[6]).toBe(0x31)
    const edge = cubeTexel(4, 0, 0, 0, -1)
    cache.queue('a', tile, address, (_level, face) => face === edge.face ? neighbor : null, true)
    expect(cache.uploadFrame(0)).toBe(0)
    expect(cache.uploadFrame(1)).toBe(1)
    expect(cache.layerOf('a')).toBe(0)
    expect(gpu.copyTextureToTexture.mock.calls[4][0].image.data[6]).toBe(0x41)
    expect(cache.stats.evictions).toBe(0)
    cache.dispose()
  })
})
