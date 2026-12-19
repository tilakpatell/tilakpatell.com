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

const decode = (v) => {
  const c = v / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

/** The layers for the sets present: [{ set, kind }] in order. Pure. */
export function groundLayerPlan(sets) {
  const plan = []
  for (const set of GROUND_SETS) for (const kind of KINDS) if (sets?.[set]?.[kind]?.image) plan.push({ set, kind })
  return plan
}

/** An sRGB RGBA8 image's mean in linear light, over every `stride`th pixel: [r, g, b]. Pure. */
export function meanLinear(rgba, stride = 4) {
  const sum = [0, 0, 0]
  let count = 0
  for (let k = 0; k + 3 < rgba.length; k += 4 * stride) {
    sum[0] += decode(rgba[k])
    sum[1] += decode(rgba[k + 1])
    sum[2] += decode(rgba[k + 2])
    count++
  }
  return sum.map((s) => (count ? s / count : 0))
}

function pixels(image, size) {
  const canvas = new OffscreenCanvas(size, size)
  const g = canvas.getContext('2d', { willReadFrequently: true })
  g.imageSmoothingQuality = 'high'
  g.drawImage(image, 0, 0, size, size)
  return g.getImageData(0, 0, size, size).data
}

/**
 * Packs the ecology's scans (its `textures`) for the ground. Returns null where
 * there is no canvas to read them with, or nothing to pack; else
 * `{ texture, layers, set(name), dispose() }`, where `set(name)` is what
 * ecologyMaterials.js's triplanarPbr and sandstoneFace take for `maps`:
 * `read(kind, uv)` (colour decoded to linear), `mean` (its colour's mean, a
 * vec3 node) and which maps it has.
 */
export function packGroundLayers(sets, { size = 1024, anisotropy = 16 } = {}) {
  if (typeof OffscreenCanvas === 'undefined') return null
  const plan = groundLayerPlan(sets)
  if (!plan.length) return null
  const layer = size * size * 4
  const data = new Uint8Array(layer * plan.length)
  const means = {}
  plan.forEach(({ set, kind }, i) => {
    const px = pixels(sets[set][kind].image, size)
    if (set === 'ripples' && kind === 'armMap' && sets.ripples.heightMap?.image) {
      const h = pixels(sets.ripples.heightMap.image, size)
      for (let k = 2; k < px.length; k += 4) px[k] = h[k - 2]
    }
    data.set(px, i * layer)
    if (kind === 'colorMap') means[set] = meanLinear(px)
  })
  const array = new DataArrayTexture(data, size, size, plan.length)
  array.format = RGBAFormat
  array.type = UnsignedByteType
  array.colorSpace = NoColorSpace
  array.wrapS = array.wrapT = RepeatWrapping
  array.minFilter = LinearMipmapLinearFilter
  array.magFilter = LinearFilter
  array.generateMipmaps = true
  array.anisotropy = anisotropy
  array.needsUpdate = true

  const index = (set, kind) => plan.findIndex((p) => p.set === set && p.kind === kind)
  const set = (name) => {
    const at = Object.fromEntries(KINDS.map((kind) => [kind, index(name, kind)]))
    if (KINDS.every((kind) => at[kind] < 0)) return null
    return {
      colorMap: at.colorMap >= 0,
      normalMap: at.normalMap >= 0,
      armMap: at.armMap >= 0,
      // the ripples' relief, in the blue of their ARM
      heightMap: name === 'ripples' && at.armMap >= 0 && Boolean(sets.ripples?.heightMap?.image),
      mean: means[name] ? vec3(...means[name]) : null,
      read(kind, uv) {
        if (kind === 'heightMap') return vec4(texture(array, uv).depth(at.armMap).z)
        const s = texture(array, uv).depth(at[kind])
        return kind === 'colorMap' ? vec4(sRGBTransferEOTF(s.rgb), s.a) : s
      },
    }
  }
  return { texture: array, layers: plan.length, set, dispose: () => array.dispose() }
}
