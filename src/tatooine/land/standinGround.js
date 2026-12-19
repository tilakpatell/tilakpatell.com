// A stand-in for site-materials' groundMaterial(ctx) that wears the bucket's
// scanned sets (textures/tatooine: colour, normal, height, ARM), so the
// ground's relief can be seen and judged before the materials lane lands.
// Each set is laid in metres at its own tile, picked by the land's masks,
// mixed by height (the higher grain shows through), and marched for parallax
// within 20 m (./relief.js). The real look, its KTX2 sets and wear, is the
// materials lane's.
//
//   standinGround({ color, nh, arm, sets }) → (ctx) => { colorNode, normalNode, roughnessNode, aoNode, … }
//     color, nh, arm: array textures, one layer a set (nh: the normal in RGB, the height in A)
//     sets: [{ name, tile (m), depth (m), tint: [r, g, b] (to the set's measured albedo), weight(masks) → node }]

import { float, max, mix, mx_noise_float, normalize, pow, smoothstep, texture, transformNormalToView, vec2, vec3 } from 'three/tsl'
import { curveEye, curvedNormal } from './curve.js'
import { parallaxMetres } from './relief.js'

export function standinGround({ color, nh, arm, sets }) {
  return (ctx) => {
    const n = ctx.normalFlat
    const p = ctx.positionWorld
    const view = normalize(vec3(curveEye).sub(p))
    // the sets' shares from the masks, normalised
    let total = float(1e-4)
    const raw = sets.map((s) => {
      const w = s.weight(ctx.masks).max(0)
      total = total.add(w)
      return w
    })
    const share = raw.map((w) => w.div(total))
    let depth = float(0)
    sets.forEach((s, k) => (depth = depth.add(share[k].mul(s.depth))))
    depth = depth.max(1e-3)
    const at = (map, k, uv, gx, gy) => texture(map, uv.div(sets[k].tile)).depth(k).grad(gx.div(sets[k].tile), gy.div(sets[k].tile))
    // the mixed height, each set in metres, as 0..1 of the deepest
    const height = (uv, gx, gy) => {
      let h = float(0)
      sets.forEach((s, k) => (h = h.add(at(nh, k, uv, gx, gy).w.mul(s.depth).mul(share[k]))))
      return h.div(depth)
    }
    const r = parallaxMetres({ height, uv: ctx.uvMetres, view, normal: n, depth, distance: ctx.distance })
    const uv = r.uv
    // height blend: a set shows through where its own grain stands higher
    let wsum = float(1e-4)
    const hb = sets.map((s, k) => {
      const hk = texture(nh, uv.div(s.tile)).depth(k).w
      const w = share[k].mul(pow(hk.mul(s.depth).add(0.004), 2)).add(share[k].mul(1e-5))
      wsum = wsum.add(w)
      return w
    })
    // no repeat: each set is read again turned 37.5° at 1.21 of its scale, the two mixed by a slow noise
    const ca = Math.cos(0.6545), sa = Math.sin(0.6545)
    const uv2 = vec2(uv.x.mul(ca).sub(uv.y.mul(sa)), uv.x.mul(sa).add(uv.y.mul(ca))).mul(1.21).add(vec2(17.3, -41.9))
    const m = smoothstep(-0.25, 0.25, mx_noise_float(uv.mul(1 / 9)).add(mx_noise_float(uv.mul(1 / 37)).mul(0.6)))
    const unturn = (v) => vec3(v.x.mul(ca).add(v.y.mul(sa)), v.y.mul(ca).sub(v.x.mul(sa)), v.z)
    let col = vec3(0), nt = vec3(0), rough = float(0), occl = float(0)
    sets.forEach((s, k) => {
      const w = hb[k].div(wsum)
      const c1 = texture(color, uv.div(s.tile)).depth(k).rgb, c2 = texture(color, uv2.div(s.tile)).depth(k).rgb
      col = col.add(mix(c1, c2, m).mul(vec3(...s.tint)).mul(w))
      const n1 = texture(nh, uv.div(s.tile)).depth(k).rgb.mul(2).sub(1)
      const n2 = unturn(texture(nh, uv2.div(s.tile)).depth(k).rgb.mul(2).sub(1))
      nt = nt.add(mix(n1, n2, m).mul(w))
      const a = texture(arm, uv.div(s.tile)).depth(k)
      rough = rough.add(a.g.mul(w))
      occl = occl.add(a.r.mul(w))
    })
    // the detail normal fades as its tile shrinks under a few pixels
    const fade = float(1).sub(smoothstep(60, 400, ctx.distance))
    const t = normalize(vec3(1, 0, 0).sub(n.mul(n.x)))
    const b = normalize(vec3(0, 0, 1).sub(n.mul(n.z)))
    const ntS = mix(vec3(0, 0, 1), normalize(nt), fade)
    const detail = normalize(t.mul(ntS.x).sub(b.mul(ntS.y)).add(n.mul(ntS.z)))
    const world = curvedNormal(detail, p)
    return {
      colorNode: col,
      normalNode: transformNormalToView(world),
      roughnessNode: rough.clamp(0.35, 1),
      metalnessNode: float(0),
      aoNode: ctx.skyVisibility.mul(ctx.ao).mul(mix(float(1), occl, fade)),
      reliefHeight: max(r.h, 0),
    }
  }
}
