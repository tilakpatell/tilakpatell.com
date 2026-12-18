// The surface sets on the GPU: the web export's KTX2 files
// (scripts/tatooine/port/surfaces/convert.mjs: colour with height in alpha,
// normal, ARM; UASTC and ETC1S) transcoded to the chip's own compressed
// format, and for the land put together as three compressed texture arrays,
// one layer a set, so the ground reads any set through three samplers.
// The town's sets stay single textures for the model material.

import * as THREE from 'three'
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import { arrayMipmaps, layerStats, qualitySize } from './sets.js'

let loader = null

/** The one KTX2 loader, its formats read from `renderer` (initialised). */
export function ktx2For(renderer) {
  if (!loader) {
    loader = new KTX2Loader()
    loader.setWorkerLimit(Math.max(1, Math.min(4, (globalThis.navigator?.hardwareConcurrency ?? 2) - 1)))
    loader.detectSupport(renderer)
  }
  return loader
}

const MAPS = ['colorh', 'normal', 'arm']

export function setupTexture(t, map) {
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.anisotropy = 16
  t.generateMipmaps = false
  t.colorSpace = map === 'colorh' ? THREE.SRGBColorSpace : THREE.NoColorSpace
  t.needsUpdate = true
  return t
}

/**
 * Load the sets `layers` (names, in layer order) at `quality` from the
 * export's `base` URL (its index.json beside). Resolves to { textures:
 * { colorh, normal, arm } (CompressedArrayTexture), layers, stats (per layer,
 * from index.json), size }.
 */
export async function loadLandArrays({ renderer, base, index, layers, quality = 'high' }) {
  const ktx2 = ktx2For(renderer)
  const size = qualitySize(quality)
  const textures = {}
  for (const map of MAPS) {
    const parts = await Promise.all(layers.map((set) => ktx2.loadAsync(`${base}/${set}/${map}.${size}.ktx2`)))
    const first = parts[0]
    const mipmaps = arrayMipmaps(parts.map((p) => p.mipmaps))
    const t = new THREE.CompressedArrayTexture(mipmaps, first.image.width, first.image.height, layers.length, first.format, first.type)
    for (const p of parts) p.dispose()
    textures[map] = setupTexture(t, map)
  }
  return { textures, layers, size, stats: layerStats(index, layers) }
}

/** One set's three maps as single textures (the town's sets on models). */
export async function loadSet({ renderer, base, set, quality = 'high' }) {
  const ktx2 = ktx2For(renderer)
  const size = qualitySize(quality)
  const out = {}
  await Promise.all(MAPS.map(async (map) => (out[map] = setupTexture(await ktx2.loadAsync(`${base}/${set}/${map}.${size}.ktx2`), map))))
  return out
}

/**
 * The binding's rock column and laminae (float32 RGBA a texel, `n` texels) as
 * one texture read texel by texel (ground.js interpolates the column itself), in
 * rows of COLUMN_ROW: the column is longer than a texture may be wide.
 */
export const COLUMN_ROW = 2048
export function columnTextures(column, laminae) {
  const n = column.length / 4
  const rows = Math.ceil(n / COLUMN_ROW)
  // one texture, the column's rows then the laminae's: a fragment stage has 16 samplers on many chips
  const data = new Float32Array(COLUMN_ROW * rows * 2 * 4)
  data.set(column)
  data.set(laminae, COLUMN_ROW * rows * 4)
  const t = new THREE.DataTexture(data, COLUMN_ROW, rows * 2, THREE.RGBAFormat, THREE.FloatType)
  t.magFilter = t.minFilter = THREE.NearestFilter
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
  t.generateMipmaps = false
  t.needsUpdate = true
  return { texture: t, laminaeRow: rows, texels: n }
}
