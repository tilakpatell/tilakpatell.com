// The ecology's surfaces, all pure-TSL node materials (+0 raw GLSL): banded
// sandstone under blown sand, bone, scrub, metal, cloth in the wind, embers,
// heat and dust. Every surface accepts optional scanned PBR maps (colorMap,
// normalMap, armMap) sampled triplanarly in stage space (positionWorld + ORIGIN)
// and falls back cleanly to procedural TSL when run headless without textures.

import {
  Color, DoubleSide, MeshBasicNodeMaterial, MeshStandardNodeMaterial, RepeatWrapping, SRGBColorSpace, TextureLoader,
} from 'three/webgpu'
import {
  abs, attribute, cameraViewMatrix, clamp, float, mix, mx_noise_float, normalMap, normalize, normalView,
  normalWorld, positionLocal, positionWorld, sign, sin, smoothstep, texture, uniform, uv, vec2, vec3, vec4,
} from 'three/tsl'
import { ORIGIN } from '../world/origin.js'
import { WIND_DIR } from './desertGeology.js'

const rgb = (hex) => {
  const c = new Color(hex)
  return vec3(c.r, c.g, c.b)
}

const stagePos = () => positionWorld.add(ORIGIN)
const viewNormal = (worldN) => normalize(cameraViewMatrix.mul(vec4(worldN, 0)).xyz)

function triplanarPbr(maps, P, N, tileM = 2.8, normalStrength = 0.85) {
  if (!maps?.colorMap && !maps?.normalMap && !maps?.armMap) return null
  const a = abs(N)
  const a4 = a.mul(a).mul(a).mul(a)
  const ws = a4.div(a4.x.add(a4.y).add(a4.z).max(1e-5))
  const planes = [vec2(P.z, P.y), vec2(P.x, P.z), vec2(P.x, P.y)]
  const weights = [ws.x, ws.y, ws.z]
  let colour = maps.colorMap ? vec3(0) : null
  let arm = maps.armMap ? vec3(0) : null
  let nSum = maps.normalMap ? vec3(0) : null
  planes.forEach((p, j) => {
    const uvj = p.div(tileM).add(vec2(0.37 * (j + 1), 0.61 * (j + 1)))
    const wj = weights[j]
    if (colour) colour = colour.add(texture(maps.colorMap, uvj).rgb.mul(wj))
    if (arm) arm = arm.add(texture(maps.armMap, uvj).rgb.mul(wj))
    if (nSum) {
      const tn = texture(maps.normalMap, uvj).xyz.mul(2).sub(1)
      const sg = sign([N.x, N.y, N.z][j])
      const wn = j === 0 ? vec3(tn.z.mul(sg), tn.y, tn.x)
        : j === 1 ? vec3(tn.x, tn.z.mul(sg), tn.y)
        : vec3(tn.x, tn.y, tn.z.mul(sg))
      nSum = nSum.add(wn.mul(wj))
    }
  })
  return {
    colour,
    arm,
    normal: nSum ? normalize(mix(N, normalize(nSum), normalStrength)) : null,
  }
}

export function createSandstoneRockMaterial({
  light = 0xc69464, dark = 0x8b5839, varnish = 0x4b2f21, dust = 0xdcb886,
  strataFrequency = 3.2, maps = null, tileM = 2.6,
} = {}) {
  const material = new MeshStandardNodeMaterial({ metalness: 0, vertexColors: true })
  const P = stagePos()
  const N = normalize(normalWorld)
  const grain = mx_noise_float(P.mul(2.8))
  const warp = mx_noise_float(P.mul(0.2))
  // sedimentary beds lie level across the canyon in stage height
  const beds = sin(P.y.mul(strataFrequency).add(warp.mul(2.6)))
  const fine = sin(P.y.mul(strataFrequency * 3.9).add(warp.mul(5.2)))
  const strata = smoothstep(-0.65, 0.65, beds.add(fine.mul(0.35)))
  let stone = mix(rgb(dark), rgb(light), strata)
  const pbr = triplanarPbr(maps, P, N, tileM, 0.92)
  if (pbr?.colour) stone = mix(stone, pbr.colour.mul(mix(vec3(0.76, 0.7, 0.64), vec3(1.18, 1.12, 1.04), strata)), 0.76)
  // desert varnish streaks down steep faces
  const streak = mx_noise_float(vec3(P.x.mul(1.35), P.y.mul(0.22), P.z.mul(1.35)))
  const steep = smoothstep(0.55, 0.05, abs(N.y))
  const varnished = mix(stone, rgb(varnish), steep.mul(smoothstep(0.05, 0.6, streak)).mul(0.65))
  // blown sand settles on upward-facing ledges
  const sand = smoothstep(0.55, 0.92, N.y.add(grain.mul(0.09)))
  material.colorNode = mix(varnished.mul(grain.mul(0.08).add(0.98)), rgb(dust), sand.mul(0.78))
  material.roughnessNode = pbr?.arm
    ? mix(clamp(pbr.arm.y, 0.58, 0.98), float(0.95), sand.mul(0.75))
    : clamp(float(0.88).add(grain.mul(0.06)), 0.72, 0.98)
  if (pbr?.arm) material.aoNode = clamp(pbr.arm.x, 0.35, 1)
  if (pbr?.normal) material.normalNode = viewNormal(pbr.normal)
  material.name = 'tatooine_sandstone_strata'
  return material
}

