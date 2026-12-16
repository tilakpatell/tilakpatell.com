// Setting stamps into a world's ground (the bake's heights, metres, a texel
// per grid position). Each placement says which stamp, where (a unit
// centre), how big (its footprint across, km, stretched by `stretch`), how
// high (its relief, m), turned by `angle` (a cosine and sine, so no
// trigonometry decides the bake), perhaps mirrored, and how:
//   'add'  what the form raises above its rim stands on the ground as it is
//          (volcanoes, ranges; a lower plain in the source is not the form);
//   'set'  the form replaces the ground about the local level, keeping a
//          share `keep` of the ground's own relief (canyons, calderas,
//          craters, fjords), so the ground's grain runs on through it.
// Only the placements entering at `level` (a level of the bake's chain) are
// set by one call. The stamp's mask fades it out along the form's own outline, and the
// outline itself is warped by a small hashed field, so no two placements
// of one stamp end alike. The local level is the mean of the ground round
// the form, under the mask's outside. The bake erodes the result again.
import { hash32 } from './hash.js'

export function frameOf(c) {
  const up = Math.abs(c[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
  let e1 = [up[1] * c[2] - up[2] * c[1], up[2] * c[0] - up[0] * c[2], up[0] * c[1] - up[1] * c[0]]
  const l = Math.sqrt(e1[0] * e1[0] + e1[1] * e1[1] + e1[2] * e1[2])
  e1 = [e1[0] / l, e1[1] / l, e1[2] / l]
  const e2 = [c[1] * e1[2] - c[2] * e1[1], c[2] * e1[0] - c[0] * e1[2], c[0] * e1[1] - c[1] * e1[0]]
  return [e1, e2]
}

const fade = t => t * t * (3 - 2 * t)
// The outline's warp: value noise on a 3 x 3 and a 7 x 7 lattice over the
// stamp, from the hash, -1..1.
function warpField(seed, u, v, axis) {
  return 0.7 * (2 * octave(seed, u * 3, v * 3, axis) - 1) + 0.3 * (2 * octave(seed + 1, u * 7, v * 7, axis) - 1)
}
function octave(seed, x, y, axis) {
  const i = Math.floor(x), j = Math.floor(y), fx = fade(x - i), fy = fade(y - j)
  const at = (a, b) => hash32(seed, axis, a, b) / 4294967296
  return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy
}

// Catmull-Rom through a field of N x N cells at continuous cell coordinates.
function cubic(f, N, x, y) {
  const i = Math.floor(x), j = Math.floor(y), tx = x - i, ty = y - j
  const w = t => [((-t + 2) * t - 1) * t / 2, ((3 * t - 5) * t * t + 2) / 2, ((-3 * t + 4) * t + 1) * t / 2, (t - 1) * t * t / 2]
  const wx = w(tx), wy = w(ty)
  let s = 0
  for (let b = 0; b < 4; b++) {
    const y1 = Math.min(N - 1, Math.max(0, j + b - 1))
    let r = 0
    for (let a = 0; a < 4; a++) r += wx[a] * f[y1 * N + Math.min(N - 1, Math.max(0, i + a - 1))]
    s += wy[b] * r
  }
  return s
}
function linear(f, N, x, y) {
  const cx = Math.min(N - 1.001, Math.max(0, x)), cy = Math.min(N - 1.001, Math.max(0, y))
  const i = Math.floor(cx), j = Math.floor(cy), tx = cx - i, ty = cy - j
  return (f[j * N + i] * (1 - tx) + f[j * N + i + 1] * tx) * (1 - ty) + (f[(j + 1) * N + i] * (1 - tx) + f[(j + 1) * N + i + 1] * tx) * ty
}

export const WARP = 0.08

// Where texel k falls in the placement's stamp, as stamp coordinates 0..1,
// or null outside its square.
function stampCoords(pos, k, p, frame, R, out) {
  const x = pos[k * 3], y = pos[k * 3 + 1], z = pos[k * 3 + 2], c = p.centre
  const d = x * c[0] + y * c[1] + z * c[2]
  if (d <= 0) return null
  const [e1, e2] = frame
  const a = (x * e1[0] + y * e1[1] + z * e1[2]) / d * R, b = (x * e2[0] + y * e2[1] + z * e2[2]) / d * R
  const [cs, sn] = p.angle, size = p.sizeKm * 1000
  let u = (a * cs + b * sn) / (size * p.stretch[0]) + 0.5
  const v = (-a * sn + b * cs) / (size * p.stretch[1]) + 0.5
  if (p.mirror) u = 1 - u
  if (u < -WARP || u > 1 + WARP || v < -WARP || v > 1 + WARP) return null
  out[0] = u + WARP * warpField(p.warp, u, v, 0)
  out[1] = v + WARP * warpField(p.warp, u, v, 1)
  return out
}

export function blendStamps(grid, h, placements, library, { radiusM, level }) {
  const { n, pos } = grid, uv = [0, 0]
  let touched = 0
  for (const p of placements) {
    if (p.level !== level) continue
    const s = library[p.id]
    if (!s) throw new Error(`stamp ${p.id} is not in the library`)
    const frame = frameOf(p.centre), N = s.N
    // The stamp's half-diagonal as a cosine bound, for a cheap cull.
    const half = p.sizeKm * 1000 * Math.max(p.stretch[0], p.stretch[1]) * 0.75 / radiusM
    const cosLimit = 1 - half * half / 2
    const hit = [], at = []
    let ring = 0, ringW = 0, all = 0
    for (let k = 0; k < n; k++) {
      const c = p.centre
      if (pos[k * 3] * c[0] + pos[k * 3 + 1] * c[1] + pos[k * 3 + 2] * c[2] < cosLimit) continue
      if (!stampCoords(pos, k, p, frame, radiusM, uv)) continue
      const m = linear(s.mask, N, uv[0] * N - 0.5, uv[1] * N - 0.5) / 255
      hit.push(k); at.push(uv[0], uv[1], m)
      ring += h[k] * (1 - m); ringW += 1 - m; all += h[k]
    }
    if (!hit.length) continue
    const base = ringW > 1e-6 ? ring / ringW : all / hit.length
    for (let t = 0; t < hit.length; t++) {
      const k = hit[t], m = at[t * 3 + 2]
      if (m <= 0) continue
      const sh = cubic(s.height, N, at[t * 3] * N - 0.5, at[t * 3 + 1] * N - 0.5) * p.reliefM
      if (p.mode === 'add') h[k] += m * (sh > 0 ? sh : 0)
      else h[k] += m * (base + sh + p.keep * (h[k] - base) - h[k])
      touched++
    }
  }
  return touched
}
