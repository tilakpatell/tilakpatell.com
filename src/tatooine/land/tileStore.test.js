import { describe, expect, it } from 'vitest'
import { createTileStore } from './tileStore.js'
import { SAMPLES, heightFrom, landIndex, tileAt, tileRect } from './tiles.js'

const manifest = {
  root_m: 32768,
  tile_cells: 256,
  region: { window: { x0: -12288, z0: -12288, sizeX: 24576, sizeZ: 24576 } },
  tiles: {},
}
// the land's levels 1 and 5 over the whole root, flat at 100 m (lo 100, hi 100)
for (const [L, n] of [[1, 2], [5, 32]]) for (let ty = 0; ty < n; ty++) for (let tx = 0; tx < n; tx++) manifest.tiles[`${L}/${tx}_${ty}`] = [100, 100]

const flatPlanet = (h) => ({ heights: async (points) => new Float32Array(points.length / 2).fill(h) })
const landBytes = async () => new Uint16Array(SAMPLES * SAMPLES).buffer

const settle = async (store) => {
  for (let k = 0; k < 50 && (store.loading.size || store.size === 0); k++) {
    store.pump()
    await Promise.all([...store.loading.values()])
  }
}

describe('the tile store', () => {
  const index = landIndex(manifest)
  it('finds the finest tile there is: the land in its window, the planet past it, nothing finer than either', () => {
    const store = createTileStore({ index, landBytes, planet: flatPlanet(0) })
    const [i, j] = tileAt(15, 0, 0)
    expect(store.exists(15, i, j)).toBe(true)
    expect(store.resolve(18, i * 8, j * 8)).toEqual({ d: 15, i, j })
    const [pi, pj] = tileAt(10, 9e5, 0)
    expect(store.exists(10, pi, pj)).toBe(true)
    expect(store.exists(11, ...tileAt(11, 9e5, 0))).toBe(false)
    expect(store.resolve(14, ...tileAt(14, 9e5, 0))).toEqual({ d: 10, i: pi, j: pj })
    // past the antipode: nothing
    expect(store.exists(10, ...tileAt(10, 1.65e7, 1.65e7))).toBe(false)
  })

  it('meets the land and the planet over a feather at the land window’s edge', async () => {
    const store = createTileStore({ index, landBytes, planet: flatPlanet(0), feather: 600 })
    // a level-15 land tile straddling the region's east edge (x 12288)
    const [i, j] = tileAt(15, 12288 - 10, 0)
    store.want(15, i, j)
    await settle(store)
    const t = store.get(15, i, j)
    expect(t).toBeTruthy()
    const at = (x) => heightFrom(store.heights, x, 5)
    expect(at(12288 - 700)).toBeCloseTo(100, 4)
    expect(at(12288 - 300)).toBeCloseTo(50, 0)
    expect(at(12288 - 0.001)).toBeCloseTo(0, 2)
    expect(t.lo).toBeCloseTo(0, 4)
    expect(t.hi).toBeCloseTo(100, 4)
    expect(store.ready(17, i * 4, j * 4)).toBe(true)
  })

  it('brings each land tile’s mask tile by its own file, and none to the planet’s', async () => {
    const asked = []
    const maskBytes = async (file) => (asked.push(file), new Uint8Array(4))
    const store = createTileStore({ index, landBytes, maskBytes, planet: flatPlanet(0) })
    const [i, j] = tileAt(15, 0, 0)
    const [pi, pj] = tileAt(10, 9e5, 0)
    store.want(15, i, j)
    store.want(10, pi, pj)
    await settle(store)
    expect(asked).toEqual([`mt/${index.file(15, i, j)}.png`])
    expect(store.get(15, i, j).masks).toHaveLength(4)
    expect(store.get(10, pi, pj).masks).toBeNull()
    expect(store.land(15, i, j)).toBe(true)
    expect(store.land(10, pi, pj)).toBe(false)
  })

  it('feathers the masks with the same weights as height at a land boundary', async () => {
    const bytes = 129 * 129 * 16
    const planet = { tile: async () => ({ h: new Float32Array(SAMPLES ** 2), masks: new Uint8Array(bytes) }) }
    const maskBytes = async () => new Uint8Array(bytes).fill(100)
    const store = createTileStore({ index, landBytes, maskBytes, planet, feather: 640 })
    const coords = tileAt(15, 12287, 0)
    store.want(15, ...coords)
    await settle(store)
    const { masks, h } = store.get(15, ...coords)
    for (const column of [48, 88, 128]) {
      expect(masks[column * 4]).toBe(h[column * 2])
      expect(masks[(129 ** 2 * 3 + column) * 4]).toBe(h[column * 2])
    }
    expect(masks[88 * 4]).toBe(50)
  })

  it('lays the land into the planet’s coarse tiles over the window', async () => {
    const maskBytes = async () => new Uint8Array(129 ** 2 * 16).fill(100)
    const planet = { tile: async () => ({ h: new Float32Array(SAMPLES ** 2).fill(-50), masks: new Uint8Array(129 ** 2 * 16) }) }
    const store = createTileStore({ index, landBytes, maskBytes, planet })
    const [i, j] = tileAt(10, 0, 0)
    expect(store.ready(10, i, j)).toBe(false)
    store.want(10, i, j)
    await settle(store)
    const r = tileRect(10, i, j)
    expect(r.step).toBe(128)
    expect(heightFrom(store.heights, 0, 0, 10)).toBeCloseTo(100, 3)
    expect(heightFrom(store.heights, 15000, 0, 10)).toBeCloseTo(-50, 3)
    const { masks } = store.get(10, i, j)
    expect(masks[0]).toBe(100)
    expect(masks[60 * 4]).toBe(0)
  })

  it('releases old chart data and CPU heights together without losing the visible ancestor', async () => {
    const store = createTileStore({ planet: flatPlanet(35) })
    store.want(0, 0, 0)
    store.want(1, 0, 0)
    await settle(store)
    store.trim(2)
    store.want(1, 1, 1)
    store.pump()
    await Promise.all([...store.loading.values()])
    store.trim(2)
    store.ready(0, 0, 0)
    store.get(1, 1, 1)
    store.trim(2)
    expect(store.size).toBe(2)
    expect(store.heights.size).toBe(2)
    expect(store.ready(0, 0, 0)).toBe(true)
    expect(store.ready(1, 0, 0)).toBe(false)
    expect(store.ready(1, 1, 1)).toBe(true)
  })
})
