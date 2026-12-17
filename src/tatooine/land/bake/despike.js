// Needles out of a height field: peaks narrow in every direction, which no
// rock stands as (a 6 m pillar 190 m tall), and which erosion on a grid can
// leave behind (Houdini's region had about 5,000 standing over 15 m above
// all four neighbours), and fins a sample wide and a few long. The field is opened (the minimum, then the maximum)
// along a five-sample line in each of four directions, and the highest of
// the four openings kept: a mesa, a butte, a ledge or a knife-edge ridge is
// long along some line and survives it, a pillar survives none. An opening
// never raises the ground, so every hollow and canyon stays. The field is
// held to the opening plus a tolerance, so roughness under it stays. Pure.

// samples each way: a line five long, so a fin shorter than that goes and a ridge longer stays
const REACH = 2
const LINES = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
]

// the min or max of each sample and its `reach` neighbours each way along (di, dj), the edge clamped
function line(src, n, di, dj, reach, pick) {
  const out = new Float32Array(src.length)
  const clamp = (v) => Math.min(n - 1, Math.max(0, v))
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      let v = src[j * n + i]
      for (let r = 1; r <= reach; r++) v = pick(v, src[clamp(j - r * dj) * n + clamp(i - r * di)], src[clamp(j + r * dj) * n + clamp(i + r * di)])
      out[j * n + i] = v
    }
  }
  return out
}

/**
 * The field with its needles cut to the opening plus `tolerance` metres:
 * { height: Float32Array, cut: how many samples were lowered, most: the
 * deepest cut in metres }. `height` is n×n.
 */
export function despike(height, n, tolerance) {
  const opened = new Float32Array(height.length).fill(-Infinity)
  for (const [di, dj] of LINES) {
    const o = line(line(height, n, di, dj, REACH, Math.min), n, di, dj, REACH, Math.max)
    for (let k = 0; k < o.length; k++) opened[k] = Math.max(opened[k], o[k])
  }
  const out = new Float32Array(height.length)
  let cut = 0, most = 0
  for (let k = 0; k < height.length; k++) {
    const top = opened[k] + tolerance
    if (height[k] > top) {
      out[k] = top
      cut++
      most = Math.max(most, height[k] - top)
    } else out[k] = height[k]
  }
  return { height: out, cut, most }
}

/**
 * The field low-passed by a [1/4, 1/2, 1/4] tent across and down, `passes`
 * times, at its own size: what a coarser read of it must see first, so
 * every other sample of a cliff stepped one sample at a time (Houdini's rims
 * do) reads as a steep wall and not as a needle. n×n.
 */
export function tent(height, n, passes = 1) {
  let src = height
  const clamp = (v) => Math.min(n - 1, Math.max(0, v))
  for (let p = 0; p < passes; p++) {
    const rows = new Float32Array(src.length)
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) rows[j * n + i] = 0.25 * src[j * n + clamp(i - 1)] + 0.5 * src[j * n + i] + 0.25 * src[j * n + clamp(i + 1)]
    const out = new Float32Array(src.length)
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) out[j * n + i] = 0.25 * rows[clamp(j - 1) * n + i] + 0.5 * rows[j * n + i] + 0.25 * rows[clamp(j + 1) * n + i]
    src = out
  }
  return src
}