function weathered({ name, base, stain, scale, roughness, metalness = 0, side, maps = null, tileM = 1.6, texWeight = 0.62 }) {
  const material = new MeshStandardNodeMaterial({ metalness, roughness, vertexColors: true })
  if (side !== undefined) material.side = side
  const P = stagePos()
  const N = normalize(normalWorld)
  const blotch = smoothstep(-0.2, 0.7, mx_noise_float(P.mul(scale)))
  let colour = mix(rgb(base), rgb(stain), blotch)
  const pbr = triplanarPbr(maps, P, N, tileM, 0.72)
  if (pbr?.colour) colour = mix(colour, colour.mul(pbr.colour.mul(1.35)), texWeight)
  const dust = smoothstep(0.62, 0.94, N.y).mul(0.28)
  material.colorNode = mix(colour, rgb(0xd7b380), dust)
  if (pbr?.arm) {
    material.roughnessNode = mix(clamp(pbr.arm.y.mul(roughness / 0.8), 0.28, 0.98), float(0.95), dust)
    if (metalness > 0) material.metalnessNode = clamp(pbr.arm.z.mul(0.6).add(metalness * 0.5), 0, 0.92).mul(dust.oneMinus())
    material.aoNode = clamp(pbr.arm.x, 0.35, 1)
  }
  if (pbr?.normal) material.normalNode = viewNormal(pbr.normal)
  material.name = name
  return material
}

// Geometries carry their own vertex colours; these apply PBR maps and desert wear.
export const createBleachedBoneMaterial = ({ maps = null } = {}) =>
  weathered({ name: 'tatooine_bleached_bone', base: 0xffffff, stain: 0xd2bd96, scale: 2.2, roughness: 0.76, maps, tileM: 1.2, texWeight: 0.45 })

export const createDesertScrubMaterial = ({ maps = null } = {}) =>
  weathered({ name: 'tatooine_dry_scrub', base: 0xffffff, stain: 0xa88f64, scale: 3.1, roughness: 0.94, maps, tileM: 0.9, texWeight: 0.5 })

export const createVaporatorMetalMaterial = ({ maps = null } = {}) =>
  weathered({ name: 'tatooine_vaporator_metal', base: 0xffffff, stain: 0x9a7a58, scale: 1.4, roughness: 0.52, metalness: 0.62, maps, tileM: 1.4, texWeight: 0.68 })

export const createCargoCrateMaterial = ({ maps = null } = {}) =>
  weathered({ name: 'tatooine_cargo_crate', base: 0xffffff, stain: 0x8b6e4b, scale: 1.9, roughness: 0.64, metalness: 0.38, maps, tileM: 1.1, texWeight: 0.7 })

export const createBrazierBowlMaterial = ({ maps = null } = {}) =>
  weathered({ name: 'tatooine_brazier_bowl', base: 0xffffff, stain: 0x4b3526, scale: 2.4, roughness: 0.54, metalness: 0.74, side: DoubleSide, maps, tileM: 0.85, texWeight: 0.65 })

export function createWindAwningMaterial({ tintHex = 0xd07c4f, windSpeed = 2.4, windStrength = 0.16, maps = null } = {}) {
  const uniforms = { uTime: uniform(0), uWindStrength: uniform(windStrength), uWindSpeed: uniform(windSpeed) }
  const material = new MeshStandardNodeMaterial({ metalness: 0, roughness: 0.9, side: DoubleSide, vertexColors: true })
  const pin = attribute('aWindPin', 'float')
  const cloth = attribute('aCloth', 'float')
  const P = stagePos()
  // one travelling wave across the market so neighbouring stalls ripple together
  const along = positionLocal.x.mul(WIND_DIR[0]).add(positionLocal.z.mul(WIND_DIR[1]))
  const phase = along.mul(1.7).sub(uniforms.uTime.mul(uniforms.uWindSpeed))
  const wave = sin(phase).add(sin(phase.mul(2.3).add(1.1)).mul(0.4))
  const push = pin.mul(uniforms.uWindStrength).mul(wave)
  material.positionNode = positionLocal.add(vec3(push.mul(WIND_DIR[0] * 0.35), push, push.mul(WIND_DIR[1] * 0.35)))
  const clothUv = uv().mul(vec2(5.5, 4.0))
  const weave = sin(clothUv.x.mul(42)).mul(sin(clothUv.y.mul(42))).mul(0.05).add(0.98)
  const grain = mx_noise_float(P.mul(4.5)).mul(0.09).add(0.96)
  let fabric = rgb(tintHex).mul(weave).mul(grain)
  if (maps?.colorMap) fabric = mix(fabric, fabric.mul(texture(maps.colorMap, clothUv).rgb.mul(1.3)), 0.55)
  const fade = smoothstep(-0.3, 0.7, mx_noise_float(P.mul(0.8))).mul(0.22)
  fabric = mix(fabric, rgb(0xe4c79e), fade)
  material.colorNode = mix(vec3(0.92, 0.88, 0.82), fabric, cloth)
  if (maps?.normalMap) material.normalNode = normalMap(texture(maps.normalMap, clothUv), vec2(0.5))
  material.name = 'tatooine_wind_awning'
  return { material, uniforms }
}

