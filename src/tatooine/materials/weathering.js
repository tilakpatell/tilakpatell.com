// Weathering by cause, in TSL (+0 raw GLSL, no textures, so no samplers): the
// wind and what it does to sand and rock, the rock's fractures, and the
// small relief each loose ground has. Shared by the port's ground
// (materials/ground.js), the stand-in ground players see
// (world/standInGround.js) and the rocks (ecology/ecologyMaterials.js), so a
// boulder, the cliff it fell from and the floor round it weather alike.
//
// The causes, and where their numbers come from:
// - The wind (air/wind.js, planet/wind.json): from 250°, turned along the
//   contour by the slope. Its ripples lie square across it, 8-15 cm apart and
//   a few millimetres high, a long gentle stoss facing the wind and a short
//   steep lee (Bagnold 1941; Sharp 1963). Its sand settles in the lee, where
//   upwind ground stands above a line falling at 15° (Werner 1995), and it
//   blasts the faces that meet it, lowest down (saltation stays within a
//   metre or so of the ground: ventifacts, Laity 1994), stripping their
//   varnish.
// - The rock: sedimentary beds in sets of different thickness, each standing
//   out or cut back as it is hard or soft, parted at its boundaries; two
//   near-orthogonal sets of vertical joints, systematic, which cross most
//   beds and stop at some, the blocks between them set a little in or out.
// - The loose grounds: salt crust in polygons with raised pressure ridges; a
//   hardpan crazed by hairline cracks; mud in desiccation polygons, open
//   cracks and curled plate edges; a pavement of domed, varnished pebbles.
//
// Every relief here is a height in metres; bumpNormal turns a sum of them
// into a normal from the screen's derivatives (Mikkelsen 2010), and each fades
// where a pixel is coarser than its feature, so none of it shimmers.

import {
  abs, atan, cos, cross, dFdx, dFdy, dot, float, floor, fract, fwidth, length, max, mix, mx_cell_noise_float, mx_noise_float,
  mx_worley_noise_vec2, normalize, sign, sin, smoothstep, step, vec2, vec3,
} from 'three/tsl'
import { REGION_WIND, SHADOW_DEG, STEER, WIND_TOWARD } from '../air/wind.js'

const RAD = Math.PI / 180

/** The region's wind toward 70°, stage (x, z). */
export const regionWind = () => vec2(WIND_TOWARD[0], WIND_TOWARD[1])

/** air/wind.js's steerWind: the wind turned along the contour by the slope under the normal N. A unit vec2 (x, z). */
export function windNode(N, base = regionWind()) {
  const g = vec2(N.x, N.z).negate().div(max(N.y, 0.08))
  const m = length(g)
  const u = g.div(m.max(1e-5))
  const s = smoothstep(STEER.slope[0], STEER.slope[1], m).mul(STEER.share)
  return normalize(base.sub(u.mul(dot(base, u).mul(s))))
}

/** The wind wandering a few degrees from tens of metres to tens of metres (the day's turning, planet/wind.json's 25°, kept in the sand). */
export function wanderWind(w, p, deg = REGION_WIND.variesDeg / 3) {
  const a = mx_noise_float(vec3(p.x.div(31), 7.1, p.y.div(31))).mul(deg * RAD)
  const c = cos(a), s = sin(a)
  return vec2(w.x.mul(c).sub(w.y.mul(s)), w.x.mul(s).add(w.y.mul(c)))
}

/**
 * Which way a surface faces the wind: `windward` 0..1 on the faces that meet
 * it, `lee` 0..1 on the faces it has passed, both by how upright the face is
 * (a flat has neither).
 */
export function exposure(N, w) {
  const f = dot(vec2(N.x, N.z), w).negate()
  return { windward: smoothstep(0.05, 0.75, f), lee: smoothstep(0.05, 0.75, f.negate()) }
}

/** The tangent of the wind's shadow angle (Werner's 15°), for a lee found from heights upwind. */
export const SHADOW_TAN = Math.tan(SHADOW_DEG * RAD)

