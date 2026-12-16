// The slip face. Sand blown over a dune's brink piles in the lee until it
// avalanches, so the lee of a living dune stands at the angle of repose,
// 30–34° in dry quartz sand. The windward back is gentle, 5–12°.
//
// The cellular sea (dunes.js) lays out where the crests are, but its slabs
// are too coarse to hold a slip face. This cuts one. Walking downwind past a
// crest, the lee may fall no slower than the angle of repose until it meets
// the floor between the dunes, the lowest ground within `floor` cells. The
// windward back is left as the sea made it. Pure.

export const REPOSE_DEG = 32
// The slip face's toe: where it meets the floor it eases out over a few
// metres, as the grainflow's apron does, not a crease. Metres of rounding.
export const TOE = 4
// A smooth maximum of a and b, rounded over k.
export const smoothMax = (a, b, k) => (a + b + Math.sqrt((a - b) * (a - b) + k * k)) / 2

/** A box blur of `r` cells, periodic, in place on a copy: the sea's slabs smoothed into a surface. */
export function blur(src, n, r) {
  const tmp = new Float32Array(n * n), out = new Float32Array(n * n)
  const w = 2 * r + 1
  for (let y = 0; y < n; y++) {
    let s = 0
    for (let k = -r; k <= r; k++) s += src[y * n + ((k + n) % n)]
    for (let x = 0; x < n; x++) {
      tmp[y * n + x] = s / w
      s += src[y * n + ((x + r + 1) % n)] - src[y * n + ((x - r + n) % n)]
    }
  }
  for (let x = 0; x < n; x++) {
    let s = 0
    for (let k = -r; k <= r; k++) s += tmp[((k + n) % n) * n + x]
    for (let y = 0; y < n; y++) {
      out[y * n + x] = s / w
      s += tmp[((y + r + 1) % n) * n + x] - tmp[((y - r + n) % n) * n + x]
    }
  }
  return out
}

/**
 * The slip faces: heights in metres on an n×n periodic grid of `cell`
 * metres, cut for each of `winds` (a grid direction [dx, dy], each -1, 0 or
 * 1: the four axes and the four diagonals) at `deg` degrees. A face across
 * a diagonal wind is cut along the diagonal, so it stands as one face, not
 * as a stair of rows. Returns a new field.
 */
export function slipFaces(height, n, cell, winds, deg = REPOSE_DEG, floor = 24, toe = TOE) {
  let out = Float32Array.from(height)
  // No face is one plane: across the wind the face's angle wanders 3° under
  // repose (grainflows come and go) and its toe from one to four times its
  // rounding. Smooth waves of whole turns round the tile, so it stays periodic.
  const wave = (row, a, b, pa, pb) => 0.5 + 0.25 * Math.sin((2 * Math.PI * a * row) / n + pa) + 0.25 * Math.sin((2 * Math.PI * b * row) / n + pb)
  const line = new Float32Array(n), low = new Float32Array(n)
  for (const [dx, dy] of winds) {
    const src = out
    out = Float32Array.from(src)
    for (let row = 0; row < n; row++) {
      const drop = Math.tan(((deg - 3 * wave(row, 23, 41, 1.3, 4.1)) * Math.PI) / 180) * cell * Math.hypot(dx, dy)
      const rowToe = toe * (1 + 3 * wave(row, 17, 29, 0.4, 2.7))
      // the line of cells along the wind, in the order the wind crosses them: a
      // row, a column or a diagonal, each n cells round the periodic grid
      const x0 = dx && !dy ? 0 : row, y0 = dx && !dy ? row : 0
      const at = (k) => (((y0 + dy * k) % n) + n) % n * n + ((((x0 + dx * k) % n) + n) % n)
      for (let k = 0; k < n; k++) line[k] = src[at(k)]
      for (let k = 0; k < n; k++) {
        let m = Infinity
        for (let r = -floor; r <= floor; r++) m = Math.min(m, line[(((k + r) % n) + n) % n])
        low[k] = m
      }
      // start from the lowest cell, so the walk begins between dunes
      let start = 0
      for (let k = 1; k < n; k++) if (line[k] < line[start]) start = k
      let brink = line[start], d = 0
      for (let s = 1; s <= n; s++) {
        const k = (start + s) % n, prev = line[(start + s - 1) % n]
        if (line[k] >= prev) {
          brink = line[k]
          d = 0
          continue
        }
        d++
        out[at(k)] = Math.min(line[k], smoothMax(low[k], brink - drop * d, rowToe))
      }
    }
  }
  return out
}

/** The steepest downhill step met walking along (dx, dy), in degrees, and the steepest uphill one. */
export function slopes(height, n, cell, [dx, dy]) {
  let down = 0, up = 0
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const j = (((y + dy) % n + n) % n) * n + (((x + dx) % n + n) % n)
      const d = (height[j] - height[y * n + x]) / (cell * Math.hypot(dx, dy))
      if (d < 0) down = Math.max(down, -d)
      else up = Math.max(up, d)
    }
  }
  const deg = (t) => (Math.atan(t) * 180) / Math.PI
  return { down: deg(down), up: deg(up) }
}
