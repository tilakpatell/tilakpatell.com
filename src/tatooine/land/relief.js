// Relief within 20 m: parallax occlusion over the surface sets' height maps,
// so ripples, pebbles and cracks stand up out of the ground and hide what is
// behind them, at the price of a march along the view ray in the fragment.
// In metres: the ground's level coordinates are its texture coordinates
// (ctx.uvMetres), and every set says its own tile and depth. Past `fadeFar`
// the relief is flat and the march is skipped.
//
//   parallaxMetres({ height, uv, view, normal, depth, steps, distance, fadeNear, fadeFar })
//     height(uvMetres, gradX, gradY) → 0..1, 1 the top (a TSL function the caller builds from its sets)
//     uv      the level position in metres (vec2: x east, z south)
//     view    unit vector from the point to the eye, world
//     normal  the ground's normal, world (the march runs in its tangent plane)
//     depth   metres from the top of the relief to its bottom
//   → { uv: the shifted position in metres, h: the height there 0..1, fade }

import { Break, Fn, If, Loop, dFdx, dFdy, float, mix, normalize, smoothstep, vec2, vec3, vec4 } from 'three/tsl'

export function parallaxMetres({ height, uv, view, normal, depth, steps = 24, distance, fadeNear = 12, fadeFar = 20 }) {
  // the tangent frame: east and south laid on the ground's plane
  const t = normalize(vec3(1, 0, 0).sub(normal.mul(normal.x)))
  const b = normalize(vec3(0, 0, 1).sub(normal.mul(normal.z)))
  const vz = view.dot(normal).max(0.12)
  const fade = float(1).sub(smoothstep(fadeNear, fadeFar, distance))
  // metres the ray runs level for each metre it sinks
  const shift = vec2(view.dot(t), view.dot(b)).div(vz).mul(depth).mul(fade)
  const gx = dFdx(uv), gy = dFdy(uv)
  const march = Fn(() => {
    const step = float(1 / steps)
    const cur = uv.toVar()
    const prev = uv.toVar()
    const sunk = float(0).toVar()
    const h = height(uv, gx, gy).toVar()
    const hPrev = h.toVar()
    If(fade.greaterThan(0.001), () => {
      Loop(steps, () => {
        If(sunk.greaterThanEqual(float(1).sub(h)), () => {
          Break()
        })
        prev.assign(cur)
        hPrev.assign(h)
        cur.subAssign(shift.mul(step))
        sunk.addAssign(step)
        h.assign(height(cur, gx, gy))
      })
      // between the last two steps, where the ray met the surface
      const after = float(1).sub(h).sub(sunk)
      const before = float(1).sub(hPrev).sub(sunk.sub(step))
      const w = after.div(after.sub(before).min(-1e-5)).clamp(0, 1)
      cur.assign(mix(cur, prev, w))
    })
    return vec4(cur, h, fade)
  })()
  return { uv: march.xy, h: march.z, fade: march.w }
}

// How deep each surface set's relief stands, top to bottom in metres (its
// height map's mean +- 3 sd): the scans' grain at their scanned width.
export const RELIEF_DEPTH_M = Object.freeze({
  pavement: 0.04,
  gravel: 0.06,
  rubble: 0.15,
  hardpan: 0.015,
  sand: 0.03,
  lag: 0.035,
  outcrop: 0.1,
  mudstone: 0.06,
  saltcrust: 0.02,
  saltmargin: 0.01,
})

/** Each layer's relief depth in metres, by the set names of the material's layers. */
export const reliefDepths = (layers, fallback = 0.03) => layers.map((s) => RELIEF_DEPTH_M[s] ?? fallback)

/**
 * The hook groundMaterial's ctx.relief takes: ({ top, layer, height }) → the
 * shifted top-down position (x east, y north, metres). `height(top, gx, gy)`
 * is the strongest set's 0..1 height there; `depth` a uniformArray of metres
 * by layer; `view` the unit vector to the eye and `normal` the ground's, both
 * in the stage frame (z south).
 */
export function groundRelief({ normal, view, distance, depth, steps = 24, fadeNear = 12, fadeFar = 20 }) {
  const south = (v) => vec2(v.x, v.y.negate())
  return ({ top, layer, height }) => {
    const r = parallaxMetres({
      height: (u, gx, gy) => height(south(u), south(gx), south(gy)),
      uv: south(top),
      view,
      normal,
      depth: depth.element(layer),
      steps,
      distance,
      fadeNear,
      fadeFar,
    })
    return south(r.uv)
  }
}
