import { planetSource } from './planetTiles.js'
import { V003_CHANNELS } from './v003Tile.js'

let source
const jobs = new Map()
globalThis.onmessage = async ({ data }) => {
  if (data.meta) {
    const fetchBytes = async (path, signal) => {
      const response = await fetch(new URL(path, data.base), { signal })
      if (data.packed && response.status === 404) return null
      if (!response.ok) throw new Error(`${path}: ${response.status}`)
      return response.arrayBuffer()
    }
    const onRawTile = (tile) => {
      const raw = { address: tile.address, size: tile.size }
      const transfers = []
      for (const name of Object.keys(V003_CHANNELS)) {
        if (name === 'scatterDensity') continue
        raw[name] = tile[name].slice()
        transfers.push(raw[name].buffer)
      }
      globalThis.postMessage({ raw }, transfers)
    }
    source = planetSource({ meta: data.meta, coverage: data.coverage, packed: data.packed, fetchBytes, onRawTile })
    return
  }
  if (data.cancel) {
    jobs.get(data.cancel)?.abort()
    return
  }
  const { id, rect } = data
  const controller = new AbortController()
  jobs.set(id, controller)
  try {
    const tile = await source.tile(rect, controller.signal)
    controller.signal.throwIfAborted()
    const buffers = Object.values(tile).filter(ArrayBuffer.isView).map((view) => view.buffer)
    globalThis.postMessage({ id, tile }, buffers)
  } catch (error) {
    if (!controller.signal.aborted) globalThis.postMessage({ id, error: String(error) })
  } finally {
    jobs.delete(id)
  }
}
