import { bytes, json, part, url } from '../port/source.js'
import { planetSource } from './planetTiles.js'
import { createV003Cache } from './v003Cache.js'
import { cubeTexel } from './planetFootprint.js'

export async function planetStream({ renderer, quality } = {}) {
  const row = await part('planet')
  const meta = await json('planet', 'meta.json')
  const packed = ['v003', 't3tile', 'v003.t3tile', 'tatooine.t3tile.v003'].some((format) => [row.format, meta.schema, meta.format, meta.tiles?.format].includes(format))
  if (!row.coverage && !packed) return planetSource({ meta, fetchBytes: (file) => bytes('planet', file).catch(() => null) })
  const coverageDoc = row.coverage ? await json('planet', row.coverage) : null
  const files = Array.isArray(coverageDoc) ? coverageDoc : coverageDoc?.tiles
  const coverage = Array.isArray(files) && files.every((file) => typeof file === 'string') ? files : null
  const base = new URL(await url('planet', ''), globalThis.location.href).href
  const worker = new Worker(new URL('./planetWorker.js', import.meta.url), { type: 'module' })
  const cache = packed && renderer ? createV003Cache({
    renderer, quality, size: meta.tiles?.tile ?? meta.tile,
    onError: (error, path) => console.warn('tatooine v003 upload:', path, error),
  }) : null
  const rawTiles = new Map()
  const rawKey = ({ level, face, row, column }) => `${level}/${face}/${row}_${column}`
  const getRaw = (level, face, row, column) => rawTiles.get(rawKey({ level, face, row, column }))
  const jobs = new Map()
  let serial = 0, stopped = null
  function stop(error) {
    stopped = error
    worker.terminate()
    for (const job of jobs.values()) job.reject(error)
    jobs.clear()
  }
  worker.onerror = (event) => stop(new Error(event.message))
  worker.onmessage = ({ data }) => {
    if (data.raw) {
      if (!cache) return
      const { address } = data.raw
      rawTiles.set(rawKey(address), data.raw)
      if (rawTiles.size > 32) rawTiles.delete(rawTiles.keys().next().value)
      cache.queue(address.key, data.raw, address, getRaw)
      const { level, face, row, column } = address
      for (let y = -1; y <= 1; y++) {
        for (let x = -1; x <= 1; x++) {
          if (x === 0 && y === 0) continue
          const at = cubeTexel(1, level, face, row + y, column + x)
          const neighbor = at && getRaw(level, at.face, at.row, at.column)
          if (neighbor) cache.queue(neighbor.address.key, neighbor, neighbor.address, getRaw, true)
        }
      }
      return
    }
    const job = jobs.get(data.id)
    if (!job) return
    jobs.delete(data.id)
    if (data.error) job.reject(new Error(data.error))
    else job.resolve(data.tile)
  }
  worker.postMessage({ meta, coverage, base, packed })
  return {
    surfaces: true,
    packed,
    cache,
    tile(rect, signal) {
      if (stopped) return Promise.reject(stopped)
      if (signal?.aborted) return Promise.reject(signal.reason)
      return new Promise((resolve, reject) => {
        const id = ++serial
        const cancel = () => {
          jobs.delete(id)
          worker.postMessage({ cancel: id })
          reject(signal.reason)
        }
        const settle = (callback) => (value) => {
          signal?.removeEventListener('abort', cancel)
          callback(value)
        }
        signal?.addEventListener('abort', cancel, { once: true })
        jobs.set(id, { resolve: settle(resolve), reject: settle(reject) })
        worker.postMessage({ id, rect })
      })
    },
    dispose() {
      stop(new Error('Planet stream closed'))
      rawTiles.clear()
      cache?.dispose()
    },
  }
}
