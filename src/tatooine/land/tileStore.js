// Where the ground's tiles come from and which are in: the land's export
// where it has a tile, Astra's planet map past it, the two met over a
// feather at the land's edge. Pure: fetching and decoding are given.
//
//   createTileStore({ index, landBytes, lightBytes, planet, planetMax, feather, concurrency })
//     index        landIndex(manifest) (./tiles.js), or null for the planet alone
//     landBytes(file) → Promise<ArrayBuffer>        a height tile, 'h/<L>/<tx>_<ty>.u16' of the land's export
//     lightBytes(file) → Promise<any | null>         its light tile, decoded by the caller (null: none)
//     maskBytes(file) → Promise<any | null>          its mask tile, 'mt/<L>/<tx>_<ty>.png' decoded by the caller (null: none)
//     planet       planetSource(…) (./planetTiles.js), or null
//     planetMax    the finest data level made from the planet map (its 125 m cells: level 10)
//   → {
//       exists(d, i, j)       a tile is there to be had at this level
//       land(d, i, j)         that tile is the land's export (not made from the planet map)
//       resolve(d, i, j)      the finest tile to read for that square: { d, i, j } of a level ≤ d that exists
//       ready(d, i, j)        resolve(d, i, j) is in (or there is nothing to wait for)
//       get(d, i, j)          the tile in: { h: Float32Array (257² metres, row 0 north), light, masks, lo, hi }
//       want(d, i, j)         ask for it (and every tile it waits on); call each frame for what is needed
//       pump()                start the next fetches, nearest asked first
//       heights               Map tileKey → Float32Array, for heightFrom (./tiles.js)
//       loading, onLoad(fn)
//     }

import { CELLS, GRID, SAMPLES, decodeHeights, heightFrom, tileKey, tileRect } from './tiles.js'
import { PLANET_R } from './chart.js'

const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))

