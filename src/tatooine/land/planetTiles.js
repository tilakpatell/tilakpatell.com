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

export function planetSource({ meta, fetchBytes, ch = chart() }) {
  const t = meta.tiles
  const levels = 1 + Math.max(...String(t.levels).match(/\d+/g).map(Number))
  const have = new Map() // key → Uint16Array | null (null: fetched, not there)
  const pending = new Map()
  const misses = new Set()
  const key = (L, face, tj, ti) => `${L}/${face}/${tj}_${ti}`
  const getTile = (L, face, tj, ti) => {
    const k = key(L, face, tj, ti)
    if (have.has(k)) return have.get(k)
    misses.add(k)
    return null
  }
  const world = mapWorld({
    R: meta.radiusM,
    tile: t.tile,
    levels,
    heightMinM: t.heightMinM,
    heightStepM: t.heightStepM,
    hmin: meta.heightRangeM[0],
    hmax: meta.heightRangeM[1],
    getTile,
  })
  const fetchTile = (k) => {
    if (!pending.has(k)) {
      pending.set(
        k,
        fetchBytes(`tiles/${k}.h.bin`)
          .then((buf) => (buf ? new Uint16Array(buf) : null), () => null)
          .then((v) => {
            have.set(k, v)
            pending.delete(k)
          }),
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
  return { world, heights, cached: () => have.size }
}
