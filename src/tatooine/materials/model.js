// Models' materials on the node renderer: a glTF material (three's
// MeshStandardMaterial or MeshPhysicalMaterial from GLTFLoader, its maps KTX2
// or not) made a MeshPhysicalNodeMaterial with what the Houdini looks have on
// every surface: a detail normal up close, and wear (dust settled on what
// faces up, grime streaks running down the faces below, varnish), from the
// model's own wear masks where the weathering lane publishes them as vertex
// attributes (`_dust`, `_streak`, `_varnish`), from its form where it does not.
// A material with no colour map and a flat colour (a stand-in) wears one of
// the town's sets instead, so nothing is flat grey or white.
//
//   modelMaterial(gltfMaterial, { geometry, set, sets, detail, wear, quality }) -> MeshPhysicalNodeMaterial
//   townMaterial(set, { sets, tint, quality })                               -> MeshPhysicalNodeMaterial
//
// `sets`: { name: { colorh, normal, arm, metres, meanLinear } } (textures.js's loadSet plus index.json's numbers).

import { MeshPhysicalNodeMaterial } from 'three/webgpu'
import {
  abs,
  attribute,
  cameraPosition,
  cameraViewMatrix,
  clamp,
  float,
  mix,
  mx_fractal_noise_float,
  mx_noise_float,
  normalize,
  normalView,
  normalWorld,
  positionWorld,
  sign,
  smoothstep,
  texture,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import { flipGreen } from './hex.js'
import { TOWN_PALETTE, flatColour, greyOrWhite, townSetFor } from './modelKinds.js'

import { ALBEDO } from '../land/albedo.js'

// The weathering lane's suggested colours (as ground.js), linear.
const DUST = ALBEDO.sand
const STREAK = [0.6, 0.55, 0.5]
const VARNISH = [0.46, 0.39, 0.33]

/** A set's colour (over its mean), normal and ARM read from three sides at its width, world space. */
function triplanarSet(set, P, N, scale = 1) {
  const w = set.metres * scale
  const a = abs(N)
  const a4 = a.mul(a).mul(a).mul(a)
  const ws = a4.div(a4.x.add(a4.y).add(a4.z))
  const planes = [vec2(P.z, P.y), vec2(P.x, P.z), vec2(P.x, P.y)]
  let c = vec3(0)
  let n = vec3(0)
  let arm = vec3(0)
  planes.forEach((p, j) => {
    const uvj = p.div(w).add(vec2(0.37 * (j + 1), 0.61 * (j + 1)))
    const wj = [ws.x, ws.y, ws.z][j]
    c = c.add(texture(set.colorh, uvj).rgb.mul(wj))
    arm = arm.add(texture(set.arm, uvj).rgb.mul(wj))
    const tn = flipGreen(texture(set.normal, uvj).xyz)
    const sg = sign([N.x, N.y, N.z][j])
    const wn = j === 0 ? vec3(tn.z.mul(sg), tn.y, tn.x) : j === 1 ? vec3(tn.x, tn.z.mul(sg), tn.y) : vec3(tn.x, tn.y, tn.z.mul(sg))
    n = n.add(wn.mul(wj))
  })
  return { colour: c, normal: normalize(n.add(N)), arm }
}

/** Wear over `colour` on a surface of world normal N: dust on tops, streaks down faces, varnish. */
export function wearNodes({ colour, N, P, geometry = null, wear = {} }) {
  const has = (name) => !!geometry?.attributes?.[name]
  const ny = N.y
  // dust: on what faces up, in patches of a metre or two (the weathering lane's 6-45 m patches are the ground's)
  const patch = smoothstep(-0.2, 0.5, mx_fractal_noise_float(P.mul(0.7), 3, 2, 0.5))
  const dust = has('_dust') ? attribute('_dust', 'float') : smoothstep(0.55, 0.95, ny).mul(patch).mul(wear.dust ?? 0.55)
  // streaks: grime run down a face from what stands above, long and thin
  const run = mx_noise_float(vec3(P.x.mul(6), P.y.mul(0.35), P.z.mul(6))).mul(0.5).add(0.5)
  const face = smoothstep(0.6, 0.1, abs(ny))
  const streak = has('_streak') ? attribute('_streak', 'float') : smoothstep(0.55, 0.85, run).mul(face).mul(wear.streak ?? 0.5)
  const varnish = has('_varnish') ? attribute('_varnish', 'float') : float(wear.varnish ?? 0)
  let c = colour.mul(mix(vec3(1), vec3(...STREAK), clamp(streak, 0, 1)))
  c = c.mul(mix(vec3(1), vec3(...VARNISH), clamp(varnish, 0, 1).mul(0.7)))
  // Warm ground-bounce radiosity on downward-facing undersides (BF2 Geonosis / RDR2 desert bounce)
  const underside = smoothstep(0.18, -0.55, ny)
  c = mix(c, c.add(vec3(...DUST).mul(0.14)), underside.mul(0.55))
  // Optional Frostbite terrain-to-mesh ground contact blend over bottom 0.0-1.6 m above terrain
  let contactDust = clamp(dust, 0, 1)
  if (wear.groundHeight) {
    const above = P.y.sub(wear.groundHeight)
    const skirt = smoothstep(1.5, -0.05, above.add(patch.mul(0.45))).mul(0.75)
    contactDust = contactDust.max(skirt)
  }
  c = mix(c, vec3(...DUST), contactDust)
  return { colour: c, dust: contactDust }
}

/** A detail normal from a set, fading out by `fadeM`, on top of a view-space normal. */
function detailOnto(nView, set, P, N, dist, fadeM = 15) {
  if (!set) return nView
  const t = triplanarSet(set, P, N, 0.5)
  const dView = normalize(cameraViewMatrix.mul(vec4(t.normal.sub(N), 0)).xyz)
  const k = smoothstep(fadeM, fadeM * 0.3, dist).mul(0.5)
  return normalize(nView.add(dView.mul(k)))
}

export function modelMaterial(src, opts = {}) {
  const { geometry = null, sets = {}, wear = {}, detail = null } = opts
  const P = positionWorld
  const N = normalWorld
  const dist = P.sub(cameraPosition).length()
  const mat = new MeshPhysicalNodeMaterial()
  mat.name = src?.name ?? 'tatooine-model'
  // keep everything three's own setup reads from the source: maps, factors, sides, alpha
  for (const k of ['map', 'normalMap', 'normalScale', 'roughnessMap', 'metalnessMap', 'aoMap', 'aoMapIntensity', 'emissiveMap', 'emissive', 'emissiveIntensity',
    'alphaMap', 'transparent', 'opacity', 'alphaTest', 'side', 'vertexColors', 'color', 'roughness', 'metalness', 'envMapIntensity']) {
    if (src?.[k] !== undefined && src[k] !== null) mat[k] = src[k]?.isColor || src[k]?.isVector2 ? src[k].clone() : src[k]
  }
  mat.ior = 1.5
  if (src?.isMeshPhysicalMaterial) {
    for (const k of ['ior', 'specularIntensity', 'specularColor', 'sheen', 'sheenColor', 'clearcoat', 'transmission']) if (src[k] !== undefined) mat[k] = src[k]?.isColor ? src[k].clone() : src[k]
  }

  // the base colour: the map's, or a town set's where it is a flat stand-in
  let colour
  const flat = flatColour(src)
  const setName = flat ? (opts.set ?? townSetFor(src?.name ?? '', flat)) : null
  const fallback = setName ? sets[setName] : null
  if (fallback) {
    const t = triplanarSet(fallback, P, N)
    // a flat grey or white stand-in takes its set's measured colour, not its own
    const target = greyOrWhite(flat) ? (TOWN_PALETTE[setName] ?? fallback.meanLinear ?? flat) : flat
    const tint = vec3(...target.map((v, i) => v / Math.max(1e-3, fallback.meanLinear?.[i] ?? 0.3)))
    colour = t.colour.mul(tint)
    mat.map = null
    mat.roughnessNode = clamp(t.arm.y, 0.3, 1)
    mat.metalnessNode = clamp(t.arm.z, 0, 1)
  } else {
    const base = src?.map ? texture(src.map, uv()).rgb : vec3(1)
    colour = base.mul(src?.color ? vec3(src.color.r, src.color.g, src.color.b) : vec3(1))
    if (src?.vertexColors) colour = colour.mul(attribute('color', 'vec3'))
  }
  const worn = wearNodes({ colour, N, P, geometry, wear })
  mat.colorNode = vec4(clamp(worn.colour, 0.02, 0.9), src?.map ? texture(src.map, uv()).a.mul(src?.opacity ?? 1) : float(src?.opacity ?? 1))
  // dust is matte
  if (!fallback) mat.roughnessNode = mix(src?.roughnessMap ? texture(src.roughnessMap, uv()).g.mul(src.roughness ?? 1) : float(src?.roughness ?? 0.8), float(0.95), worn.dust)
  const dset = detail ? sets[detail] : null
  if (dset) mat.normalNode = detailOnto(normalView, dset, P, N, dist)
  mat.userData.albedoNode = worn.colour
  mat.userData.flat = !!flat && !fallback
  return mat
}

/** A town surface (adobe, stucco, painted or bare metal) from its set, triplanar at its width, tinted, worn. */
export function townMaterial(name, { sets = {}, tint = TOWN_PALETTE[name] ?? null, wear = {} } = {}) {
  const set = sets[name]
  if (!set) throw new Error(`townMaterial: no set ${name}`)
  const P = positionWorld
  const N = normalWorld
  const t = triplanarSet(set, P, N)
  const k = tint ? vec3(...tint.map((v, i) => v / Math.max(1e-3, set.meanLinear?.[i] ?? 0.3))) : vec3(1)
  const worn = wearNodes({ colour: t.colour.mul(k), N, P, wear })
  const mat = new MeshPhysicalNodeMaterial()
  mat.name = `tatooine-${name}`
  mat.colorNode = vec4(clamp(worn.colour, 0.02, 0.9), 1)
  mat.roughnessNode = mix(clamp(t.arm.y, 0.25, 1), float(0.95), worn.dust)
  mat.metalnessNode = clamp(t.arm.z, 0, 1).mul(worn.dust.oneMinus())
  mat.aoNode = clamp(t.arm.x, 0.3, 1)
  mat.normalNode = normalize(cameraViewMatrix.mul(vec4(t.normal, 0)).xyz)
  mat.userData.albedoNode = worn.colour
  return mat
}

