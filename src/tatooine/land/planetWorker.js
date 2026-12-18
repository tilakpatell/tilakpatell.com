import { planetSource } from './planetTiles.js'

let source
globalThis.onmessage = async ({ data }) => {
  if (data.meta) {
    const fetchBytes = async (path) => {
      const response = await fetch(new URL(path, data.base))
      if (!response.ok) throw new Error(`${path}: ${response.status}`)
      return response.arrayBuffer()
    }
    source = planetSource({ meta: data.meta, coverage: data.coverage, fetchBytes })
    return
  }
  const { id, rect } = data
  try {
    const tile = await source.tile(rect)
    globalThis.postMessage({ id, tile }, [tile.h.buffer, tile.masks.buffer, tile.weather.buffer])
  } catch (error) {
    globalThis.postMessage({ id, error: String(error) })
  }
}
