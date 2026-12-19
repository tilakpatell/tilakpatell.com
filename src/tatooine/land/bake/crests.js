// Where sand streams off the dunes in a wind: the brinks, where a gentle
// back breaks over a slip face. For the light lane's storms (its
// light.setCrests): per texel, R the share that is brink (0..1) and G the
// direction the slip face falls, as an angle over a turn (0..1, 0 = +x,
// a quarter = +z). Pure.

const deg = (t) => (Math.atan(t) * 180) / Math.PI

/**
 * The crest mask of an n×n height field `cell` metres apart: a Uint8Array of
 * n×n×2. A texel is brink where it stands gentler than `back`° and the ground
 * a texel down its fall stands steeper than `face`°.
 */
export function crestMask(h, n, cell, back = 20, face = 26) {
  const out = new Uint8Array(n * n * 2)
  const at = (i, j) => h[Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))]
  const grad = (i, j) => [(at(i + 1, j) - at(i - 1, j)) / (2 * cell), (at(i, j + 1) - at(i, j - 1)) / (2 * cell)]
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const [gx, gz] = grad(i, j)
      const g = Math.hypot(gx, gz)
      if (g < 1e-4) continue
      // a texel down the fall
      const di = Math.round(-gx / g), dj = Math.round(-gz / g)
      const [hx, hz] = grad(i + di, j + dj)
      const here = deg(g), below = deg(Math.hypot(hx, hz))
      const brink = Math.min(1, Math.max(0, (below - face) / 6)) * Math.min(1, Math.max(0, (back - here) / 6))
      out[(j * n + i) * 2] = Math.round(255 * brink)
      // the fall, downhill: -gradient
      let a = Math.atan2(-gz, -gx) / (2 * Math.PI)
      if (a < 0) a += 1
      out[(j * n + i) * 2 + 1] = Math.round(255 * a)
    }
  }
  return out
}
