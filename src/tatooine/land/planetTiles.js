// The ground past the land: Astra's planet map (planet/map/vNNN, the height
// tiles of scripts/houdini/world/planet/publish.py) read through Astra's own
// mapWorld, laid on this ground's tile grid through the chart, so the land,
// the far plains and the globe seen from orbit are one world. Pure: the
// fetching is the caller's.
//
//   planetSource({ meta, fetchBytes }) → { world, heights(points) → Promise<Float32Array> }
//     meta: the map's meta.json; fetchBytes(path) → Promise<ArrayBuffer | null> (null: no such tile)
//     heights(points, footprint): points as [x0, z0, x1, z1, …] in the stage frame, read at the map
//     level whose cells are about `footprint` metres. Every map tile a read needs is fetched first,
//     so the same points always give the same heights.

import { mapWorld } from '../../astra/planet/mapworld.js'
import { chart } from './chart.js'
import { decodePNG } from './png.js'
import { cubeFootprint } from './planetFootprint.js'
import { MASK_SAMPLES, PLANET_SETS, packSurface, surfaceReader } from './planetSurface.js'
import { SAMPLES } from './tiles.js'

export function planetSource({ meta, fetchBytes, ch = chart(), coverage = null, cacheLimit = 96 }) {
  const t = meta.tiles
  const levels = 1 + Math.max(...String(t.levels).match(/\d+/g).map(Number))
  const have = new Map()
  const pending = new Map()
  const misses = new Map()
  let batch = 0
  const key = (level, face, row, column) => ((level * 6 + face) * 65536 + row) * 65536 + column
  const paths = coverage && new Map(coverage.map((path) => [key(...path.split(/[/_]/).map(Number)), path]))
  const getTile = (L, face, tj, ti) => {
    const k = key(L, face, tj, ti)
    const cached = have.get(k)
    if (cached) {
      cached.batch = batch
      return cached
    }
    if (cached === null) return null
    if (paths && !paths.has(k)) return null
    misses.set(k, paths?.get(k) ?? `${L}/${face}/${tj}_${ti}`)
    return null
  }
  const map = mapWorld({
    R: meta.radiusM,
    tile: t.tile,
    levels,
    heightMinM: t.heightMinM,
    heightStepM: t.heightStepM,
    hmin: meta.heightRangeM[0],
    hmax: meta.heightRangeM[1],
    getTile: (level, face, row, column) => getTile(level, face, row, column)?.height,
  })
  const footprintAt = cubeFootprint(t.tile, getTile)
  function heightFn(direction, footprint) {
    const sample = footprintAt(direction, map.levelFor(footprint))
    if (!sample) return 0
    const { tiles, offsets, weights } = sample
    let value = 0
    for (let tap = 0; tap < 4; tap++) value += tiles[tap].height[offsets[tap]] * weights[tap]
    return t.heightMinM + value * t.heightStepM
  }
  const world = { ...map, heightFn }
  async function image(path) {
    const decoded = await decodePNG(await fetchBytes(path))
    if (decoded.width !== t.tile || decoded.height !== t.tile) throw new Error(`Bad planet footprint: ${path}`)
    return decoded.data
  }
  async function load(path) {
    const base = `tiles/${path}`
    const [buffer, material, weather] = await Promise.all([
      fetchBytes(`${base}.h.bin`),
      paths && image(`${base}.m.png`),
      paths && image(`${base}.w.png`),
    ])
    if (!buffer && !paths) return null
    if (buffer?.byteLength !== t.tile ** 2 * 2) throw new Error(`Bad planet height: ${path}`)
    return { height: new Uint16Array(buffer), material, weather, batch }
  }
  const fetchTile = ([k, path]) => {
    if (!pending.has(k)) {
      pending.set(
        k,
        load(path).then((value) => have.set(k, value)).finally(() => pending.delete(k)),
      )
    }
    return pending.get(k)
  }
  const dir = [0, 0, 0]
  function read(points, footprint, out) {
    misses.clear()
    for (let p = 0, q = 0; p < points.length; p += 2, q++) {
      ch.toDir(points[p], points[p + 1], dir)
      out[q] = world.heightFn(dir, footprint)
    }
    return misses.size === 0
  }
  async function heights(points, footprint) {
    const out = new Float32Array(points.length / 2)
    // a read that reaches for a tile not yet fetched is read again once it is in
    for (let round = 0; round < 12; round++) {
      if (read(points, footprint, out)) return out
      await Promise.all([...misses].map(fetchTile))
    }
    return out
  }
  const surface = surfaceReader(t.tile, getTile)
  async function tile(rect) {
    batch++
    if (have.size > cacheLimit) {
      for (const [id, value] of have) {
        if (!value || value.batch < batch - 6) have.delete(id)
        if (have.size <= cacheLimit) break
      }
    }
    const points = new Float64Array(SAMPLES ** 2 * 2)
    for (let row = 0, offset = 0; row < SAMPLES; row++) {
      for (let column = 0; column < SAMPLES; column++) {
        points[offset++] = rect.x0 + column * rect.step
        points[offset++] = rect.z0 + row * rect.step
      }
    }
    const height = await heights(points, rect.step)
    if (!paths) return { h: height }
    const weather = new Uint8Array(MASK_SAMPLES ** 2 * 4)
    const masks = new Uint8Array(weather.length * PLANET_SETS.length)
    const level = world.levelFor(rect.step)
    for (let row = 0, index = 0; row < SAMPLES; row += 2) {
      for (let column = 0; column < SAMPLES; column += 2, index++) {
        const offset = (row * SAMPLES + column) * 2
        ch.toDir(points[offset], points[offset + 1], dir)
        const sample = surface(dir, level)
        if (!sample) throw new Error('Missing planet surface under height')
        packSurface(sample, index, masks, weather)
      }
    }
    return { h: height, masks, weather }
  }
  return { world, heights, tile, cached: () => have.size }
}
