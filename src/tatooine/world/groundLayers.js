// The ground's scans in one texture array, so the floor and its cliffs read
// every map through one sampler. A WebGPU fragment stage may bind sixteen,
// and the sky, its air and the shadows already take about ten of them on
// every lit material; the floor's twelve scans on top, each with its own
// sampler, would not fit (the pipeline is refused and the ground not drawn).
//
// Each layer is 1024² RGBA8, stored as its file holds it: colour still in sRGB,
// decoded in the shader, and each colour layer's linear mean measured here,
// so a scan's detail can sit about 1. The ripples' height rides in the blue of
// their ARM layer, the metalness, which sand has none of.

import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, RGBAFormat, UnsignedByteType } from 'three'
import { sRGBTransferEOTF, texture, vec3, vec4 } from 'three/tsl'

/** The sets the ground reads, in layer order, and each set's maps. */
export const GROUND_SETS = Object.freeze(['sand', 'ripples', 'hardpan', 'rock'])
const KINDS = Object.freeze(['colorMap', 'normalMap', 'armMap'])

/** Per-quality layer resolution and anisotropic filtering (RTX 5090 Ultra maxed out at 4K/16x; lower presets unchanged). */
export const GROUND_TIER = Object.freeze({
  ultra: Object.freeze({ size: 4096, anisotropy: 16 }),
  high: Object.freeze({ size: 1024, anisotropy: 8 }),
  mid: Object.freeze({ size: 512, anisotropy: 4 }),
  low: Object.freeze({ size: 512, anisotropy: 4 }),
})

const DECODE_LUT = Float32Array.from({ length: 256 }, (_, v) => {
  const c = v / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
})

/** The layers for the sets present: [{ set, kind }] in order. Pure. */
export function groundLayerPlan(sets) {
  const plan = []
  for (const set of GROUND_SETS) for (const kind of KINDS) if (sets?.[set]?.[kind]?.image) plan.push({ set, kind })
  return plan
}

/** An sRGB RGBA8 image's mean in linear light, over every `stride`th pixel: [r, g, b]. Pure. */
export function meanLinear(rgba, stride = 4) {
  let r = 0, g = 0, b = 0, count = 0
  const step = 4 * stride
  for (let k = 0; k + 3 < rgba.length; k += step) {
    r += DECODE_LUT[rgba[k]]
    g += DECODE_LUT[rgba[k + 1]]
    b += DECODE_LUT[rgba[k + 2]]
    count++
  }
  return count ? [r / count, g / count, b / count] : [0, 0, 0]
}

function createReader(size) {
  const canvas = new OffscreenCanvas(size, size)
  const g = canvas.getContext('2d', { willReadFrequently: true })
  g.imageSmoothingQuality = 'high'
  return (image) => {
    g.clearRect(0, 0, size, size)
    g.drawImage(image, 0, 0, size, size)
    return g.getImageData(0, 0, size, size).data
  }
}

/**
 * Packs the ecology's scans (its `textures`) for the ground. Returns null where
 * there is no canvas to read them with, or nothing to pack; else
 * `{ texture, layers, set(name), dispose() }`, where `set(name)` is what
 * ecologyMaterials.js's triplanarPbr and sandstoneFace take for `maps`:
 * `read(kind, uv)` (colour decoded to linear), `mean` (its colour's mean, a
 * vec3 node) and which maps it has.
 */
export function packGroundLayers(sets, { quality = 'high', size, anisotropy, maxAnisotropy = 16, deviceLimits = null } = {}) {
  if (typeof OffscreenCanvas === 'undefined') return null
  const plan = groundLayerPlan(sets)
  if (!plan.length) return null
  const tier = GROUND_TIER[quality] ?? GROUND_TIER.high
  let pxSize = size ?? tier.size
  // Try full 4096x4096 on RTX 5090 Ultra; fall back to 2048 only if WebGPU texture/buffer limit rejects it.
  if (pxSize > 2048 && deviceLimits) {
    const needed = pxSize * pxSize * 4 * plan.length
    const maxDim = deviceLimits.maxTextureDimension2D ?? 8192
    const maxBuf = deviceLimits.maxBufferSize ?? Infinity
    if (maxDim < pxSize || maxBuf < needed) pxSize = 2048
  }
  const aniso = Math.max(1, Math.min(maxAnisotropy, anisotropy ?? tier.anisotropy))
  const layer = pxSize * pxSize * 4
  const data = new Uint8Array(layer * plan.length)
  const readPixels = createReader(pxSize)
  const meanStride = pxSize >= 2048 ? 32 : 4
  const means = {}
  plan.forEach(({ set, kind }, i) => {
    const px = readPixels(sets[set][kind].image)
    // Pack normalized height into the unused blue channel (metalness = 0 on desert ground) for all 4 sets — 0 extra samplers.
    if (kind === 'armMap' && sets[set]?.heightMap?.image) {
      const h = readPixels(sets[set].heightMap.image)
      for (let k = 2, n = px.length; k < n; k += 4) px[k] = h[k - 2]
    }
    data.set(px, i * layer)
    if (kind === 'colorMap') means[set] = meanLinear(px, meanStride)
  })
  const array = new DataArrayTexture(data, pxSize, pxSize, plan.length)
  array.format = RGBAFormat
  array.type = UnsignedByteType
  array.colorSpace = NoColorSpace
  array.wrapS = array.wrapT = RepeatWrapping
  array.minFilter = LinearMipmapLinearFilter
  array.magFilter = LinearFilter
  array.generateMipmaps = true
  array.anisotropy = aniso
  array.needsUpdate = true

  const index = (set, kind) => plan.findIndex((p) => p.set === set && p.kind === kind)
  const set = (name) => {
    const at = Object.fromEntries(KINDS.map((kind) => [kind, index(name, kind)]))
    if (KINDS.every((kind) => at[kind] < 0)) return null
    return {
      colorMap: at.colorMap >= 0,
      normalMap: at.normalMap >= 0,
      armMap: at.armMap >= 0,
      // normalized height rides in ARM.B for every ground set that ships a height map
      heightMap: at.armMap >= 0 && Boolean(sets[name]?.heightMap?.image),
      armIndex: at.armMap,
      mean: means[name] ? vec3(...means[name]) : null,
      read(kind, uv) {
        if (kind === 'heightMap') return vec4(texture(array, uv).depth(at.armMap).z)
        const s = texture(array, uv).depth(at[kind])
        return kind === 'colorMap' ? vec4(sRGBTransferEOTF(s.rgb), s.a) : s
      },
    }
  }
  return { texture: array, layers: plan.length, size: pxSize, anisotropy: aniso, set, dispose: () => array.dispose() }
}
