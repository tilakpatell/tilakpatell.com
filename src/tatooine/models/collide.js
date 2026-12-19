// What the walker may not walk through: each placed model's collision hulls
// (physics/collision's hulls and boxes, wall pieces' hulls, the town's houses
// as boxes; build.mjs writes them as planes in the model's own frame), put
// where the instance stands and pushed against. No physics engine: a walker
// is an upright cylinder, a hull a set of planes. Pure.

/** A hull's planes [nx, ny, nz, d] (n·p + d <= 0 inside) moved by a column-major 4x4 `e` (three's Matrix4.elements). */
export function planesToWorld(planes, e) {
  // normals go by the inverse transpose of the upper 3x3; d from a point on each plane
  const a = e[0], b = e[4], c = e[8], d = e[1], f = e[5], g = e[9], h = e[2], i = e[6], j = e[10]
  const A = f * j - g * i, B = -(d * j - g * h), C = d * i - f * h
  const det = a * A + b * B + c * C
  const inv = [A / det, (c * i - b * j) / det, (b * g - c * f) / det, B / det, (a * j - c * h) / det, (c * d - a * g) / det, C / det, (b * h - a * i) / det, (a * f - b * d) / det]
  // inv is row-major: inv[r*3+k]; inverse transpose maps n to inv^T n
  return planes.map(([nx, ny, nz, dd]) => {
    const wx = inv[0] * nx + inv[3] * ny + inv[6] * nz
    const wy = inv[1] * nx + inv[4] * ny + inv[7] * nz
    const wz = inv[2] * nx + inv[5] * ny + inv[8] * nz
    const l = Math.hypot(wx, wy, wz) || 1
    // a point on the local plane: -d n
    const px = -dd * nx, py = -dd * ny, pz = -dd * nz
    const qx = e[0] * px + e[4] * py + e[8] * pz + e[12]
    const qy = e[1] * px + e[5] * py + e[9] * pz + e[13]
    const qz = e[2] * px + e[6] * py + e[10] * pz + e[14]
    const n = [wx / l, wy / l, wz / l]
    return [n[0], n[1], n[2], -(n[0] * qx + n[1] * qy + n[2] * qz)]
  })
}

/** The planes of a box of half-sizes h about centre c, in its own frame. */
export const boxPlanes = (c, h) => [
  [1, 0, 0, -(c[0] + h[0])], [-1, 0, 0, c[0] - h[0]],
  [0, 1, 0, -(c[1] + h[1])], [0, -1, 0, c[1] - h[1]],
  [0, 0, 1, -(c[2] + h[2])], [0, 0, -1, c[2] - h[2]],
]

/**
 * Push a walker (feet at p, an upright cylinder of `radius` and `height`) out
 * of world-space hulls (arrays of planes). Steps up to `step` metres high are
 * walked over. Returns the moved feet position and whether it was pushed.
 */
export function pushOut(p, { radius = 0.3, height = 1.8, step = 0.35 } = {}, hulls, iterations = 3) {
  const out = [p[0], p[1], p[2]]
  let pushed = false
  for (let it = 0; it < iterations; it++) {
    let moved = false
    for (const planes of hulls) {
      // the hull's height span at the walker: tested at the body's middle, above the step
      let best = -Infinity, bn = null
      let inside = true
      for (const [nx, ny, nz, d] of planes) {
        // vertical planes push sideways; the top and bottom say whether the body overlaps in height
        if (Math.abs(ny) > 0.7) {
          const yTest = ny > 0 ? out[1] + step : out[1] + height
          if (nx * out[0] + ny * yTest + nz * out[2] + d > 0) { inside = false; break }
          continue
        }
        const yMid = out[1] + Math.max(step, height / 2)
        const s = nx * out[0] + ny * yMid + nz * out[2] + d
        const hl = Math.hypot(nx, nz)
        const sd = s / hl
        if (sd > radius) { inside = false; break }
        if (sd > best) { best = sd; bn = [nx / hl, nz / hl] }
      }
      if (!inside || !bn) continue
      const push = radius - best
      out[0] += bn[0] * push
      out[2] += bn[1] * push
      moved = pushed = true
    }
    if (!moved) break
  }
  return { p: out, pushed }
}