export function createTileStore({ index = null, landBytes, lightBytes = async () => null, maskBytes = async () => null, planet = null, planetMax = 10, feather = 600, concurrency = 6 }) {
  const tiles = new Map() // key → tile
  const heights = new Map() // key → Float32Array
  const loading = new Map() // key → Promise
  const asked = new Map() // key → priority (lower first)
  const landCoarse = new Map() // the land's coarsest level, for the planet's tiles over the land
  let coarseReady = null
  const listeners = []
  const win = index?.window ?? null
  const chartEdge = Math.PI * PLANET_R

  function exists(d, i, j) {
    if (d < 0) return false
    if (index?.has(d, i, j)) return true
    if (!planet || d > planetMax) return false
    const t = tileRect(d, i, j)
    const nx = Math.max(t.x0, Math.min(0, t.x0 + t.size)), nz = Math.max(t.z0, Math.min(0, t.z0 + t.size))
    return Math.hypot(nx, nz) < chartEdge
  }

  function resolve(d, i, j) {
    for (let q = d; q >= 0; q--) {
      const s = d - q
      if (exists(q, i >> s, j >> s)) return { d: q, i: i >> s, j: j >> s }
    }
    return null
  }

  const ready = (d, i, j) => {
    const r = resolve(d, i, j)
    return !r || tiles.has(tileKey(r.d, r.i, r.j))
  }

  // the land's weight at (x, z): 1 well inside its window, 0 outside, a smooth feather between
  const landWeight = (x, z) => {
    if (!win) return 1
    const inside = Math.min(x - win.x0, win.x1 - x, z - win.z0, win.z1 - z)
    return smooth(inside / feather)
  }
  const wholeInside = (t) => !win || (t.x0 >= win.x0 + feather && t.x0 + t.size <= win.x1 - feather && t.z0 >= win.z0 + feather && t.z0 + t.size <= win.z1 - feather)
  const touches = (t) => win && t.x0 < win.x1 && t.x0 + t.size > win.x0 && t.z0 < win.z1 && t.z0 + t.size > win.z0

  function samplePoints(t) {
    const p = new Float64Array(SAMPLES * SAMPLES * 2)
    for (let r = 0, q = 0; r < SAMPLES; r++) {
      for (let c = 0; c < SAMPLES; c++, q += 2) {
        p[q] = t.x0 + c * t.step
        p[q + 1] = t.z0 + r * t.step
      }
    }
    return p
  }

  function loadCoarse() {
    if (coarseReady || !index) return coarseReady ?? Promise.resolve()
    const d = index.coarsest
    const jobs = []
    for (let j = 0; j < 2 ** d; j++) {
      for (let i = 0; i < 2 ** d; i++) {
        const tile = index.get(d, i, j)
        if (!tile) continue
        jobs.push(landBytes(`h/${tile.file}.u16`).then((buf) => landCoarse.set(tileKey(d, i, j), decodeHeights(buf, tile.lo, tile.hi))))
      }
    }
    coarseReady = Promise.all(jobs)
    return coarseReady
  }

  async function build(d, i, j) {
    const t = tileRect(d, i, j)
    const land = index?.get(d, i, j)
    let h, light = null, masks = null
    if (land) {
      const [buf, lt, mt] = await Promise.all([
        landBytes(`h/${land.file}.u16`),
        lightBytes(`l/${land.file}.png`).catch(() => null),
        maskBytes(`mt/${land.file}.png`).catch(() => null),
      ])
      h = decodeHeights(buf, land.lo, land.hi)
      light = lt
      masks = mt
      if (planet && !wholeInside(t)) {
        const far = await planet.heights(samplePoints(t), t.step)
        for (let r = 0, q = 0; r < SAMPLES; r++) {
          for (let c = 0; c < SAMPLES; c++, q++) {
            const w = landWeight(t.x0 + c * t.step, t.z0 + r * t.step)
            h[q] = far[q] + (h[q] - far[q]) * w
          }
        }
      }
    } else {
      h = await planet.heights(samplePoints(t), t.step)
      if (touches(t)) {
        await loadCoarse()
        for (let r = 0, q = 0; r < SAMPLES; r++) {
          for (let c = 0; c < SAMPLES; c++, q++) {
            const x = t.x0 + c * t.step, z = t.z0 + r * t.step
            const w = landWeight(x, z)
            if (w > 0) h[q] += (heightFrom(landCoarse, x, z) - h[q]) * w
          }
        }
      }
    }
    let lo = Infinity, hi = -Infinity
    for (let q = 0; q < h.length; q++) {
      if (h[q] < lo) lo = h[q]
      if (h[q] > hi) hi = h[q]
    }
    return { d, i, j, h, light, masks, lo, hi, rect: t }
  }

  function want(d, i, j, priority = 0) {
    const r = resolve(d, i, j)
    if (!r) return
    const k = tileKey(r.d, r.i, r.j)
    if (tiles.has(k) || loading.has(k)) return
    const p = asked.get(k)
    if (p === undefined || priority < p) asked.set(k, priority)
  }

  function pump() {
    if (loading.size >= concurrency || asked.size === 0) return
    const queue = [...asked].sort((a, b) => a[1] - b[1])
    asked.clear()
    for (const [k] of queue) {
      if (loading.size >= concurrency) break
      if (tiles.has(k) || loading.has(k)) continue
      const [d, rest] = k.split('/')
      const [i, j] = rest.split('_').map(Number)
      const job = build(Number(d), i, j).then(
        (tile) => {
          tiles.set(k, tile)
          heights.set(k, tile.h)
          loading.delete(k)
          for (const fn of listeners) fn(tile)
        },
        (err) => {
          loading.delete(k)
          console.warn('tatooine ground: a tile failed', k, err)
        },
      )
      loading.set(k, job)
    }
  }

  function drop(k) {
    tiles.delete(k)
    heights.delete(k)
  }

  return {
    exists,
    land: (d, i, j) => !!index?.has(d, i, j),
    resolve,
    ready,
    want,
    pump,
    drop,
    heights,
    loading,
    tiles,
    get: (d, i, j) => tiles.get(tileKey(d, i, j)) ?? null,
    onLoad: (fn) => listeners.push(fn),
    get size() {
      return tiles.size
    },
    GRID,
    CELLS,
  }
}
