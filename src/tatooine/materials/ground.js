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
//                  streak, drift. A mask not given is 0.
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
//    on the faces.
// 5. Detail normals: each set's own, and up close the strongest at a quarter
//    of its scale, fading out by 12 m.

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
  mix,
  mx_cell_noise_float,
  mx_fractal_noise_float,
  mx_noise_float,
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
import { gridMasks } from './masks.js'
import { streetLayer } from './street.js'
import { COLUMN_ROW } from './textures.js'

const LUMA = vec3(0.2126, 0.7152, 0.0722)
const lum = (c) => dot(vec3(c), LUMA)

// How many of the strongest loose-ground sets each quality reads, and whether
// it reads the close detail normal.
export const QUALITY = Object.freeze({
  ultra: { slots: 3, near: true, library: true },
  high: { slots: 3, near: true, library: true },
  mid: { slots: 2, near: false, library: true },
  low: { slots: 1, near: false, library: false },
})

// The ground near the eye, as Houdini's close patches lay it (ground.py on
// claude/tatooine-surfaces-2): its own four library tiles (library.mjs's lib-*
// sets), each one tiling turned to its own angle (the sand to the wind) and
// bent by a smooth warp of 0.35 m, blended by height: each tile's own height
// in metres plus 3 cm for a full mask, the highest showing over 2 mm, so stones
// stand out of the pavement and sand fills the lows. Out to fadeM it gives way
// to the binding's mix, which Houdini draws beyond its patches.
export const NEAR = Object.freeze({
  tiles: [
    { set: 'lib-wash_sand_rippled', masks: ['sand', 'silt'], turnDeg: 'wind' },
    { set: 'lib-desert_pavement_fine', masks: ['pavement'], turnDeg: 23 },
    { set: 'lib-limestone_cap', masks: ['rock', 'ledge', 'talus'], turnDeg: 61 },
    { set: 'lib-wash_gravel', masks: ['gravel', 'deposit'], turnDeg: 107 },
  ],
  windDeg: 3.7, // the close patches' mean wind (surfaces/ground-v3/<shot>/ground.json windDeg)
  liftM: 0.03,
  sharpM: 0.002,
  warpM: 0.35,
  fadeM: [45, 110],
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

  // the ripples move the sand's luminance (mode lum), turned a little either way
  const rip = (recipe.detail.ground.wash_sand_rippled ?? []).find((ly) => ly.mode === 'lum')
  if (rip && L(setName(rip)) >= 0) {
    const ri = int(L(setName(rip)))
    const rw = st(setName(rip)).metres
    const rtaps = hexTaps(top.div(rw), { seed: 101, rotationDeg: rip.rotationDeg ?? [-8, 8], grad: gTop.map((g) => g.div(rw)) })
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
  // 50-500 m: dark varnished patches on old ground, pale wind-laid sand on the swept floors
  const bm = recipe.broad
  const bf = mx_fractal_noise_float(P.div(bm.sizeM), 3, 2.3, 0.55)
  const dark = smoothstep(bm.darkFrom, bm.darkFrom + 0.25, bf).mul(varn.add(0.4))
  const pale = smoothstep(bm.paleFrom, bm.paleFrom + 0.25, bf.negate()).mul(m('deposit').add(0.5))
  gcol = mix(gcol, vec3(...bm.dark), clamp(dark.mul(bm.darkMix), 0, 1))
  gcol = mix(gcol, vec3(...recipe.palette.wash_sand_rippled), clamp(pale.mul(bm.paleMix), 0, 1))
  grough = mix(grough, float(0.7), clamp(dark, 0, 1))

  // -- 2b. near the eye: Houdini's close-patch tiles, height-blended
  const NL = assets.near
  let nearK = float(0)
  let nearHeight = float(0.5)
  let nearSand = null
  if (NL && q.library) {
    const nTiles = NEAR.tiles
      .map((t) => ({ ...t, layer: NL.layers.indexOf(t.set) }))
      .filter((t) => t.layer >= 0)
    if (nTiles.length) {
      // a mask made finer: noise from 8 cm to 6 m moves its edges (ground.py's mask_fine)
      const fine = mx_fractal_noise_float(P.div(6), 6, 2.1, 0.55).mul(0.22)
      const sharp = dist.mul(0.0004).add(NEAR.sharpM)
      const laid = nTiles.map((t, i) => {
        const st0 = NL.stats[t.layer]
        const w = st0.metres
        const L = int(t.layer)
        const wind = t.turnDeg === 'wind'
        const deg = wind ? (NL.windDeg ?? NEAR.windDeg) : t.turnDeg
        const warp = vec2(mx_noise_float(P.div(3.1).add(vec3(17 + i, 0, 5))), mx_noise_float(P.div(3.1).add(vec3(3, 0, 29 + i)))).mul(NEAR.warpM)
        const uv = turn(top.add(warp), deg).div(w).add(vec2(0.37 * i, 0.61 * i))
        // hex-tiled so the tile never repeats in rows (the brief's no repeat); the sand's ripples keep to the wind
        const hexed = hexTaps(uv, { seed: 31 + i, rotationDeg: wind ? [-8, 8] : [0, 360], scale: [0.9, 1.1], contrast: 16 })
        const reads = hexed.map((tp) => vec4(hexRead(NL.textures.colorh, tp, L)))
        // the hexagons blended by their own heights too: the higher grain wins, the tile keeps its contrast
        const lifts = hexed.map((tp, k) => tp.w.mul(exp(clamp(reads[k].w.sub(st0.heightMean).div(st0.heightSd), -3, 3).mul(1.2))))
        const lsum = lifts.reduce((a, b) => a.add(b)).max(1e-6)
        const taps = hexed.map((tp, k) => ({ ...tp, w: lifts[k].div(lsum) }))
        const ch = reads.map((r, k) => r.mul(taps[k].w)).reduce((a, b) => a.add(b))
        const h = ch.a.mul(st0.maxM - st0.minM).add(st0.minM)
        const n = hexNormal(taps, NL.textures.normal, L)
        const c = Math.cos((deg * Math.PI) / 180)
        const s = Math.sin((deg * Math.PI) / 180)
        const nt = vec3(n.x.mul(c).add(n.y.mul(s)), n.y.mul(c).sub(n.x.mul(s)), n.z)
        const mk = clamp(t.masks.map(m).reduce((a, b) => a.add(b)), 0, 1)
        const mf = clamp(mk.add(fine.mul(mk.mul(mk.oneMinus()).mul(4))), 0, 1)
        // each tile's own swell over 0.8-8 m (ground.py's swell_for), so where two tiles both may lie,
        // one leans a little over metres; grain by grain they still alternate, pebbles standing out of the pavement
        const swell = mx_fractal_noise_float(P.div(4).add(vec3(53 + i * 7.1, 0, 11 - i * 3.3)), 3, 2, 0.5).mul(st0.heightSd * (st0.maxM - st0.minM) * 0.6)
        const score = select(mf.lessThan(0.01), float(-1e3), h.add(swell).add(mf.sub(0.5).mul(2 * NEAR.liftM)))
        const rough = hexSample(taps, NL.textures.arm, L).y
        return { albedo: ch.rgb, nt, rough, score, a: ch.a, wind }
      })
      const smax = laid.map((l) => l.score).reduce((a, b) => max(a, b))
      const ws = laid.map((l) => exp(clamp(l.score.sub(smax).div(sharp), -60, 0)))
      const wt = ws.reduce((a, b) => a.add(b)).max(1e-6)
      const sum = (f) => laid.map((l, i) => f(l).mul(ws[i])).reduce((a, b) => a.add(b)).div(wt)
      nearK = smoothstep(NEAR.fadeM[1], NEAR.fadeM[0], dist).mul(salt.oneMinus())
      gcol = mix(gcol, sum((l) => l.albedo), nearK)
      grough = mix(grough, sum((l) => l.rough), nearK)
      gnt = mix(gnt, sum((l) => l.nt), nearK)
      nearHeight = sum((l) => l.a)
      nearSand = laid.find((l) => l.wind)?.albedo ?? null
    }
  }

  // -- 2c. Mos Eisley's street: the town lane's five scans by its masks, inside the street's box
  let streetK = float(0)
  const SG = assets.street
  if (SG) {
    const { masks: sm } = gridMasks({ textures: { m: SG.maskTexture }, channels: { m: SG.json.grid.channels }, frame: SG.json.grid }, P.x, P.z)
    const S = streetLayer({ ...SG, masks: sm }, P)
    streetK = S.weight
    gcol = mix(gcol, S.colour, streetK)
    grough = mix(grough, S.rough, streetK)
    gnt = mix(gnt, S.nt, streetK)
    nearK = nearK.mul(streetK.oneMinus())
  }

  // -- 3. rock: the column's colour by height, a scan from three sides
  const B = assets.binding
  // steepness from the smooth normal (as the binding reads the 1 m land's); the face normal only steers the triplanar
  const ny = N.y
  const [fa, fb] = recipe.faceFromDeg
  const rw = smoothstep(1 - Math.cos((fa * Math.PI) / 180), 1 - Math.cos((fb * Math.PI) / 180), ny.oneMinus())
  let rock = gcol
  let rnorm = N
  let rrough = float(recipe.roughness)
  if (B) {
    // texel i covers [i, i + 1) cells above the column's foot (binding.py reads it so): interpolate between centres
    const yc = P.y.sub(B.datumM + B.columnBottomM).div(B.columnCellM)
    const t = yc.sub(0.5).clamp(0, B.texels - 1.001)
    const i0 = floor(t)
    const fr = t.sub(i0)
    const at = (i, row0) => textureLoad(B.textures.texture, ivec2(int(i).mod(COLUMN_ROW), int(i).div(COLUMN_ROW).add(row0)))
    const col = mix(at(i0, 0), at(i0.add(1).min(B.texels - 1), 0), fr)
    const lam = at(floor(yc).clamp(0, B.texels - 1), B.textures.laminaeRow)
    const jb = recipe.jointBlockM
    const blk = vec3(P.x.div(jb), lam.z.mul(997), P.z.div(jb))
    const cu = mx_cell_noise_float(blk)
    const cv = mx_cell_noise_float(blk.add(vec3(11, 0, 23)))
    const shift = vec2(lam.x.add(cu), lam.y.add(cv))
    const hard = step(0.5, col.w)
    const pick = step(0.5, cu)
    const rs = recipe.detail.rock
    const li = (s) => float(Math.max(0, L(s.set)))
    const idx = int(mix(mix(li(rs.soft[0]), li(rs.soft[1]), pick), mix(li(rs.hard[0]), li(rs.hard[1]), pick), hard).add(0.5))
    const width = mix(mix(rs.soft[0].widthM ?? 2, rs.soft[1].widthM ?? 2, pick), mix(rs.hard[0].widthM ?? 1.8, rs.hard[1].widthM ?? 1.8, pick), hard)
    // triplanar weights |n|^4
    const a = vec3(abs(F.x), abs(F.y), abs(F.z))
    const a4 = a.mul(a).mul(a).mul(a)
    const wsum = a4.x.add(a4.y).add(a4.z)
    const planes = [
      { w: a4.x.div(wsum), uv: vec2(P.z, P.y), sgn: F.x },
      { w: a4.y.div(wsum), uv: vec2(P.x, P.z), sgn: F.y },
      { w: a4.z.div(wsum), uv: vec2(P.x, P.y), sgn: F.z },
    ]
    const tri = (layer, w, extra) => {
      let c = vec3(0)
      let n = vec3(0)
      planes.forEach((p, j) => {
        const uv = p.uv.div(w).add(vec2(0.37 * (j + 1), 0.61 * (j + 1))).add(extra)
        // gradients from the plane's own coordinates: the shifts jump at every lamina and block
        const gx = dFdx(p.uv).div(w)
        const gy = dFdy(p.uv).div(w)
        c = c.add(texture(textures.colorh, uv).depth(layer).grad(gx, gy).rgb.mul(p.w))
        // whiteout-blended triplanar normal, the tangent normal swizzled onto the plane's axes
        const tn = flipGreen(texture(textures.normal, uv).depth(layer).grad(gx, gy).xyz)
        const sg = select(p.sgn.lessThan(0), float(-1), float(1))
        const wn =
          j === 0 ? vec3(tn.z.mul(sg), tn.y, tn.x) : j === 1 ? vec3(tn.x, tn.z.mul(sg), tn.y) : vec3(tn.x, tn.y, tn.z.mul(sg))
        n = n.add(wn.mul(p.w))
      })
      return { c, n }
    }
    const hardRead = tri(idx, width, shift)
    let rel = clamp(lum(hardRead.c).div(U.meanLum.element(idx)), 0.15, 2.5)
    let rn = hardRead.n
    const g = rs.gentle
    if (g && L(g.set) >= 0) {
      const gi = int(L(g.set))
      const gRead = tri(gi, g.widthM ?? 20, shift)
      const [ga, gb] = g.slopeDeg ?? [30, 50]
      const gw = smoothstep(Math.cos((gb * Math.PI) / 180), Math.cos((ga * Math.PI) / 180), ny).mul(hard.oneMinus())
      rel = mix(rel, clamp(lum(gRead.c).div(st(g.set).meanLum), 0.15, 2.5), gw)
      rn = mix(rn, gRead.n, gw)
    }
    rock = col.xyz.mul(rel)
    rock = mix(rock, vec3(...recipe.varnish), varn.mul(recipe.varnishCover)).mul(fresh)
    rnorm = normalize(mix(F, normalize(rn.add(F)), recipe.detail.normal))
    rrough = float(recipe.roughness)
  }

  // -- 4. wear: drift sand in the lees, dust on what faces up, varnish and streaks on the faces
  const wear = { ...WEAR, ...assets.wear }
  const flat = rw.oneMinus()
  const drift = m('drift').mul(flat)
  // drift sand: near the eye Houdini's own rippled sand tile, beyond it the sand's palette at tens of metres
  const driftFar = vec3(...recipe.palette.wash_sand_rippled).mul(clamp(mac, 0.6, 1.5))
  gcol = mix(gcol, nearSand ? mix(driftFar, nearSand, nearK) : driftFar, drift)
  let colour = mix(gcol, rock, rw)
  const up = smoothstep(wear.dustNy[0], wear.dustNy[1], ny)
  // near the eye the dust lies in the lows between the stones, not over them (Houdini's close patches carry none)
  const dustNear = smoothstep(0.65, 0.25, nearHeight).mul(0.16).add(0.04)
  colour = mix(colour, vec3(...wear.dustColour), m('dust').mul(up).mul(mix(float(0.6), dustNear, nearK)))
  colour = colour.mul(mix(vec3(1), vec3(...wear.varnishMultiply), m('wearVarnish').mul(rw).mul(0.7)))
  colour = colour.mul(mix(vec3(1), vec3(...wear.streakMultiply), m('streak').mul(rw)))
  // never outside what dry ground and rock measure (notes/colour-check.md, the material check)
  colour = clamp(colour, 0.02, 0.85)

  // -- 5. normals: the sets' own, and up close the strongest at a quarter of its scale
  if (q.near) {
    const r0 = read[0]
    const ntaps = hexTaps(r0.uv.mul(4.3), { seed: 57, grad: gTop.map((g) => g.mul(4.3).div(U.metres.element(r0.idx))) })
    const near = hexNormal(ntaps, textures.normal, r0.idx)
    const fade = smoothstep(3, 12, dist).oneMinus()
    gnt = gnt.add(vec3(near.x, near.y, float(0)).mul(fade.mul(0.6).mul(nearK.oneMinus())))
  }
  const gN = onSurface(N, normalize(gnt), recipe.detail.normal)
  const nW = normalize(mix(gN, rnorm, rw))
  const rough = mix(mix(grough, float(0.95), drift.mul(0.5)), rrough, rw)
  const ao = mix(mix(clamp(gao, 0.4, 1.2), float(1), nearK), float(1), rw).mul(ctx.ao ?? float(1))

  const mat = new MeshPhysicalNodeMaterial()
  mat.name = 'tatooine-ground'
  mat.colorNode = vec4(colour, 1)
  mat.roughnessNode = clamp(rough, 0.35, 1)
  mat.metalnessNode = float(0)
  mat.ior = 1.55
  mat.specularIntensity = 1
  // the street's trodden earth is less specular (street_ground.py: specular 0.35)
  mat.specularIntensityNode = mix(float(1), float(0.35), streetK)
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

