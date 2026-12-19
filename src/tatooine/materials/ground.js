// The ground's node material: the land made of what Houdini's binding makes
// it of (binding.py, surfaces/binding_<place>), in TSL for three's node
// renderer. recipe.js holds the numbers and the sums; this builds the graph.
//
//   groundMaterial(ctx, assets?) -> MeshPhysicalNodeMaterial
//
// ctx (site-terrain gives it, notes/site-contract.md): TSL nodes
//   positionWorld  the stage frame's position, metres (x east, y up, z = -north), before the land is bent
//   normalWorld    the true surface's unit normal
//   faceNormal     optional: the drawn triangle's own normal; the rock's triplanar and slope read it where given
//   masks          { name: float node 0..1 } (masks.js's gridMasks/layeredMasks): rock, pavement, gravel,
//                  sand, silt, talus, ledge, varnish, deposit, fresh, salt; the wear's dust, wearVarnish,
//                  streak, drift; optionally windEast, windNorth, the local wind as (v + 1) / 2 (a planet
//                  tile's wind, land/v003Surface.js). A mask not given is 0; with no wind given, the
//                  region's (air/wind.js, from 250°) turned by the slope.
//   ao             occlusion, 0..1 (optional)
//   distance       metres from the camera (optional; from cameraPosition otherwise)
//   relief         optional: ({ top, layer, height }) -> top shifted by parallax (site-terrain's
//                  land/relief.js groundRelief); every loose-ground read then sees the strongest set stand
// assets: loadGroundAssets()'s, or the last loaded.
//
// What it draws, in order (each from a cause, as the binding):
// 1. Loose ground: three looks (pavement, rippled sand, the cap's top) by their
//    masks, each detailed with the bucket's sets (pavement, gravel by its mask,
//    rubble on talus, hardpan on deposits; sand, lag on silt, ripples on its
//    luminance; outcrop, mudstone where fresh), salt crust and its damp margin
//    over all of it. The strongest sets are read hex-tiled at their scanned
//    width and blended by their own heights, so a border runs round stones and
//    ripples. A set's colour moves its look's measured palette colour by its
//    own over its mean, so the palette holds on average.
// 2. Colour at tens of metres (two scans read wide, multiplied) and at 50-500 m
//    (dark varnished and pale wind-laid patches), the land's varnish and fresh
//    breaks.
// 3. Rock where the face is steep: the bed's colour from the binding's rock
//    column by height, its laminae and joint blocks shifting a scan read from
//    three sides (triplanar, so nothing stretches down a face), two sets a
//    hardness, the badlands' rilled clay on soft beds' gentler slopes.
// 4. Wear: dust on what faces up, drift sand in the lees, varnish and streaks
//    on the faces, the wind's scour on the faces that meet it (stripped of
//    varnish, paler, smoothed), the rock's beds parted and its joints open
//    (materials/weathering.js's fracturedRock).
// 5. Detail normals: each set's own, and up close the strongest at a quarter
//    of its scale, fading out by 12 m; near the eye the wind's own ripples,
//    square to the local wind, each loose ground's small relief (salt ridges,
//    crazed hardpan, mud cracks, a pebble pavement) and the sand's glints.
//    The ripple scan is read in the wind's frame, its crests across it.

