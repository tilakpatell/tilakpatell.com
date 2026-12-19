import { InteriorSite } from './interiorSite.js'
import { TerrainCutout, parseTerrainCutouts } from './portalGeometry.js'

export const INTERIOR_SITE_IDS = Object.freeze(['lars', 'palace', 'barge', 'cantina', 'bay94', 'sandcrawler', 'kenobi'])
// Little-endian TC01. Header: magic, vertex count, walk/ceiling/wall triangle
// counts. Payload: shared Float32 XYZ vertices followed by Uint32 triangle indices.
const MAGIC = 0x31304354
const HEADER_BYTES = 20
const COLLISION_LIMIT_BYTES = 32 * 1024 * 1024
const PORTALS_FILE = 'tatooine_interiors_portals.json'

export function decodeInteriorCollision(buffer) {
  if (buffer.byteLength < HEADER_BYTES || buffer.byteLength > COLLISION_LIMIT_BYTES) throw new Error('Invalid interior collision length')
  const view = new DataView(buffer)
  if (view.getUint32(0, true) !== MAGIC) throw new Error('Invalid interior collision signature')
  const vertices = view.getUint32(4, true)
  const counts = [8, 12, 16].map((offset) => view.getUint32(offset, true))
  const indexStart = HEADER_BYTES + vertices * 12
  const expectedLength = indexStart + counts.reduce((a, b) => a + b, 0) * 12
  if (buffer.byteLength !== expectedLength) throw new Error('Invalid interior collision counts')
  for (let i = HEADER_BYTES; i < indexStart; i += 4) {
    if (!Number.isFinite(view.getFloat32(i, true))) throw new Error('Non-finite interior collision coordinate')
  }
  let offset = indexStart
  const expand = (count) => {
    const soup = new Float32Array(count * 9)
    for (let i = 0; i < soup.length; i += 3, offset += 4) {
      const index = view.getUint32(offset, true)
      if (index >= vertices) throw new Error('Interior collision index outside vertex table')
      const position = HEADER_BYTES + index * 12
      for (let q = 0; q < 3; q++) soup[i + q] = view.getFloat32(position + q * 4, true)
    }
    return soup
  }
  const [walkableTris, ceilingTris, wallTris] = counts.map(expand)
  return { walkableTris, ceilingTris, wallTris }
}

export function siteFromExport(id, metadata, collision) {
  const [min, max] = metadata.footprintXZ
  const { x, z, yawDeg } = metadata.worldAnchor
  return new InteriorSite({
    id, ...collision, portals: metadata, anchorX: x, anchorZ: z, yawDeg,
    footprintXZ: [min[0], max[0], min[1], max[1]],
    surfaceType: metadata.surfaceType,
  })
}

const trim = (url) => url.replace(/\/+$/, '')
async function fetchAsset(url, fetcher, signal) {
  const res = await fetcher(url, { signal })
  if (!res.ok) throw new Error(`Interior asset failed (${res.status}): ${url}`)
  return res
}

export async function loadPortalMetadata({ baseUrl, fetcher = fetch, signal } = {}) {
  const res = await fetchAsset(`${trim(baseUrl)}/${PORTALS_FILE}`, fetcher, signal)
  const manifest = await res.json()
  if (manifest.schema !== 'tatooine.interiors-unified.v1' || !manifest.sites) throw new Error('Unsupported interior portal manifest')
  return manifest
}

async function collisionBytes(res) {
  const buffer = await res.arrayBuffer()
  const header = new Uint8Array(buffer, 0, Math.min(2, buffer.byteLength))
  if (header[0] !== 0x1f || header[1] !== 0x8b) return buffer
  const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))
  const parts = []
  const reader = stream.getReader()
  let size = 0
  try {
    let part = await reader.read()
    while (!part.done) {
      size += part.value.byteLength
      if (size > COLLISION_LIMIT_BYTES) throw new Error('Oversized interior collision stream')
      parts.push(part.value)
      part = await reader.read()
    }
  } finally {
    await reader.cancel()
  }
  const expanded = new Uint8Array(size)
  let offset = 0
  for (const part of parts) {
    expanded.set(part, offset)
    offset += part.byteLength
  }
  return expanded.buffer
}

export async function loadInteriorSites({ baseUrl, fetcher = fetch, signal, only = INTERIOR_SITE_IDS, metadata } = {}) {
  const manifest = metadata ?? await loadPortalMetadata({ baseUrl, fetcher, signal })
  return Promise.all(only.map(async (id) => {
    const site = manifest.sites[id]
    if (!site || !INTERIOR_SITE_IDS.includes(id)) throw new RangeError(`Unknown interior site id: ${id}`)
    const res = await fetchAsset(`${trim(baseUrl)}/${id}.colbin.gz`, fetcher, signal)
    return siteFromExport(id, site, decodeInteriorCollision(await collisionBytes(res)))
  }))
}

// Standard stage coordinates outside the radial oracle. The yaw convention is
// identical to USD rotateY and to InteriorSite.bind().
export function stageTerrainCutouts(metadata) {
  const { x, z, yawDeg = 0 } = metadata.worldAnchor
  const yaw = yawDeg * Math.PI / 180, cy = Math.cos(yaw), sy = Math.sin(yaw)
  return parseTerrainCutouts(metadata).map((cutout) => new TerrainCutout(
    cutout.id, cutout.polygonXZ.map(([u, v]) => [x + cy * u + sy * v, z - sy * u + cy * v]), cutout.depthM,
  ))
}
