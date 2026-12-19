// The ecology's surfaces, all pure-TSL node materials (+0 raw GLSL): banded
// sandstone under blown sand, bone, scrub, metal, cloth in the wind, embers,
// heat and dust. Every surface accepts optional scanned PBR maps (colorMap,
// normalMap, armMap) sampled triplanarly in stage space (positionWorld + ORIGIN)
// and falls back cleanly to procedural TSL when run headless without textures.

import {
  Color, DoubleSide, MeshBasicNodeMaterial, MeshStandardNodeMaterial, RepeatWrapping, SRGBColorSpace, TextureLoader,
} from 'three/webgpu'
import {
  abs, attribute, cameraViewMatrix, clamp, dot, float, mix, mx_noise_float, normalMap, normalize,
  normalView, normalWorld, positionLocal, positionWorld, sign, sin, smoothstep, texture, uniform, uv, vec2, vec3, vec4,
} from 'three/tsl'
import {
  bumpNormal, exposure, footprintFade, fracturedRock, quartzGlint, regionWind, windRipples, withGlint,
} from '../materials/weathering.js'
import { ALBEDO, ROCK_BEDS } from '../land/albedo.js'
import { ORIGIN } from '../world/origin.js'
import { WIND_DIR } from './desertGeology.js'

const rgb = (hex) => {
  const c = new Color(hex)
  return vec3(c.r, c.g, c.b)
}

// a measured linear albedo (land/albedo.js) as a node
const lin = (c) => vec3(c[0], c[1], c[2])

const stagePos = () => positionWorld.add(ORIGIN)
const viewNormal = (worldN) => normalize(cameraViewMatrix.mul(vec4(worldN, 0)).xyz)