import * as THREE from 'three'
import { MeshPhysicalNodeMaterial } from 'three/webgpu'
import {
  abs,
  cameraPosition,
  cameraViewMatrix,
  dFdx,
  dFdy,
  clamp,
  dot,
  exp,
  float,
  floor,
  int,
  ivec2,
  max,
  min,
  mix,
  mx_fractal_noise_float,
  normalize,
  positionWorld as threePositionWorld,
  normalWorld as threeNormalWorld,
  select,
  smoothstep,
  step,
  texture,
  textureLoad,
  uniformArray,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import { flipGreen, hexNormal, hexRead, hexSample, hexTaps } from './hex.js'
import { EDGE, HEIGHT_BLEND, LAND_LAYERS, LOOKS, RECIPE, groundSets, setName, setPalette } from './recipe.js'
import { COLUMN_ROW } from './textures.js'
import {
  bumpNormal, exposure, footprintFade, fracturedRock, heightBlend2, looseRelief, quartzGlint, regionWind, talusScreeDetail, wanderWind, windNode, windRipples, withGlint,
} from './weathering.js'

const LUMA = vec3(0.2126, 0.7152, 0.0722)
const lum = (c) => dot(vec3(c), LUMA)

// How many of the strongest loose-ground sets each quality reads, and whether
// it reads the close detail normal.
export const QUALITY = Object.freeze({
  ultra: { slots: 3, near: true },
  high: { slots: 3, near: true },
  mid: { slots: 2, near: false },
  low: { slots: 1, near: false },
})

// The weathering lane's suggested colours (weathering/out meta.json's suggest), linear.
export const WEAR = Object.freeze({ dustColour: [0.47, 0.4, 0.31], varnishMultiply: [0.46, 0.39, 0.33], streakMultiply: [0.6, 0.55, 0.5], dustNy: [0.82, 0.97] })

// Each look's aerial scan at tens of metres (macro.mjs's channels: rock, ground, sand, second).
const MACRO_OF = Object.freeze({ limestone_cap: 'rock', desert_pavement: 'ground', wash_sand_rippled: 'sand' })

let current = null
/** The last assets loaded (loadGroundAssets in ground-assets.js), the default for groundMaterial. */
export const setGroundAssets = (a) => (current = a)

/** A mask node by name, 0 when not given, clamped to 0..1. */
const maskOf = (masks) => (name) => (masks?.[name] ? clamp(float(masks[name]), 0, 1) : float(0))

/**
 * The wind over the ground, stage (x, z): the masks' own where given (east and
 * north as (v + 1) / 2), else the region's turned by the slope under N; both
 * wandering a few degrees.
 */
function windOf(masks, m, N, P) {
  const steered = windNode(N)
  if (!masks?.windEast || !masks?.windNorth) return wanderWind(steered, vec2(P.x, P.z))
  const given = vec2(m('windEast').mul(2).sub(1), m('windNorth').mul(-2).add(1))
  const sure = smoothstep(0.1, 0.3, given.length())
  return wanderWind(normalize(mix(steered, normalize(given.add(vec2(1e-5, 0))), sure)), vec2(P.x, P.z))
}

/** Turn `v` (a vec2 node) by `deg` degrees. */
const turn = (v, deg) => {
  const c = Math.cos((deg * Math.PI) / 180)
  const s = Math.sin((deg * Math.PI) / 180)
  return vec2(v.x.mul(c).sub(v.y.mul(s)), v.x.mul(s).add(v.y.mul(c)))
}

/**
 * A tangent-space detail normal (top-down: x east, y north) put onto the
 * surface whose normal is N: the detail's tilt, projected into N's plane.
 */
function onSurface(N, t, strength) {
  const tilt = vec3(t.x, float(0), t.y.negate()).mul(strength)
  const inPlane = tilt.sub(N.mul(dot(tilt, N)))
  return normalize(N.mul(max(t.z, 0.2)).add(inPlane))
}

export function groundMaterial(ctx = {}, assets = current) {
  if (!assets) throw new Error("groundMaterial: no assets (loadGroundAssets first)")
  const recipe = assets.recipe ?? RECIPE
  const q = QUALITY[assets.quality] ?? QUALITY.high
  const P = ctx.positionWorld ?? threePositionWorld
  const N = normalize(ctx.normalWorld ?? threeNormalWorld)
  const F = ctx.faceNormal ? normalize(ctx.faceNormal) : N
  const m = maskOf(ctx.masks)
  const dist = ctx.distance ?? P.sub(cameraPosition).length()
  const north = P.z.negate()
  const flatTop = vec2(P.x, north)
  let top = flatTop
  const { textures, stats } = assets.land
  const layers = assets.land.layers
  const L = (set) => layers.indexOf(set)
  const st = (set) => stats[L(set)]

  // per layer, for reads at a layer chosen per pixel
  const U = {
    metres: uniformArray(stats.map((s) => s.metres)),
    mean: uniformArray(stats.map((s) => new THREE.Vector3(...meanFor(s, layers, stats, recipe)))),
    meanLum: uniformArray(stats.map((s) => meanLumFor(s, layers, stats, recipe))),
    ao: uniformArray(stats.map((s) => Math.max(0.2, s.ao))),
    hMean: uniformArray(stats.map((s) => s.heightMean)),
    hSd: uniformArray(stats.map((s) => s.heightSd)),
    palette: uniformArray(layers.map((set) => new THREE.Vector3(...setPalette(set, recipe)))),
  }

  // -- 1. loose ground: each set's weight (recipe.js's setWeights, as nodes)
  const sets = groundSets(recipe).filter((s) => L(s.set) >= 0)
  const scores = LOOKS.map((look) => max(clamp(look.masks.map(m).reduce((a, b) => a.add(b)), 0, 1), look.floor))
  const best = scores.reduce((a, b) => max(a, b))
  const es = scores.map((s) => max(s.sub(best.sub(EDGE)), 0))
  const etot = es.reduce((a, b) => a.add(b)).max(1e-5)
  const share = Object.fromEntries(LOOKS.map((look, i) => [look.name, es[i].div(etot)]))
  const salt = m('salt')
  const band = clamp(salt.mul(4).mul(salt.oneMinus()), 0, 1)
  const weight = {}
  for (const look of LOOKS) {
    const chain = (recipe.detail.ground[look.name] ?? []).filter((ly) => ly.mode !== 'lum')
    let rest = float(1)
    const w = []
    for (let k = chain.length - 1; k >= 1; k--) {
      const mk = m(chain[k].mask)
      w[k] = rest.mul(mk)
      rest = rest.mul(mk.oneMinus())
    }
    w[0] = rest
    chain.forEach((ly, i) => {
      const s = setName(ly)
      const v = share[look.name].mul(w[i]).mul(salt.oneMinus())
      weight[s] = weight[s] ? weight[s].add(v) : v
    })
  }
  const crust = recipe.detail.salt.crust
  const margin = recipe.detail.salt.margin
  weight[crust] = (weight[crust] ?? float(0)).add(salt.mul(band.oneMinus()))
  weight[margin] = (weight[margin] ?? float(0)).add(salt.mul(band))

  // the strongest few, by insertion (no branches: every read stays in uniform control flow)
  const cand = [...new Set(sets.map((s) => s.set))].map((s) => ({ i: float(L(s)), w: weight[s] ?? float(0) }))
  const slots = Array.from({ length: q.slots }, () => ({ i: float(cand[0].i), w: float(-1) }))
  for (const c of cand) {
    let ci = c.i
    let cw = c.w
    for (const slot of slots) {
      const take = step(slot.w, cw) // 1 when this one is stronger
      const si = slot.i
      const sw = slot.w
      slot.i = mix(si, ci, take)
      slot.w = mix(sw, cw, take)
      ci = mix(ci, si, take)
      cw = mix(cw, sw, take)
    }
  }

  // relief within 20 m (site-terrain's hook, src/tatooine/land/relief.js): the ground marched over the strongest
  // set's own heights, so every read below sees pebbles and ripples stand; mips by the unshifted ground's gradients
  const gTop = [dFdx(top), dFdy(top)]
  if (ctx.relief) {
    const s0 = slots[0]
    const i0 = int(s0.i.add(0.5))
    const w0 = U.metres.element(i0)
    const hm0 = U.hMean.element(i0)
    const hs0 = U.hSd.element(i0)
    const height = (uv, gx, gy) => {
      const hexed = hexTaps(uv.div(w0), { seed: s0.i, contrast: 8, grad: [gx.div(w0), gy.div(w0)] })
      const hv = hexed.map((t) => vec4(hexRead(textures.colorh, t, i0)).w)
      const lifts = hexed.map((t, i) => t.w.mul(exp(clamp(hv[i].sub(hm0).div(hs0), -3, 3).mul(1.2))))
      const lsum = lifts.reduce((a, b) => a.add(b)).max(1e-6)
      const h = hv.map((v, i) => v.mul(lifts[i])).reduce((a, b) => a.add(b)).div(lsum)
      return clamp(h.sub(hm0).div(hs0.mul(6)).add(0.5), 0, 1)
    }
    top = ctx.relief({ top, layer: i0, height })
  }

  // read each slot's set hex-tiled at its width
  const strength = recipe.detail.strength
  const read = slots.map((slot, k) => {
    const idx = int(slot.i.add(0.5))
    const uv = top.div(U.metres.element(idx))
    const hexed = hexTaps(uv, { seed: slot.i, contrast: 8, grad: gTop.map((g) => g.div(U.metres.element(idx))) })
    // the hexagons blended by their own heights too (the higher grain wins), so the blend keeps the scan's contrast
    const reads = hexed.map((t) => vec4(hexRead(textures.colorh, t, idx)))
    const hm = U.hMean.element(idx)
    const hs = U.hSd.element(idx)
    const lifts = hexed.map((t, i) => t.w.mul(exp(clamp(reads[i].w.sub(hm).div(hs), -3, 3).mul(1.2))))
    const lsum = lifts.reduce((a, b) => a.add(b)).max(1e-6)
    const taps = hexed.map((t, i) => ({ ...t, w: lifts[i].div(lsum) }))
    const ch = reads.map((r, i) => r.mul(taps[i].w)).reduce((a, b) => a.add(b))
    const arm = hexSample(taps, textures.arm, idx)
    const nt = hexNormal(taps, textures.normal, idx)
    const mean = U.mean.element(idx)
    const ratio = clamp(mix(vec3(1), ch.rgb.div(mean.mul(2)).add(lum(ch.rgb).mul(0.5).div(U.meanLum.element(idx))), strength), 0.1, 3)
    const h = clamp(ch.a.sub(U.hMean.element(idx)).div(U.hSd.element(idx).mul(3)), -1, 1)
    return { k, idx, uv, w: slot.w.max(0), albedo: U.palette.element(idx).mul(ratio), rough: arm.y, ao: arm.x.div(U.ao.element(idx)), nt, h }
  })
  // height-blended: each set's weight moved by its own relief, then the borders kept within EDGE
  const lifted = read.map((r) => r.w.add(r.h.mul(HEIGHT_BLEND)).mul(step(1e-4, r.w)))
  const liftTop = lifted.reduce((a, b) => max(a, b))
  const bs = lifted.map((a, k) => max(a.sub(liftTop.sub(EDGE)), 0).mul(step(1e-4, read[k].w)))
  const btot = bs.reduce((a, b) => a.add(b)).max(1e-5)
  const blend = (f) => read.map((r, k) => f(r).mul(bs[k].div(btot))).reduce((a, b) => a.add(b))
  let gcol = blend((r) => r.albedo)
  let grough = blend((r) => r.rough)
  const gao = blend((r) => r.ao)
  let gnt = blend((r) => r.nt)

  // the ripples move the sand's luminance (mode lum), read in the region's wind frame so their crests lie across it,
  // each hexagon turned only a little either way (the recipe's rotationDeg, about the wind, not the map). The frame is
  // fixed: in the local wind's, metres from the origin, a degree's turn would slide the scan by tiles (the
  // procedural ripples near the eye follow the local wind)
  const wind = windOf(ctx.masks, m, N, P)
  const windR = regionWind()
  const windTop = vec2(windR.x, windR.y.negate())
  const rip = (recipe.detail.ground.wash_sand_rippled ?? []).find((ly) => ly.mode === 'lum')
  if (rip && L(setName(rip)) >= 0) {
    const ri = int(L(setName(rip)))
    const rw = st(setName(rip)).metres
    const inWind = vec2(dot(top, windTop), dot(top, vec2(windTop.y.negate(), windTop.x)))
    const gWind = gTop.map((g) => vec2(dot(g, windTop), dot(g, vec2(windTop.y.negate(), windTop.x))).div(rw))
    const rtaps = hexTaps(inWind.div(rw), { seed: 101, rotationDeg: rip.rotationDeg ?? [-8, 8], grad: gWind })
    const rl = lum(hexSample(rtaps, textures.colorh, ri).rgb).div(st(setName(rip)).meanLum)
    const k2 = rl.sub(1).mul(rip.strength ?? 0.5).add(1)
    gcol = gcol.mul(mix(float(1), k2, share.wash_sand_rippled.mul(salt.oneMinus())))
  }

  // -- 2. colour at tens of metres
  // the binding's aerial scans, hex-tiled, each look its own, times a second and a third read wide and turned
  let mac = float(1)
  const M = assets.macro
  if (M) {
    const s = M.strength ?? recipe.macro?.strength ?? 0.55
    const comp = 'xyzw'
    const aerial = (ch, widthM, turnDeg = 0, seed = 0) => {
      const uv = turn(flatTop.div(widthM), turnDeg)
      const v = q.slots > 1 ? hexSample(hexTaps(uv, { seed }), M.texture) : texture(M.texture, uv)
      return v[comp[ch.index]].div(ch.meanLum).sub(1).mul(s).add(1)
    }
    const byKind = Object.fromEntries(M.channels.map((c, index) => [c.kind, { ...c, index }]))
    const t = M.third ?? { channel: 0, widthM: 50, turnDeg: -53 }
    const extra = aerial(byKind.second, byKind.second.widthM, byKind.second.turnDeg, 211).mul(aerial(M.channels[t.channel] && { ...M.channels[t.channel], index: t.channel }, t.widthM, t.turnDeg, 307))
    mac = LOOKS.map((look) => {
      const ch = byKind[MACRO_OF[look.name]]
      return aerial(ch, ch.widthM, 0, 17 + ch.index).mul(share[look.name])
    }).reduce((a, b) => a.add(b))
    mac = mac.mul(salt.oneMinus()).add(salt).mul(extra)
  }
  gcol = gcol.mul(clamp(mac, 0.5, 1.6))
  // the land's causes: old surfaces darkened by varnish (half as much on loose ground as on rock), fresh breaks paler
  const varn = m('varnish')
  const fresh = mix(float(1), recipe.freshGain, m('fresh'))
  gcol = mix(gcol, vec3(...recipe.varnish), varn.mul(0.5 * recipe.varnishCover)).mul(fresh)
  // 50 m + 400 m + 2 km multi-octave macro anti-tiling: dark varnished patches and pale wind-laid sand
  const bm = recipe.broad
  const bf = mx_fractal_noise_float(P.div(bm.sizeM), 3, 2.3, 0.55)
  const macroFar = mx_fractal_noise_float(P.div(1800), 2, 2.1, 0.5).mul(0.08).add(1)
  const dark = smoothstep(bm.darkFrom, bm.darkFrom + 0.25, bf).mul(varn.add(0.4))
  const pale = smoothstep(bm.paleFrom, bm.paleFrom + 0.25, bf.negate()).mul(m('deposit').add(0.5))
  gcol = mix(gcol, vec3(...bm.dark), clamp(dark.mul(bm.darkMix), 0, 1))
  gcol = mix(gcol, vec3(...recipe.palette.wash_sand_rippled), clamp(pale.mul(bm.paleMix), 0, 1)).mul(macroFar)
  grough = mix(grough, float(0.7), clamp(dark, 0, 1))

  // -- 3. rock: world-space triplanar stratified sandstone on ALL steep slopes (> 22 deg) out to horizon
  const B = assets.binding
  const ny = min(N.y, F.y)
  const [fa, fb] = recipe.faceFromDeg
  const steep22 = smoothstep(0.06, 0.16, ny.oneMinus()).mul(m('sand').oneMinus())
  const rwRaw = max(smoothstep(1 - Math.cos((fa * Math.PI) / 180), 1 - Math.cos((fb * Math.PI) / 180), ny.oneMinus()), steep22)
  // .t3tile v4 bedding channel modulates strata contrast & hardness (0 fallback on v3 tiles)
  const bedMask = m('bed')
  let rock = gcol
  let rnorm = N
  let rrough = float(recipe.roughness)
  let rockH = float(0.5)
  const aTri = vec3(abs(F.x), abs(F.y), abs(F.z))
  const a4Tri = aTri.mul(aTri).mul(aTri).mul(aTri)
  const wsumTri = a4Tri.x.add(a4Tri.y).add(a4Tri.z).max(1e-5)
  const triPlanes = [
    { w: a4Tri.x.div(wsumTri), uv: vec2(P.z, P.y), sgn: F.x },
    { w: a4Tri.y.div(wsumTri), uv: vec2(P.x, P.z), sgn: F.y },
    { w: a4Tri.z.div(wsumTri), uv: vec2(P.x, P.y), sgn: F.z },
  ]
  const triSample = (layer, w, extra = vec2(0)) => {
    let c = vec3(0), n = vec3(0), hSum = float(0)
    triPlanes.forEach((p, j) => {
      const u = p.uv.div(w).add(vec2(0.37 * (j + 1), 0.61 * (j + 1))).add(extra)
      const gx = dFdx(p.uv).div(w), gy = dFdy(p.uv).div(w)
      const ch = texture(textures.colorh, u).depth(layer).grad(gx, gy)
      c = c.add(ch.rgb.mul(p.w))
      hSum = hSum.add(ch.a.mul(p.w))
      const tn = flipGreen(texture(textures.normal, u).depth(layer).grad(gx, gy).xyz)
      const sg = select(p.sgn.lessThan(0), float(-1), float(1))
      const wn = j === 0 ? vec3(tn.z.mul(sg), tn.y, tn.x) : j === 1 ? vec3(tn.x, tn.z.mul(sg), tn.y) : vec3(tn.x, tn.y, tn.z.mul(sg))
      n = n.add(wn.mul(p.w))
    })
    return { c, n, h: hSum }
  }
  if (B) {
    // texel i covers [i, i + 1) cells above the column's foot (binding.py reads it so): interpolate between centres.
    // Smooth geological bed undulation avoids harsh horizontal banding while eliminating discontinuous world-grid camo jumps.
    const bedWarp = mx_fractal_noise_float(P.div(24), 2, 2.0, 0.5).mul(1.6)
    const yc = P.y.add(bedWarp).sub(B.datumM + B.columnBottomM).div(B.columnCellM)
    const t = yc.sub(0.5).clamp(0, B.texels - 1.001)
    const i0 = floor(t)
    const fr = t.sub(i0)
    const at = (tex, i) => textureLoad(tex, ivec2(int(i).mod(COLUMN_ROW), int(i).div(COLUMN_ROW)))
    const col = mix(at(B.textures.column, i0), at(B.textures.column, i0.add(1).min(B.texels - 1)), fr)
    const jb = Math.max(1, recipe.jointBlockM)
    // Continuous smooth lateral drift (replaces discontinuous mx_cell_noise_float cube grid that sliced camo blocks across cliffs)
    const su = mx_fractal_noise_float(P.div(jb * 5.5), 2, 2.1, 0.5).mul(0.35)
    const sv = mx_fractal_noise_float(P.add(vec3(31, 17, 47)).div(jb * 5.5), 2, 2.1, 0.5).mul(0.35)
    const shift = vec2(su, sv)
    const hard = smoothstep(0.35, 0.65, clamp(col.w.add(bedMask.mul(0.2)), 0, 1))
    const rs = recipe.detail.rock
    const li = (s) => float(Math.max(0, L(s.set)))
    const idx = int(mix(li(rs.soft[0]), li(rs.hard[0]), step(0.5, hard)).add(0.5))
    const width = mix(float(rs.soft[0].widthM ?? 2.4), float(rs.hard[0].widthM ?? 2.0), hard)
    const hardRead = triSample(idx, width, shift)
    // Second macro triplanar octave (~6.5x wider) keeps rocky strata, crags, and bedding ledges crisp out to the horizon.
    const macroRead = triSample(idx, width.mul(6.5), shift.mul(0.5))
    const rockMean = U.mean.element(idx).max(0.02)
    const detailRgb = clamp(mix(vec3(lum(hardRead.c).div(U.meanLum.element(idx))), hardRead.c.div(rockMean), 0.72), 0.35, 1.55)
    const macroRgb = clamp(mix(vec3(lum(macroRead.c).div(U.meanLum.element(idx))), macroRead.c.div(rockMean), 0.72), 0.45, 1.45)
    let relRgb = clamp(detailRgb.mul(mix(vec3(1), macroRgb, 0.58)), 0.25, 1.45)
    let rn = normalize(mix(hardRead.n, macroRead.n, 0.42))
    rockH = hardRead.h
    const g = rs.gentle
    if (g && L(g.set) >= 0) {
      const gi = int(L(g.set))
      const gRead = triSample(gi, g.widthM ?? 20, shift)
      const [ga, gb] = g.slopeDeg ?? [30, 50]
      const gw = smoothstep(Math.cos((gb * Math.PI) / 180), Math.cos((ga * Math.PI) / 180), ny).mul(hard.oneMinus())
      const gRel = clamp(mix(vec3(lum(gRead.c).div(st(g.set).meanLum)), gRead.c.div(U.mean.element(gi).max(0.02)), 0.7), 0.3, 1.5)
      relRgb = mix(relRgb, gRel, gw)
      rn = normalize(mix(rn, gRead.n, gw))
    }
    // Calibrate sandstone cliff albedo to Sentinel-2 measured Tatooine rock ([0.30, 0.209, 0.143]) so sunlit cliff faces
    // never blow out to white under twin-sun lux while retaining sedimentary bed colour contrast.
    const rockBase = vec3(0.30, 0.209, 0.143)
    const strataCol = mix(rockBase, col.xyz.mul(0.68), 0.52)
    // Macro cavity & bedding-step modulation across 10..60 m so cliffs feel carved and craggy even at mid/far distance.
    const macroCrag = mx_fractal_noise_float(vec3(P.x.div(14), P.y.div(4.5), P.z.div(14)), 3, 2.2, 0.55)
    const cavityShade = mix(float(0.64), float(1.18), clamp(macroCrag.mul(0.5).add(0.5), 0, 1))
    rock = strataCol.mul(relRgb).mul(cavityShade).mul(mix(float(1), float(1.14), bedMask.mul(0.45)))
    rock = mix(rock, vec3(...recipe.varnish), varn.mul(recipe.varnishCover)).mul(mix(float(1), fresh, 0.55))
    rock = clamp(rock, 0.03, 0.48)
    // Strong 1.8x rock normal relief so port cliffs & mountains read jagged and angular
    rnorm = normalize(mix(F, normalize(rn.mul(1.8).add(F)), Math.min(1, recipe.detail.normal * 1.45)))
    rrough = clamp(float(Math.max(0.72, recipe.roughness)).add(macroCrag.mul(0.14)), 0.52, 0.96)
  } else {
    // No column binding: still project world-space triplanar outcrop/sandstone on steep faces (> 22 deg) so zero vertical smear occurs
    const fallbackIdx = Math.max(0, L('outcrop') >= 0 ? L('outcrop') : L('sandstone'))
    if (fallbackIdx >= 0 && layers.length > 0) {
      const fi = int(fallbackIdx)
      const nearTri = triSample(fi, float(2.4))
      const farTri = triSample(fi, float(18.0))
      const fb = smoothstep(80, 420, dist).mul(0.65)
      const triC = mix(nearTri.c, farTri.c, fb)
      const rel = clamp(lum(triC).div(U.meanLum.element(fi)), 0.35, 2.2)
      rock = vec3(0.30, 0.209, 0.143).mul(rel).mul(mix(float(1), float(1.1), bedMask.mul(0.4)))
      rock = mix(rock, vec3(...recipe.varnish), varn.mul(recipe.varnishCover)).mul(fresh)
      rnorm = normalize(mix(F, normalize(mix(nearTri.n, farTri.n, fb).add(F)), recipe.detail.normal))
      rockH = nearTri.h
    }
  }
  const floorH = clamp(blend((r) => r.h).mul(0.5).add(0.5), 0, 1)
  const rw = heightBlend2(rwRaw, floorH, rockH, 0.2)
  // the rock's fractures + multi-scale sedimentary crag & vertical fissure relief to the horizon
  const near = footprintFade(vec2(P.x.add(P.y), P.z.add(P.y)), 0.25)
  const fr = fracturedRock(P, near)
  const macroLedge = mx_fractal_noise_float(vec3(P.x.div(11), P.y.div(2.2), P.z.div(11)), 3, 2.15, 0.52).mul(0.48)
    .mul(footprintFade(vec2(P.x, P.z), 1.8).max(0.45))
  const vFissure = smoothstep(0.085, 0.0, abs(mx_fractal_noise_float(vec3(P.x.div(16), P.y.div(54), P.z.div(16)), 3, 2.2, 0.52)))
    .mul(smoothstep(0.1, 0.55, mx_fractal_noise_float(P.div(42), 2, 2.0, 0.5).add(0.5)))
    .mul(footprintFade(vec2(P.x, P.z), 0.8).max(0.35))
  rnorm = bumpNormal(rnorm, P, fr.h.mul(1.65).mul(float(1).add(bedMask.mul(0.25))).add(macroLedge).sub(vFissure.mul(0.18)))
  // Guard grazing shadow-terminator normal flips on steep slopes so low-angle sun never produces black triangles
  const nDotF = dot(rnorm, F)
  rnorm = normalize(mix(F, rnorm, smoothstep(-0.1, 0.35, nDotF)))
  rock = rock.mul(fr.crack.mul(0.52).add(vFissure.mul(0.22)).add(fr.parting.mul(0.24).mul(float(1).add(bedMask.mul(0.3)))).clamp(0, 0.72).oneMinus())
  // the faces that meet the wind, blasted within a few metres of the floor
  const ex = exposure(F, wind)
  const scour = ex.windward.mul(rw).mul(0.65)

  // -- 4. wear: drift sand in the lees, dust on what faces up, varnish and streaks on the faces
  const wear = { ...WEAR, ...assets.wear }
  const flat = rw.oneMinus()
  // drift sand in the lees: the wear's, and more on the slopes that face downwind where there is sand to bank
  const drift = clamp(m('drift').add(ex.lee.mul(m('sand')).mul(0.35)), 0, 1).mul(flat)
  gcol = mix(gcol, vec3(...recipe.palette.wash_sand_rippled).mul(clamp(mac, 0.6, 1.5)), drift)
  let colour = mix(gcol, rock, rw)
  // sunlit ochre dust on what faces up, ledges too, less where the wind scours
  const up = smoothstep(wear.dustNy[0], wear.dustNy[1], ny)
  colour = mix(colour, vec3(...wear.dustColour), clamp(m('dust').add(m('ledge').mul(rw).mul(0.35)), 0, 1).mul(up).mul(0.55).mul(scour.mul(0.5).oneMinus()))
  // varnish thickest on the sheltered faces, none where the sand has blasted it off; streaks below the ledges
  const sheltered = mix(float(0.8), float(1.2), ex.lee).mul(scour.oneMinus())
  colour = colour.mul(mix(vec3(1), vec3(...wear.varnishMultiply), m('wearVarnish').add(fr.crack.mul(0.3)).mul(rw).mul(0.65).mul(sheltered).clamp(0, 1)))
  colour = colour.mul(mix(vec3(1), vec3(...wear.streakMultiply), m('streak').mul(rw).mul(scour.oneMinus())))
  // scoured stone: fresh, subtly paler without blowing out cliff highlights
  colour = mix(colour, colour.mul(1.08).add(vec3(0.012, 0.011, 0.009)), scour.mul(0.55))
  // never outside what dry ground and rock measure (notes/colour-check.md, the material check)
  colour = clamp(colour, 0.03, mix(float(0.76), float(0.50), rw))

  // -- 5. normals: the sets' own, and up close the strongest at a quarter of its scale
  if (q.near) {
    const r0 = read[0]
    const ntaps = hexTaps(r0.uv.mul(4.3), { seed: 57, grad: gTop.map((g) => g.mul(4.3).div(U.metres.element(r0.idx))) })
    const near = hexNormal(ntaps, textures.normal, r0.idx)
    const fade = smoothstep(3, 12, dist).oneMinus()
    gnt = gnt.add(vec3(near.x, near.y, float(0)).mul(fade.mul(0.6)))
  }
  let gN = onSurface(N, normalize(gnt), Math.min(2.0, recipe.detail.normal * 1.45))
  // near the eye: the wind's ripples on the sand (not in the smooth lee banks), each loose ground's own relief, the glints
  let microRough = grough
  if (q.slots > 1) {
    const flatP = vec2(P.x, P.z)
    const ripples = windRipples(flatP, wind)
    const sandShare = share.wash_sand_rippled.mul(salt.oneMinus()).mul(drift.mul(0.6).oneMinus())
    const loose = looseRelief(flatP, { salt, hardpan: m('deposit'), mud: m('silt'), gravel: clamp(m('gravel').add(m('talus')), 0, 1) })
    const talusMask = clamp(m('talus').add(m('gravel').mul(0.6)), 0, 1).mul(smoothstep(0.03, 0.14, ny.oneMinus())).mul(flat)
    const scree = talusScreeDetail(P, N)
    gN = bumpNormal(gN, P, ripples.h.mul(sandShare).add(loose.h.mul(flat)).add(scree.h.mul(talusMask)))
    colour = clamp(colour.mul(mix(float(1), ripples.shade, sandShare.mul(flat))).mul(mix(float(1), loose.shade, flat)).mul(mix(float(1), scree.shade, talusMask)), 0.02, 0.85)
    microRough = mix(mix(grough, loose.rough, loose.roughShare.mul(flat)), scree.rough, talusMask.mul(0.75))
    if (q.near) {
      const glint = quartzGlint(flatP)
      const g = withGlint(gN, microRough, { k: glint.k.mul(sandShare), tilt: glint.tilt })
      gN = g.normal
      microRough = g.roughness
    }
  }
  const nW = normalize(mix(gN, rnorm, rw))
  const rough = mix(mix(microRough, float(0.95), drift.mul(0.5)), mix(rrough, float(0.78), scour.mul(0.5)), rw)
  // Deep canyon crevice & rocky overhang AO (0.20 floor) so geological strata & fractures keep crisp contrast
  const bakedAo = mix(float(0.20), float(1), clamp(ctx.ao ?? float(1), 0, 1))
  const ao = mix(clamp(gao, 0.35, 1.15), float(1), rw).mul(bakedAo)

  const mat = new MeshPhysicalNodeMaterial({ roughness: 0.88, metalness: 0 })
  mat.color.setRGB(0.493, 0.302, 0.179, 'srgb-linear')
  mat.name = 'tatooine-ground'
  mat.colorNode = vec4(colour, 1)
  mat.roughnessNode = clamp(rough, 0.45, 1)
  mat.metalnessNode = float(0)
  mat.ior = 1.52
  mat.specularIntensity = 0.45
  mat.normalNode = normalize(cameraViewMatrix.mul(vec4(nW, 0)).xyz)
  mat.aoNode = clamp(ao, 0, 1)
  // for the harness's and the check's albedo view, and the light lane's probes
  mat.userData.albedoNode = colour
  mat.userData.rockNode = rw
  return mat
}

// The salt margin is read against the crust's mean (binding.py's mean_of), so it comes out darker.
function meanFor(s, layers, stats, recipe) {
  if (s.set === recipe.detail.salt.margin) {
    const c = stats[layers.indexOf(recipe.detail.salt.crust)]
    if (c) return c.mean
  }
  return s.mean
}
function meanLumFor(s, layers, stats, recipe) {
  const m = meanFor(s, layers, stats, recipe)
  return Math.max(1e-3, 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2])
}

/** The land's layers, in the arrays' order. */
export const GROUND_LAYERS = LAND_LAYERS

