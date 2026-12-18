// Mos Eisley's street ground, as Houdini's town lane lays it (street_ground.py on
// claude/tatooine-town, town/ground/street/<version>): five Poly Haven scans at
// their scanned widths, laid by the street's masks (trodden, loose at the walls,
// crust in hollows, small stones where nobody walks) over a plain hard earth
// everywhere, each lifted where its own scan stands high, every scan read twice
// (once turned 37 degrees) and the two mixed by a 12 m noise so no tile repeats in
// sight, all brought to one measured colour. The numbers come from the export's
// street.json (scripts/tatooine/port/surfaces/street_src.py).

import { clamp, float, int, mix, mx_fractal_noise_float, smoothstep, texture, vec2, vec3 } from 'three/tsl'
import { flipGreen } from './hex.js'

const LUMA = [0.2126, 0.7152, 0.0722]

/**
 * The factor that brings a scan's mean linear colour to the street's colour:
 * chroma [R/G, B/G] and luminance (street_ground.py's gain). Pure.
 */
export function streetGain(mean, chroma, lum) {
  const [rg, bg] = chroma
  const g = lum / (LUMA[0] * rg + LUMA[1] + LUMA[2] * bg)
  return [rg * g, g, bg * g].map((t, i) => t / Math.max(1e-4, mean[i]))
}

/** Each scan's weight from the masks and its own height (0..1): (mask (0.9 h + 0.1))^2, normalised; the base scan at `base`. Pure. */
export function streetWeights(scans, masks, heights, base = 0.3) {
  const w = scans.map((s, i) => {
    const m = s.mask ? (masks[s.mask] ?? 0) : base
    return (m * (0.9 * (heights[i] ?? 0.5) + 0.1)) ** 2
  })
  const t = w.reduce((a, b) => a + b, 0) + 1e-4
  return w.map((v) => v / t)
}

/** 1 inside the street's box, easing to 0 over `featherM` at its edge. Works on TSL nodes. */
export function insideStreet(box, x, north, featherM = 3) {
  const f = (a, b, v) => smoothstep(a, a + featherM, v).mul(smoothstep(b, b - featherM, v))
  return f(box.x0, box.x1, x).mul(f(box.north0, box.north1, north))
}

/**
 * The street's colour, roughness, top-down normal (x east, y north) and weight
 * at the stage-frame position P. street: { textures (colorh, normal, arm arrays),
 * layers (the scans), layerIndex (each scan's layer in the arrays), stats (per scan:
 * mean, metres), json (street.json), masks (TSL nodes by the street's channel names) }.
 */
export function streetLayer(street, P) {
  const top = vec2(P.x, P.z.negate())
  const J = street.json
  const scans = street.layers.map((set) => ({ set, ...J.scans[set] }))
  const wmix = smoothstep(-0.25, 0.25, mx_fractal_noise_float(P.div(12).add(vec3(13, 0, 7)), 3, 2, 0.5))
  const a = (37 * Math.PI) / 180
  const ca = Math.cos(a)
  const sa = Math.sin(a)
  const rot = vec2(top.x.mul(ca).sub(top.y.mul(sa)), top.x.mul(sa).add(top.y.mul(ca)))
  const reads = scans.map((s, k) => {
    const L = int(street.layerIndex?.[k] ?? k)
    const size = s.metres
    const uv1 = top.div(size).add(vec2(0.13 * k, 0.29 * k))
    const uv2 = rot.div(size * 1.07).add(vec2(0.61 + 0.17 * k, 0.37 * k))
    const c1 = texture(street.textures.colorh, uv1).depth(L)
    const c2 = texture(street.textures.colorh, uv2).depth(L)
    const ch = mix(c1, c2, wmix)
    const n1 = flipGreen(texture(street.textures.normal, uv1).depth(L).xyz)
    const n2r = flipGreen(texture(street.textures.normal, uv2).depth(L).xyz)
    // the turned read's normal turned back into the street's frame
    const n2 = vec3(n2r.x.mul(ca).add(n2r.y.mul(sa)), n2r.y.mul(ca).sub(n2r.x.mul(sa)), n2r.z)
    const rough = mix(texture(street.textures.arm, uv1).depth(L).y, texture(street.textures.arm, uv2).depth(L).y, wmix)
    const gain = streetGain(street.stats[k].mean, J.colour.chroma, J.colour.lum)
    const m = s.mask ? clamp(street.masks[s.mask] ?? float(0), 0, 1) : float(J.base ?? 0.3)
    const lift = ch.a.mul(0.9).add(0.1)
    const w = m.mul(lift).mul(m.mul(lift))
    return { colour: ch.rgb.mul(vec3(...gain)), rough, nt: mix(n1, n2, wmix), w }
  })
  const tot = reads.map((r) => r.w).reduce((x, y) => x.add(y)).add(1e-4)
  const sum = (f) => reads.map((r) => f(r).mul(r.w)).reduce((x, y) => x.add(y)).div(tot)
  return { colour: sum((r) => r.colour), rough: sum((r) => r.rough), nt: sum((r) => r.nt), weight: insideStreet(J.box, P.x, P.z.negate()) }
}