/** A normal bent by a height field H (metres, any node) over the surface at P with normal N: Mikkelsen's surface gradient from the screen's derivatives. */
export function bumpNormal(N, P, H) {
  const dpx = dFdx(P), dpy = dFdy(P)
  const r1 = cross(dpy, N), r2 = cross(N, dpx)
  const det = dot(dpx, r1)
  const grad = r1.mul(dFdx(H)).add(r2.mul(dFdy(H))).mul(sign(det))
  return normalize(max(abs(det), 1e-12).mul(N).sub(grad))
}

/** 1 where a feature `size` metres across spans a few pixels at p (a vec2 in metres), easing to 0 as it falls under one. */
export const footprintFade = (p, size, from = 0.9, to = 0.3) => smoothstep(from, to, fwidth(p.x).add(fwidth(p.y)).div(size))

/**
 * Wind ripples at the level point p (vec2, metres) under the wind w: height
 * (metres), a shade (troughs a little darker, where the coarse grains lie)
 * and how much of them is drawn here.
 *
 * p is metres from the stage's origin, a kilometre or two out, so nothing
 * that varies over the land may multiply it: a phase dot(p, w) / spacing with
 * the wind w turned a degree, or the spacing changed a little, slides by
 * metres from pixel to pixel and swims into rings. So the phase is read along
 * fixed bearings `stepDeg` apart round the region's wind (the two nearest the
 * local wind blended), at one mean spacing, and the spacing opens and closes
 * by a bounded warp of the phase (`warp` ripples over tens of metres), which
 * keeps the local spacing within `spacing`.
 */
export const RIPPLE = Object.freeze({ spacing: Object.freeze([0.085, 0.15]), mean: 0.115, warp: 24, height: 0.006, stoss: 0.74, stepDeg: 12, steps: 3 })
function rippleAlong(p, dir, warp) {
  const across = vec2(dir.y.negate(), dir.x)
  const a = dot(p, dir), c = dot(p, across)
  // crests wander and fork: the phase bends along the crest and across it
  const bend = mx_noise_float(vec3(c.mul(1.3), a.mul(0.35), 3.7)).mul(0.9).add(mx_noise_float(vec3(c.mul(4.1), a.mul(1.2), 9.2)).mul(0.22))
  const f = fract(a.div(RIPPLE.mean).add(warp).add(bend))
  // a long stoss rising with the wind, a short lee falling away: the crest leans downwind
  const tri = f.div(RIPPLE.stoss).min(f.oneMinus().div(1 - RIPPLE.stoss))
  // how many ripples a pixel spans, from the footprint (not fwidth of the phase, which jumps where the bearing steps)
  const per = fwidth(p.x).mul(abs(dir.x)).add(fwidth(p.y).mul(abs(dir.y))).div(RIPPLE.spacing[0])
  return { h: tri.mul(tri).mul(tri.mul(-2).add(3)), fade: smoothstep(0.42, 0.16, per) }
}
export function windRipples(p, w) {
  const base = regionWind()
  // the spacing's slow opening and closing, as a phase (bounded, so p is never multiplied by it)
  const warp = mx_noise_float(vec3(p.x.mul(0.06), 5.3, p.y.mul(0.06))).mul(RIPPLE.warp)
  // the local wind's turn from the region's, in steps; the bearings either side of it
  const t = atan(base.x.mul(w.y).sub(base.y.mul(w.x)), dot(base, w)).div(RIPPLE.stepDeg * RAD).clamp(-RIPPLE.steps, RIPPLE.steps)
  const k = floor(t).min(RIPPLE.steps - 1)
  const share = t.sub(k)
  const turned = (n) => {
    const ang = n.mul(RIPPLE.stepDeg * RAD)
    const c = cos(ang), s = sin(ang)
    return vec2(base.x.mul(c).sub(base.y.mul(s)), base.x.mul(s).add(base.y.mul(c)))
  }
  const r0 = rippleAlong(p, turned(k), warp)
  const r1 = rippleAlong(p, turned(k.add(1)), warp)
  const h = mix(r0.h.mul(r0.fade), r1.h.mul(r1.fade), share)
  const fade = mix(r0.fade, r1.fade, share)
  return { h: h.mul(RIPPLE.height), shade: mix(float(1), mix(float(0.93), float(1.04), h), fade), fade }
}

/**
 * Quartz glints: one grain in a few dozen catches the suns as a tiny mirror
 * (glossy, its facet tilted at random); seen against a low sun the Fresnel
 * term makes them flash. `k` 0..1 where a glinting grain is, `tilt` its facet
 * (world, level), faded out where a grain is under a pixel or two.
 */