// `maps`: a set's textures, or a reader over packed ones (world/groundLayers.js:
// `read(kind, uv)` and which maps it has), so the ground's cliffs share this.
export function triplanarPbr(maps, P, N, tileM = 2.8, normalStrength = 0.85) {
  if (!maps?.colorMap && !maps?.normalMap && !maps?.armMap) return null
  const read = maps.read ?? ((kind, uv) => texture(maps[kind], uv))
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
    if (colour) colour = colour.add(read('colorMap', uvj).rgb.mul(wj))
    if (arm) arm = arm.add(read('armMap', uvj).rgb.mul(wj))
    if (nSum) {
      const tn = read('normalMap', uvj).xyz.mul(2).sub(1)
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

// One sandstone, whatever carries it (a boulder, a crag, the ground's cliffs:
// world/standInGround.js), so a fallen block matches the face it fell from.
// Beds of uneven thickness lie level across the land in stage height, in
// cream, ochre, rust and a purple-brown, parted at their boundaries and cut by
// two sets of vertical joints into blocks (materials/weathering.js's
// fracturedRock), the relief bent into the normal. Then the weather, by cause:
// - desert varnish, the manganese and iron skin, darkest on old sheltered
//   faces, down the joints and under each hard bed's lip (`wear.varnish` adds
//   the weathering lane's where it is given);
// - wash streaks, where rain off a ledge runs down the face (`wear.streak`);
// - the wind's scour on the faces that meet it, from 250°: varnish stripped,
//   the stone paler and smoothed, fluted along the wind, hardest low down
//   where the blown sand flies (`foot` 0 at a rock's foot, 1 at its top);
// - ochre dust on what faces up (`wear.dust`).
// P: stage position; N: world normal. Returns { colour, roughness, ao, normal, varnish, ledge, scour }.
// `fractures: false` leaves out the beds' and joints' relief (the cheaper tiers).
export function sandstoneFace(P, N, { maps = null, tileM = 2.6, scale = 1, wind = regionWind(), foot = null, wear = {}, near = null, fractures = true } = {}) {
  const warp = mx_noise_float(P.mul(0.035)).mul(2.4).add(mx_noise_float(P.mul(0.21)).mul(0.5))
  const y = P.y.mul(scale)
  // three incommensurate beds: thick and thin layers, never a regular stripe
  const beds = sin(y.mul(0.83).add(warp)).add(sin(y.mul(2.27).add(warp.mul(1.3)).add(1.3)).mul(0.55))
    .add(sin(y.mul(6.1).add(warp.mul(1.7)).add(2.1)).mul(0.28))
  const hard = smoothstep(-0.15, 0.55, beds)
  const hue = smoothstep(-0.6, 0.6, sin(y.mul(0.31).add(warp.mul(0.6)).add(0.4)))
  const purple = smoothstep(0.55, 0.95, sin(y.mul(0.17).add(warp.mul(0.4)).add(2.6))).mul(0.55)
  // the beds differ a little in colour and much in how they weather: no candy stripes. All inside the
  // measured rocky sites' spread (land/albedo.js's ROCK_BEDS), so a cliff is dusty ochre, not brick
  let stone = mix(mix(lin(ROCK_BEDS.median), lin(ROCK_BEDS.pale), hard), lin(ROCK_BEDS.rust), hue.mul(0.5))
  stone = mix(stone, lin(ROCK_BEDS.purple), purple.mul(0.6))
  const grain = mx_noise_float(P.mul(3.1))
  const pbr = triplanarPbr(maps, P, N, tileM, 0.92)
  // a scan keeps its detail and loses its own exposure and tint: divided by its mean (its last mip)
  if (pbr?.colour) stone = stone.mul(pbr.colour.div((maps.mean ?? texture(maps.colorMap, vec2(0.5)).level(16).rgb).max(0.05)).clamp(0.45, 1.6))
  else stone = stone.mul(grain.mul(0.08).add(0.98))
  // the stone's own mottle, metres across, so no face is one flat colour
  stone = stone.mul(mx_noise_float(P.mul(0.7)).mul(0.07).add(mx_noise_float(P.mul(2.3)).mul(0.035)).add(1))

  // the fractures, faded where a pixel is coarser than the finest beds
  const close = near ?? footprintFade(vec2(P.x.add(P.y), P.z.add(P.y)), 0.25)
  // (`fractures` false: the beds' colours and the weather only, for the cheaper tiers)
  const fr0 = fractures ? fracturedRock(P, close) : { h: float(0), crack: float(0), parting: float(0) }
  const steep = smoothstep(0.62, 0.12, abs(N.y))
  // joints read on the upright faces; across a rounded top they are mostly closed and sanded over
  const fr = { ...fr0, crack: fr0.crack.mul(steep.mul(0.7).add(0.3)) }
  // the wind: the faces that meet it are blasted, hardest within a metre or so of the ground
  const ex = exposure(N, wind)
  const low = foot ? smoothstep(0.6, 0.05, foot) : float(0.4)
  const scour = ex.windward.mul(steep.mul(0.7).add(0.3)).mul(mix(float(0.3), float(1), low)).clamp(0, 1)
  const across = vec2(wind.y.negate(), wind.x)
  const flutes = sin(dot(vec2(P.x, P.z), across).mul(23).add(P.y.mul(3.1)).add(grain.mul(2.5))).mul(0.004).mul(scour).mul(close)
  const normal = bumpNormal(pbr?.normal ?? N, P, fr.h.add(flutes))

  // desert varnish: streaks that run down a steep face, densest under a hard bed's lip and down the joints
  const drip = smoothstep(0.08, 0.62, mx_noise_float(vec3(P.x.mul(1.4), P.y.mul(0.11), P.z.mul(1.4))))
  const fine = smoothstep(0.2, 0.8, mx_noise_float(vec3(P.x.mul(5.3), P.y.mul(0.42), P.z.mul(5.3))))
  const sheltered = mix(float(0.75), float(1.15), ex.lee)
  const lane = wear.varnish ? clamp(float(wear.varnish), 0, 1) : float(0)
  const varnish = steep.mul(drip.mul(0.75).add(fine.mul(0.35)).add(fr.crack.mul(0.45))).mul(mix(float(0.55), float(1), hard.oneMinus()))
    .mul(sheltered).add(lane.mul(0.6)).mul(scour.mul(0.9).oneMinus()).clamp(0, 0.88)
  // an iron rind where it is thin, manganese black-brown where it is old and dense
  stone = mix(stone, mix(lin(ROCK_BEDS.varnishThin), lin(ROCK_BEDS.varnishDense), smoothstep(0.35, 0.8, varnish)), varnish)
  // wash streaks: rain off each ledge, down the face below it
  const runs = smoothstep(0.5, 0.85, mx_noise_float(vec3(P.x.mul(2.3), P.y.mul(0.05), P.z.mul(2.3))))
  const streak = steep.mul(runs.mul(0.55).add(wear.streak ? clamp(float(wear.streak), 0, 1) : float(0))).mul(scour.oneMinus()).clamp(0, 0.75)
  stone = stone.mul(mix(vec3(1), vec3(0.7, 0.64, 0.58), streak))
  // scoured: fresh stone, paler and a little grey, where the sand has taken the skin off
  stone = mix(stone, stone.mul(1.14).add(vec3(0.03, 0.028, 0.024)), scour.mul(0.85))
  // cracks and partings hold shade and grit
  stone = stone.mul(fr.crack.mul(0.24).add(fr.parting.mul(0.08)).oneMinus())
  // sunlit ochre dust on everything that faces up
  const ledge = smoothstep(0.58, 0.9, N.y.add(grain.mul(0.08))).mul(scour.mul(0.5).oneMinus()).add(wear.dust ? clamp(float(wear.dust), 0, 1).mul(0.4) : float(0)).clamp(0, 1)
  const colour = mix(stone, lin(ALBEDO.sand), ledge.mul(0.8))
  const scanRough = pbr?.arm ? clamp(pbr.arm.y, 0.55, 0.98) : clamp(float(0.88).add(grain.mul(0.06)), 0.72, 0.98)
  // varnish is a thin manganese skin, a little glossy; scoured stone is smoothed; dust is matte
  const roughness = mix(mix(mix(scanRough, float(0.6), varnish), float(0.64), scour.mul(0.7)), float(0.95), ledge.mul(0.75))
  const ao = (pbr?.arm ? clamp(pbr.arm.x, 0.35, 1) : float(1)).mul(fr.crack.mul(0.4).add(fr.parting.mul(0.15)).oneMinus())
  return { colour, roughness, ao, normal, varnish, ledge, scour }
}

// Loose sand on a rock (the sand tails in its lee, aSand = 1): the ground's
// sand, rippled across the wind, with its glints.
function sandSkin(P, N) {
  const p = vec2(P.x, P.z)
  const rip = windRipples(p, regionWind())
  const n = bumpNormal(N, P, rip.h)
  const g = withGlint(n, float(0.9), quartzGlint(p))
  return { shade: rip.shade, normal: g.normal, roughness: g.roughness }
}

// The rocks' own (BatchedMesh): the sandstone above, and a skirt of the
// ground's sand where each meets the ground (aBase: 0 at the rock's foot, 1
// at its top), so no rock stands on the sand with a cut-out edge; deeper on
// its lee, where blown sand banks against it. A sand tail (aSand 1) is sand
// all through.
export function createSandstoneRockMaterial({ maps = null, tileM = 2.6, dust = ALBEDO.sand } = {}) {
  const material = new MeshStandardNodeMaterial({ metalness: 0, vertexColors: true })
  const P = stagePos()
  const N = normalize(normalWorld)
  const foot = attribute('aBase', 'float')
  const loose = attribute('aSand', 'float')
  const face = sandstoneFace(P, N, { maps, tileM, foot })
  const lee = exposure(N, regionWind()).lee
  const skirt = smoothstep(lee.mul(0.14).add(0.44), 0.16, foot.add(mx_noise_float(P.mul(1.7)).mul(0.09))).max(loose)
  const sand = sandSkin(P, N)
  material.colorNode = mix(face.colour, lin(dust).mul(sand.shade), skirt.mul(mix(float(0.82), float(1), loose)))
  material.roughnessNode = mix(face.roughness, sand.roughness, skirt)
  material.aoNode = mix(face.ao, float(1), skirt)
  material.normalNode = viewNormal(normalize(mix(face.normal, sand.normal, skirt.mul(mix(float(0.6), float(1), loose)))))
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

/**
 * Soft puffs of thrown sand; the geometry carries each one's aAlpha. Noise at
 * two sizes eats each puff's edge and thins its middle, so a puff reads as
 * blown dust and never as a ball.
 */
export function createDustWakeMaterial({ tintHex = 0xd4ae7c } = {}) {
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
  const P = stagePos()
  material.colorNode = rgb(tintHex).mul(mx_noise_float(P.mul(1.8)).mul(0.18).add(0.95))
  const wisp = smoothstep(-0.15, 0.75, mx_noise_float(P.mul(0.9)).add(mx_noise_float(P.mul(3.4)).mul(0.45)))
  material.opacityNode = attribute('aAlpha', 'float').mul(normalView.z.abs().pow(3)).mul(wisp)
  material.name = 'tatooine_dust_wake'
  return material
}

// (the rocks and the ground's cliffs share one fractured sandstone: Poly Haven's sandstone_cracks, `outcrop`)
const SET_DIRS = Object.freeze({
  rock: 'outcrop',
  bone: 'stucco',
  scrub: 'rubble',
  vaporator: 'baremetal',
  crate: 'paintedmetal',
  brazier: 'baremetal',
  awning: 'adobe',
  // the ground's floor (world/standInGround.js): its sand, the wind's ripples, the packed flats
  sand: 'sand',
  ripples: 'ripples',
  hardpan: 'hardpan',
})

const HEIGHT_SETS = new Set(['ripples'])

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
    // the ripples' relief, for the ground's parallax
    const heightMap = HEIGHT_SETS.has(dir) ? await loadOne(`${root}/${dir}/height${suffix}`, false) : null
    if (colorMap || normalMapTex || armMap) loaded.set(dir, { colorMap, normalMap: normalMapTex, armMap, heightMap })
  }))
  const out = {}
  for (const [role, dir] of Object.entries(SET_DIRS)) {
    if (loaded.has(dir)) out[role] = loaded.get(dir)
  }
  return out
}
