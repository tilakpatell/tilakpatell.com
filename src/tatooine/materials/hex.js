// Hex tiling (Mikkelsen, "Practical Real-Time Hex-Tiling", JCGT 2022, the
// same as MaterialX's hextiledimage the Houdini binding uses): the plane cut
// into hexagons, each reading the texture turned, scaled and shifted its own
// way, blended across their borders, so a scan never repeats in a grid. TSL.
//
//   hexTaps(uv, opts)            the three taps at uv: { uv, gx, gy, c, s, w }
//   hexSample(taps, tex, layer)  their weighted sum, read with gradients (mips
//                                stay right across the hexagons' seams)
//   hexNormal(taps, tex, layer)  the same for a tangent-space normal map,
//                                each tap's normal turned back by its own turn

import { cos, dFdx, dFdy, float, floor, fract, mix, mx_cell_noise_float, pow, sin, step, texture, vec2, vec3, vec4 } from 'three/tsl'

const SCALE = 2 * Math.sqrt(3)
const RAD = Math.PI / 180

/**
 * The three taps of a hex-tiled read at `uv` (a vec2 node, in tiles).
 * opts: seed (node or number, so two sets never turn alike), rotationDeg
 * [from, to], scale [from, to], contrast (the blend's sharpness, as the
 * binding's falloff 0.25), taps (1 to read only the strongest: Low),
 * grad ([dx, dy] given gradients, for reads in a loop or at a shifted uv).
 */
export function hexTaps(uv, { seed = 0, rotationDeg = [0, 360], scale = [0.8, 1.25], contrast = 6, grad = null } = {}) {
  const dx = grad ? grad[0] : dFdx(uv)
  const dy = grad ? grad[1] : dFdy(uv)
  const st = uv.mul(SCALE)
  const skew = vec2(st.x.sub(st.y.mul(0.57735027)), st.y.mul(1.15470054))
  const base = floor(skew)
  const f = fract(skew)
  const z = float(1).sub(f.x).sub(f.y)
  const s = step(z, 0)
  const s2 = s.mul(2).sub(1)
  const ws = [z.negate().mul(s2), s.sub(f.y.mul(s2)), s.sub(f.x.mul(s2))]
  const vs = [base.add(vec2(s, s)), base.add(vec2(s, s.oneMinus())), base.add(vec2(s.oneMinus(), s))]
  const sd = float(seed)
  const pw = ws.map((w) => pow(w.max(0), contrast))
  const tot = pw[0].add(pw[1]).add(pw[2]).max(1e-6)
  return vs.map((v, i) => {
    const h = (k) => mx_cell_noise_float(vec3(v.x, v.y, sd.mul(7.31).add(k * 1.913)))
    const a = mix(rotationDeg[0] * RAD, rotationDeg[1] * RAD, h(0))
    const c = cos(a)
    const sn = sin(a)
    const sc = mix(scale[0], scale[1], h(1))
    const centre = vec2(v.x.add(v.y.mul(0.5)), v.y.mul(0.8660254)).div(SCALE)
    const rot = (d) => vec2(c.mul(d.x).sub(sn.mul(d.y)), sn.mul(d.x).add(c.mul(d.y))).div(sc)
    return { uv: rot(uv.sub(centre)).add(centre).add(vec2(h(2), h(3))), gx: rot(dx), gy: rot(dy), c, s: sn, w: pw[i].div(tot) }
  })
}

/**
 * A tangent-space normal from an OpenGL-convention map (green toward the
 * image's top) read from KTX2, whose rows are not flipped: the top row lies at
 * v = 0, so green points down v and is turned back here. 0..1 in, -1..1 out.
 */
export const flipGreen = (rgb) => vec3(rgb.x.mul(2).sub(1), rgb.y.mul(-2).add(1), rgb.z.mul(2).sub(1))

/** One tap's read (with its gradients) of a texture, or of an array texture's layer. */
export const hexRead = (tex, t, layer = null) => {
  const n = texture(tex, t.uv).grad(t.gx, t.gy)
  return layer == null ? n : n.depth(layer)
}

/** The taps' weighted sum of a texture (an array texture's `layer`, or a plain one). */
export function hexSample(taps, tex, layer = null) {
  let acc = null
  for (const t of taps) {
    const v = vec4(hexRead(tex, t, layer)).mul(t.w)
    acc = acc ? acc.add(v) : v
  }
  return acc
}

/** A tangent-space normal map read hex-tiled: xy of each tap turned back into the plane's frame, then summed (not yet normalised). */
export function hexNormal(taps, tex, layer = null) {
  let acc = null
  for (const t of taps) {
    const n = flipGreen(vec3(hexRead(tex, t, layer)))
    const v = vec3(t.c.mul(n.x).add(t.s.mul(n.y)), t.c.mul(n.y).sub(t.s.mul(n.x)), n.z).mul(t.w)
    acc = acc ? acc.add(v) : v
  }
  return acc
}
