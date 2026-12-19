// Textures the ground reads without a sampler. A WebGPU fragment stage has
// 16 samplers, the ground's material needs most of them for its surface sets
// and the light's shadows, and three binds a sampler beside every filterable
// texture even when it is only read by textureLoad. So the land's masks and
// its baked light are packed RGBA8 into one 32-bit unsigned integer a texel
// (an integer texture is never filterable, so it takes no sampler) and read
// bilinearly by hand.
//
//   packedTexture(rgba, width, height)        a DataTexture of rgba (Uint8Array, 4 bytes a texel) as r32uint
//   packedArray(width, height, layers)         an empty DataArrayTexture of the same kind
//   unpack(uintNode) → vec4 0..1               R the low byte
//   bilinearLoad(tex, uv, texels, layer?)      uv 0..1 over `texels` texels, texel k centred at (k + 0.5) / texels
//   gridMasksLoad({ textures, channels, frame }, x, z)   site-materials' gridMasks over packed textures

import { DataArrayTexture, DataTexture, NearestFilter, RedIntegerFormat, UnsignedIntType } from 'three'
import { clamp, float, floor, int, ivec2, mix, smoothstep, textureLoad, vec2, vec4 } from 'three/tsl'

const asUint = (rgba) => new Uint32Array(rgba.buffer, rgba.byteOffset, rgba.byteLength >> 2)

function asPacked(t) {
  t.format = RedIntegerFormat
  t.type = UnsignedIntType
  t.minFilter = t.magFilter = NearestFilter
  t.generateMipmaps = false
  t.flipY = false
  t.needsUpdate = true
  return t
}

export const packedTexture = (rgba, width, height) => asPacked(new DataTexture(asUint(rgba), width, height))

export const packedArray = (width, height, layers) => asPacked(new DataArrayTexture(new Uint32Array(width * height * layers), width, height, layers))

export function unpack(v) {
  return vec4(float(v.bitAnd(255)), float(v.shiftRight(8).bitAnd(255)), float(v.shiftRight(16).bitAnd(255)), float(v.shiftRight(24).bitAnd(255))).div(255)
}

export function bilinearLoad(tex, uv, texels, layer = null) {
  const p = uv.mul(texels).sub(0.5)
  const f = p.sub(floor(p))
  const i0 = clamp(floor(p), 0, texels - 1)
  const i1 = clamp(floor(p).add(1), 0, texels - 1)
  const at = (x, y) => {
    const n = textureLoad(tex, ivec2(int(x), int(y)))
    return unpack((layer === null ? n : n.depth(layer)).x)
  }
  const a = mix(at(i0.x, i0.y), at(i1.x, i0.y), f.x)
  const b = mix(at(i0.x, i1.y), at(i1.x, i1.y), f.x)
  return mix(a, b, f.y)
}

export function gridMasksLoad({ textures, channels, frame }, x, z) {
  const n = frame.texels
  const uv = vec2(x.sub(frame.x0).div(frame.step).add(0.5).div(n), z.add(frame.north1).div(frame.step).add(0.5).div(n))
  const masks = {}
  for (const [key, names] of Object.entries(channels)) {
    const tex = textures[key]
    if (!tex) continue
    const v = bilinearLoad(tex, uv, tex.image?.width ?? n)
    names.forEach((name, i) => {
      if (name) masks[name] = v['xyzw'[i]]
    })
  }
  const e = float(8 / n)
  const inside = smoothstep(0, e, uv.x).mul(smoothstep(0, e, uv.x.oneMinus())).mul(smoothstep(0, e, uv.y)).mul(smoothstep(0, e, uv.y.oneMinus()))
  return { masks, inside }
}