export function quartzGlint(p, cell = 0.016) {
  const g = p.div(cell)
  const id = floor(g)
  const r = mx_cell_noise_float(vec3(id.x, id.y, 17))
  const grain = smoothstep(0.45, 0.22, length(fract(g).sub(0.5)))
  const k = smoothstep(0.952, 0.972, r).mul(grain).mul(footprintFade(p, cell, 1.1, 0.45))
  // facets within about 15° of level: tilted further, a grain turned from a low sun reads as a black dot, not a glint
  const tilt = vec3(mx_cell_noise_float(vec3(id.x, id.y, 29)).sub(0.5), 0, mx_cell_noise_float(vec3(id.x, id.y, 41)).sub(0.5)).mul(0.55)
  return { k, tilt }
}

/** A normal and roughness with the glints in. */
export function withGlint(N, rough, glint) {
  return { normal: normalize(N.add(glint.tilt.mul(glint.k))), roughness: mix(rough, float(0.2), glint.k) }
}

/** The rock's beds (metres thick, metres a bed stands out or cuts back) and joint sets (bearing of the planes' normal, mean spacing in metres). */
export const FRACTURE = Object.freeze({
  beds: Object.freeze([Object.freeze([1.7, 0.05]), Object.freeze([0.62, 0.022]), Object.freeze([0.21, 0.008])]),
  joints: Object.freeze([Object.freeze([28, 2.6]), Object.freeze([116, 3.8])]),
  jointWidth: 0.05,
  jointDepth: 0.07,
  block: 0.035,
})

/**
 * Fractured sedimentary rock at the stage point P (metres): its relief `h`,
 * where it is cracked (`crack`, the open joints) and parted (`parting`, the
 * beds' boundaries), both 0..1. `near` 0..1 fades the finest of it.
 */
export function fracturedRock(P, near = float(1)) {
  const warp = mx_noise_float(P.mul(0.045)).mul(0.9).add(mx_noise_float(P.mul(0.29)).mul(0.16))
  const y = P.y.add(warp)
  // about a pixel's metres on the face: a feature narrower than a pixel or two is drawn as a soft line, and its
  // relief is left out (bent into the normal it would flash as a dashed bright line)
  const foot = fwidth(P.x).add(fwidth(P.y)).add(fwidth(P.z)).mul(0.6)
  let h = float(0)
  let parting = float(0)
  FRACTURE.beds.forEach(([thick, stand], i) => {
    const u = y.div(thick).add(0.37 * i)
    const k = floor(u), f = fract(u)
    const band = thick * 0.07
    const fine = (i === 2 ? near : float(1)).mul(smoothstep(band * 0.9, band * 0.35, foot))
    // a hard bed stands out, a soft one is cut back; at each boundary the parting is a groove
    const out = mx_cell_noise_float(vec3(k, 13 * i + 1, 0.5)).sub(0.5).mul(stand * 2)
    const lip = smoothstep(0, 0.07, f).mul(smoothstep(1, 0.88, f))
    h = h.add(out.mul(lip).sub(lip.oneMinus().mul(stand)).mul(fine))
    parting = max(parting, lip.oneMinus().mul(fine).mul(1 - 0.3 * i))
  })
  // a joint's relief only where its crack spans a few pixels
  const sharp = smoothstep(FRACTURE.jointWidth, FRACTURE.jointWidth * 0.35, foot)
  // joints: two vertical sets, staggered where a thick bed stops them
  const bed = floor(y.div(FRACTURE.beds[0][0]))
  let crack = float(0)
  FRACTURE.joints.forEach(([deg, spacing], j) => {
    const dir = vec2(Math.cos(deg * RAD), Math.sin(deg * RAD))
    const jog = step(0.62, mx_cell_noise_float(vec3(bed, 7 * j + 3, 1.5))).mul(mx_cell_noise_float(vec3(bed, 7 * j + 4, 2.5)))
    // a joint's trace is never ruled: it bends over metres and jags over centimetres
    const jag = mx_noise_float(P.mul(1.3).add(9 * j))
    const trace = mx_noise_float(P.mul(0.19).add(5 * j)).mul(0.3).add(jag.mul(0.05))
    const s = dot(vec2(P.x, P.z), dir).div(spacing).add(trace).add(jog)
    const id = floor(s.add(0.5))
    const d = abs(fract(s.add(0.5)).sub(0.5)).mul(spacing)
    const open = step(mx_cell_noise_float(vec3(id, bed, 11 * j + 2)), 0.82)
    // it opens and pinches along its length
    const pinch = smoothstep(-0.55, 0.45, jag.mul(-1.4).add(0.1))
    const width = mx_cell_noise_float(vec3(id, bed, 11 * j + 5)).mul(0.8).add(0.6).mul(FRACTURE.jointWidth).mul(pinch.mul(0.85).add(0.15))
    // drawn at least a pixel and a half wide, and as much fainter as it is wider than the crack
    const drawn = max(width, foot.mul(1.5))
    crack = max(crack, smoothstep(drawn, drawn.mul(0.2), d).mul(width.div(drawn)).mul(open).mul(pinch.mul(0.6).add(0.4)))
    h = h.add(mx_cell_noise_float(vec3(id, bed, 17 * j + 5)).sub(0.5).mul(FRACTURE.block).mul(sharp))
  })
  h = h.sub(crack.mul(FRACTURE.jointDepth).mul(sharp))
  // the grain of the stone
  h = h.add(mx_noise_float(P.mul(6.5)).mul(0.005).mul(near))
  return { h, crack, parting }
}