export function createBrazierEmberMaterial() {
  const uniforms = { uTime: uniform(0) }
  const material = new MeshStandardNodeMaterial({ roughness: 1, metalness: 0 })
  const P = stagePos()
  const coals = mx_noise_float(P.mul(14).add(vec3(0, uniforms.uTime.mul(-0.8), 0)))
  const flicker = sin(uniforms.uTime.mul(9.3).add(P.x.mul(1.7)))
    .add(sin(uniforms.uTime.mul(15.7).add(P.z.mul(2.9))).mul(0.5))
  material.colorNode = rgb(0x1d120c)
  material.emissiveNode = mix(rgb(0x7a1600), rgb(0xff9224), smoothstep(-0.3, 0.6, coals)).mul(flicker.mul(0.32).add(2.6))
  material.name = 'tatooine_brazier_ember'
  return { material, uniforms }
}

export function createHeatHazePlumeMaterial() {
  const uniforms = { uTime: uniform(0) }
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: DoubleSide })
  const P = stagePos()
  const rise = uv().y
  const swirl = mx_noise_float(vec3(P.x.mul(2.4), P.y.mul(2.1).sub(uniforms.uTime.mul(1.9)), P.z.mul(2.4)))
  material.positionNode = positionLocal.add(vec3(swirl.mul(0.12), 0, swirl.mul(-0.09)).mul(rise))
  material.colorNode = rgb(0xffc98a)
  material.opacityNode = smoothstep(0.0, 0.12, rise).mul(rise.oneMinus()).mul(smoothstep(-0.1, 0.7, swirl))
    .mul(normalView.z.abs()).mul(0.24)
  material.name = 'tatooine_heat_haze'
  return { material, uniforms }
}

/** Soft puffs of thrown sand; the geometry carries each one's aAlpha. */
export function createDustWakeMaterial({ tintHex = 0xd4ae7c } = {}) {
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
  material.colorNode = rgb(tintHex).mul(mx_noise_float(stagePos().mul(1.8)).mul(0.18).add(0.95))
  material.opacityNode = attribute('aAlpha', 'float').mul(normalView.z.abs().pow(2.2))
  material.name = 'tatooine_dust_wake'
  return material
}

const SET_DIRS = Object.freeze({
  rock: 'sandstone',
  bone: 'stucco',
  scrub: 'rubble',
  vaporator: 'baremetal',
  crate: 'paintedmetal',
  brazier: 'baremetal',
  awning: 'adobe',
})

function configureTex(tex, isColor, anisotropy) {
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.colorSpace = isColor ? SRGBColorSpace : tex.colorSpace
  tex.anisotropy = anisotropy
  tex.needsUpdate = true
  return tex
}

/** Load CC0 PBR WebP texture sets from `base` (e.g. `/textures/tatooine/`). Never throws. */
export async function loadEcologyTextures(base, { quality = '1k', loader = new TextureLoader(), anisotropy = 8 } = {}) {
  const root = String(base).replace(/\/+$/, '')
  const suffix = quality === '2k' ? '.2k.webp' : '.1k.webp'
  const unique = [...new Set(Object.values(SET_DIRS))]
  const loaded = new Map()
  const loadOne = (url, isColor) => loader.loadAsync(url).then((t) => configureTex(t, isColor, anisotropy)).catch(() => null)
  await Promise.all(unique.map(async (dir) => {
    const [colorMap, normalMapTex, armMap] = await Promise.all([
      loadOne(`${root}/${dir}/color${suffix}`, true),
      loadOne(`${root}/${dir}/normal${suffix}`, false),
      loadOne(`${root}/${dir}/arm${suffix}`, false),
    ])
    if (colorMap || normalMapTex || armMap) loaded.set(dir, { colorMap, normalMap: normalMapTex, armMap })
  }))
  const out = {}
  for (const [role, dir] of Object.entries(SET_DIRS)) {
    if (loaded.has(dir)) out[role] = loaded.get(dir)
  }
  return out
}
