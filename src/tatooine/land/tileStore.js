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

import { CELLS, GRID, SAMPLES, decodeHeights, heightFrom, tileAt, tileKey, tileRect } from './tiles.js'
import { PLANET_R } from './chart.js'
import { MASK_SAMPLES } from './planetSurface.js'

const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))

export function createTileStore({ index = null, landBytes, lightBytes = async () => null, maskBytes = async () => null, planet = null, planetMax = 10, feather = 600, concurrency = 6 }) {
  const tiles = new Map() // key → tile
  const heights = new Map() // key → Float32Array
  const flights = new Map()
  const loading = new Map() // key → Promise
  const asked = new Map() // key → priority (lower first)
  const landCoarse = new Map() // the land's coarsest level, for the planet's tiles over the land
  let coarseReady = null
  const coarseMasks = new Map()
  let frame = 0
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

  function get(depth, column, row) {
    const tile = tiles.get(tileKey(depth, column, row))
    if (tile) tile.lastFrame = frame
    return tile ?? null
  }

  const ready = (d, i, j) => {
    const r = resolve(d, i, j)
    return !r || !!get(r.d, r.i, r.j)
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

  function loadCoarse(withMasks) {
    if (coarseReady || !index) return coarseReady ?? Promise.resolve()
    const d = index.coarsest
    const jobs = []
    for (let j = 0; j < 2 ** d; j++) {
      for (let i = 0; i < 2 ** d; i++) {
        const tile = index.get(d, i, j)
        if (!tile) continue
        jobs.push(landBytes(`h/${tile.file}.u16`).then((buf) => landCoarse.set(tileKey(d, i, j), decodeHeights(buf, tile.lo, tile.hi))))
        if (withMasks) jobs.push(maskBytes(`mt/${tile.file}.png`).then((data) => coarseMasks.set(tileKey(d, i, j), data)))
      }
    }
    coarseReady = Promise.all(jobs)
    return coarseReady
  }

  const planetTile = async (rect, signal) => planet.tile ? planet.tile(rect, signal) : { h: await planet.heights(samplePoints(rect), rect.step, signal) }

  function layCoarseMasks(masks, east, south, target, weight) {
    const level = index.coarsest
    const [column, row] = tileAt(level, east, south)
    const source = coarseMasks.get(tileKey(level, column, row))
    if (!source || source.length !== masks.length) return
    const bounds = tileRect(level, column, row)
    const sample = ((south - bounds.z0) * MASK_SAMPLES + east - bounds.x0) / (2 * bounds.step)
    const stride = MASK_SAMPLES ** 2 * 4
    for (let base = 0; base < masks.length; base += stride) {
      for (let channel = 0; channel < 4; channel++) {
        const offset = base + target * 4 + channel
        masks[offset] = Math.round(masks[offset] + (source[base + sample * 4 + channel] - masks[offset]) * weight)
      }
    }
  }

  function blendMasks(rect, land, far) {
    if (!land || !far || land.length !== far.length) return land ?? far
    const stride = MASK_SAMPLES ** 2 * 4
    for (let row = 0; row < MASK_SAMPLES; row++) {
      for (let column = 0; column < MASK_SAMPLES; column++) {
        const weight = landWeight(rect.x0 + column * 2 * rect.step, rect.z0 + row * 2 * rect.step)
        for (let offset = (row * MASK_SAMPLES + column) * 4; offset < land.length; offset += stride) {
          for (let channel = offset; channel < offset + 4; channel++) {
            land[channel] = Math.round(far[channel] + (land[channel] - far[channel]) * weight)
          }
        }
      }
    }
    return land
  }

  async function build(d, i, j, signal) {
    const t = tileRect(d, i, j)
    const land = index?.get(d, i, j)
    let h, light = null, masks = null, weather = null, wind = null, categories = null, center = null
    if (land) {
      const [buf, lt, mt] = await Promise.all([
        landBytes(`h/${land.file}.u16`),
        lightBytes(`l/${land.file}.png`).catch(() => null),
        maskBytes(`mt/${land.file}.png`).catch(() => null),
      ])
      h = decodeHeights(buf, land.lo, land.hi)
      light = lt
      masks = mt
      if (planet && (!wholeInside(t) || planet.packed)) {
        const background = await planetTile(t, signal)
        categories = background.categories ?? null
        center = background.center ?? null
        if (!light) light = background.light ?? null
        const far = background.h
        weather = background.weather ?? null
        wind = background.wind ?? null
        masks = blendMasks(t, masks, background.masks ?? null)
        for (let r = 0, q = 0; r < SAMPLES; r++) {
          for (let c = 0; c < SAMPLES; c++, q++) {
            const w = landWeight(t.x0 + c * t.step, t.z0 + r * t.step)
            h[q] = far[q] + (h[q] - far[q]) * w
          }
        }
      }
    } else {
      const background = await planetTile(t, signal)
      h = background.h
      masks = background.masks ?? null
      weather = background.weather ?? null
      wind = background.wind ?? null
      light = background.light ?? null
      categories = background.categories ?? null
      center = background.center ?? null
      if (touches(t)) {
        await loadCoarse(!!masks)
        for (let r = 0, q = 0; r < SAMPLES; r++) {
          for (let c = 0; c < SAMPLES; c++, q++) {
            const x = t.x0 + c * t.step, z = t.z0 + r * t.step
            const w = landWeight(x, z)
            if (w > 0) {
              h[q] += (heightFrom(landCoarse, x, z, index.coarsest) - h[q]) * w
              if (masks && !(r % 2 || c % 2)) layCoarseMasks(masks, x, z, (r * MASK_SAMPLES + c) / 2, w)
            }
          }
        }
      }
    }
    let lo = Infinity, hi = -Infinity
    for (let q = 0; q < h.length; q++) {
      if (h[q] < lo) lo = h[q]
      if (h[q] > hi) hi = h[q]
    }
    return { d, i, j, h, light, masks, weather, wind, lo, hi, rect: t, categories, center }
  }

  function want(d, i, j, priority = 0) {
    const r = resolve(d, i, j)
    if (!r) return
    const k = tileKey(r.d, r.i, r.j)
    const flight = flights.get(k)
    if (flight) flight.frame = frame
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
      const flight = planet?.packed ? { controller: new AbortController(), frame } : null
      if (flight) flights.set(k, flight)
      const job = build(Number(d), i, j, flight?.controller.signal).then(
        (tile) => {
          flights.delete(k)
          loading.delete(k)
          if (flight?.controller.signal.aborted) return
          tile.lastFrame = frame
          tiles.set(k, tile)
          heights.set(k, tile.h)
          for (const fn of listeners) fn(tile)
        },
        (err) => {
          flights.delete(k)
          loading.delete(k)
          if (flight?.controller.signal.aborted) return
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

  function trim(limit) {
    for (const flight of flights.values()) {
      if (flight.frame < frame - 2) flight.controller.abort()
    }
    if (tiles.size > limit) {
      for (const [key, tile] of tiles) {
        if (tile.lastFrame < frame - 1) drop(key)
        if (tiles.size <= limit) break
      }
    }
    frame++
  }

  return {
    exists,
    land: (d, i, j) => !!index?.has(d, i, j),
    resolve,
    ready,
    want,
    pump,
    drop,
    trim,
    heights,
    loading,
    tiles,
    get,
    onLoad: (fn) => listeners.push(fn),
    get size() {
      return tiles.size
    },
    GRID,
    CELLS,
  }
}