/**
 * The loose grounds' own small relief at the level point p (vec2, metres),
 * by share: salt crust, hardpan, mud, gravel (each a float node 0..1).
 * Returns the height (metres), a shade and a roughness to mix toward (`rough`, by `roughShare`).
 */
export const LOOSE = Object.freeze({ saltPlate: 1.15, hardpanCell: 0.42, mudCell: 0.21, pebble: 0.045 })
export function looseRelief(p, { salt = float(0), hardpan = float(0), mud = float(0), gravel = float(0) } = {}) {
  // salt crust: plates a metre across, their edges pushed up into ridges as the salt grows
  const sp = mx_worley_noise_vec2(p.div(LOOSE.saltPlate))
  const ridge = smoothstep(0.14, 0, sp.y.sub(sp.x)).mul(footprintFade(p, LOOSE.saltPlate * 0.12))
  const saltH = ridge.mul(0.022).add(mx_noise_float(vec3(p.x.mul(11), 1.3, p.y.mul(11))).mul(0.0015))
  // hardpan: a faint crazing of hairline cracks in its crust (the plain is mostly silt and fine gravel over it)
  const hp = mx_worley_noise_vec2(p.div(LOOSE.hardpanCell).add(17.3))
  const hairline = smoothstep(0.06, 0, hp.y.sub(hp.x)).mul(footprintFade(p, LOOSE.hardpanCell * 0.1))
  // mud: open desiccation cracks, each plate's edge curled up
  const mp = mx_worley_noise_vec2(p.div(LOOSE.mudCell).add(41.7))
  const e = mp.y.sub(mp.x)
  const mudFade = footprintFade(p, LOOSE.mudCell * 0.15)
  const gap = smoothstep(0.08, 0, e).mul(mudFade)
  const curl = smoothstep(0.08, 0.2, e).mul(smoothstep(0.5, 0.2, e)).mul(mudFade)
  // gravel: pebbles packed into a pavement, domed, their tops varnished
  const gp = mx_worley_noise_vec2(p.div(LOOSE.pebble).add(5.1))
  const pebFade = footprintFade(p, LOOSE.pebble)
  const dome = smoothstep(0.7, 0.05, gp.x).mul(pebFade)
  const h = saltH.mul(salt).sub(hairline.mul(0.0025).mul(hardpan)).add(curl.mul(0.003).sub(gap.mul(0.012)).mul(mud)).add(dome.mul(0.011).mul(gravel))
  const shade = float(1)
    .add(ridge.mul(0.1).mul(salt))
    .sub(hairline.mul(0.09).mul(hardpan))
    .sub(gap.mul(0.4).mul(mud))
    .sub(dome.mul(0.14).mul(gravel))
  const rough = mix(float(0.82), float(0.72), dome.mul(gravel))
  const roughShare = salt.add(gravel).add(mud).min(1)
  return { h, shade, rough, roughShare }
}
