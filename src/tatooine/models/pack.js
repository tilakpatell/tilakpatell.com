// The instance records of what stands on the land: one 32-byte record an
// instance, grouped into 512 m cells so the page loads and culls a cell at a
// time. Written by scripts/tatooine/port/models/build.mjs from the Houdini
// world's placements, read by load.js. Pure.
//
// A record, little-endian:
//   0  float32 x 3   position in the stage frame (x east, y up, z = -north, metres)
//   12 int16  x 4    rotation quaternion (x, y, z, w), snorm16
//   20 float16 x 3   scale along the model's own x, y, z
//   26 uint16        spare (0)
//   28 uint32        a seed for the instance (variation, tint)

export const CELL = 512
export const STRIDE = 32

/** The cell an x, z position falls in: integer cell coordinates. */
export const cellOf = (x, z, size = CELL) => [Math.floor(x / size), Math.floor(z / size)]
export const cellKey = (cx, cz) => `${cx},${cz}`

/**
 * A 4x3 matrix as USD writes it (rows: x axis, y axis, z axis, translation,
 * points as row vectors) split into position, rotation and scale. A mirror
 * (negative determinant) goes into the x scale.
 */
export function decompose(m, out = { p: [0, 0, 0], q: [0, 0, 0, 1], s: [1, 1, 1] }) {
  const ax = [m[0], m[1], m[2]]
  const ay = [m[3], m[4], m[5]]
  const az = [m[6], m[7], m[8]]
  let sx = Math.hypot(...ax)
  const sy = Math.hypot(...ay)
  const sz = Math.hypot(...az)
  const det = ax[0] * (ay[1] * az[2] - ay[2] * az[1]) - ax[1] * (ay[0] * az[2] - ay[2] * az[0]) + ax[2] * (ay[0] * az[1] - ay[1] * az[0])
  if (det < 0) sx = -sx
  // rotation matrix, column-vector convention: column j is axis j
  const r00 = ax[0] / sx, r10 = ax[1] / sx, r20 = ax[2] / sx
  const r01 = ay[0] / sy, r11 = ay[1] / sy, r21 = ay[2] / sy
  const r02 = az[0] / sz, r12 = az[1] / sz, r22 = az[2] / sz
  const tr = r00 + r11 + r22
  let x, y, z, w
  if (tr > 0) {
    const k = 0.5 / Math.sqrt(tr + 1)
    w = 0.25 / k
    x = (r21 - r12) * k
    y = (r02 - r20) * k
    z = (r10 - r01) * k
  } else if (r00 > r11 && r00 > r22) {
    const k = 2 * Math.sqrt(1 + r00 - r11 - r22)
    w = (r21 - r12) / k
    x = 0.25 * k
    y = (r01 + r10) / k
    z = (r02 + r20) / k
  } else if (r11 > r22) {
    const k = 2 * Math.sqrt(1 + r11 - r00 - r22)
    w = (r02 - r20) / k
    x = (r01 + r10) / k
    y = 0.25 * k
    z = (r12 + r21) / k
  } else {
    const k = 2 * Math.sqrt(1 + r22 - r00 - r11)
    w = (r10 - r01) / k
    x = (r02 + r20) / k
    y = (r12 + r21) / k
    z = 0.25 * k
  }
  const n = Math.hypot(x, y, z, w) || 1
  out.p[0] = m[9]; out.p[1] = m[10]; out.p[2] = m[11]
  out.q[0] = x / n; out.q[1] = y / n; out.q[2] = z / n; out.q[3] = w / n
  out.s[0] = sx; out.s[1] = sy; out.s[2] = sz
  return out
}

// float16 <-> float32 (round to nearest even is not needed at these scales)
const f32 = new Float32Array(1)
const u32 = new Uint32Array(f32.buffer)
export function toHalf(v) {
  f32[0] = v
  const x = u32[0]
  const sign = (x >>> 16) & 0x8000
  let e = ((x >>> 23) & 0xff) - 127 + 15
  let m = x & 0x7fffff
  if (e <= 0) {
    if (e < -10) return sign
    m = (m | 0x800000) >> (1 - e)
    return sign | ((m + 0x1000) >> 13)
  }
  if (e >= 31) return sign | 0x7c00
  const h = sign | (e << 10) | (m >> 13)
  return (m & 0x1000) ? h + 1 : h
}
export function fromHalf(h) {
  const s = h & 0x8000 ? -1 : 1
  const e = (h >> 10) & 0x1f
  const m = h & 0x3ff
  if (e === 0) return s * m * 2 ** -24
  if (e === 31) return m ? NaN : s * Infinity
  return s * (1 + m / 1024) * 2 ** (e - 15)
}

const snorm = (v) => Math.max(-32767, Math.min(32767, Math.round(v * 32767)))

/** Write one record at byte `at` of a DataView. */
export function writeRecord(view, at, { p, q, s }, seed = 0) {
  // a quaternion and its negation are the same turn: keep w >= 0 so it packs the same way every time
  const sg = q[3] < 0 ? -1 : 1
  view.setFloat32(at, p[0], true)
  view.setFloat32(at + 4, p[1], true)
  view.setFloat32(at + 8, p[2], true)
  for (let i = 0; i < 4; i++) view.setInt16(at + 12 + i * 2, snorm(q[i] * sg), true)
  for (let i = 0; i < 3; i++) view.setUint16(at + 20 + i * 2, toHalf(s[i]), true)
  view.setUint16(at + 26, 0, true)
  view.setUint32(at + 28, seed >>> 0, true)
}

/** Read record `i` of a buffer into position, rotation, scale and seed. */
export function readRecord(view, i, out = { p: [0, 0, 0], q: [0, 0, 0, 1], s: [1, 1, 1], seed: 0 }) {
  const at = i * STRIDE
  out.p[0] = view.getFloat32(at, true)
  out.p[1] = view.getFloat32(at + 4, true)
  out.p[2] = view.getFloat32(at + 8, true)
  let n = 0
  for (let k = 0; k < 4; k++) {
    out.q[k] = view.getInt16(at + 12 + k * 2, true) / 32767
    n += out.q[k] * out.q[k]
  }
  n = Math.sqrt(n) || 1
  for (let k = 0; k < 4; k++) out.q[k] /= n
  for (let k = 0; k < 3; k++) out.s[k] = fromHalf(view.getUint16(at + 20 + k * 2, true))
  out.seed = view.getUint32(at + 28, true)
  return out
}

/** A 4x4 column-major matrix (three's Matrix4.elements) from a read record. */
export function composeInto(e, at, { p, q, s }) {
  const [x, y, z, w] = q
  const x2 = x + x, y2 = y + y, z2 = z + z
  const xx = x * x2, xy = x * y2, xz = x * z2
  const yy = y * y2, yz = y * z2, zz = z * z2
  const wx = w * x2, wy = w * y2, wz = w * z2
  e[at + 0] = (1 - (yy + zz)) * s[0]
  e[at + 1] = (xy + wz) * s[0]
  e[at + 2] = (xz - wy) * s[0]
  e[at + 3] = 0
  e[at + 4] = (xy - wz) * s[1]
  e[at + 5] = (1 - (xx + zz)) * s[1]
  e[at + 6] = (yz + wx) * s[1]
  e[at + 7] = 0
  e[at + 8] = (xz + wy) * s[2]
  e[at + 9] = (yz - wx) * s[2]
  e[at + 10] = (1 - (xx + yy)) * s[2]
  e[at + 11] = 0
  e[at + 12] = p[0]
  e[at + 13] = p[1]
  e[at + 14] = p[2]
  e[at + 15] = 1
  return e
}

/**
 * Sort a model's raw 4x3 rows (Float32Array, 12 a row) into cells.
 * Returns Map(cellKey -> Uint8Array of records), each cell's records in the
 * order they came. `seed(i)` gives each instance its seed (default: its index).
 */
export function packCells(rows, { size = CELL, seed = (i) => i } = {}) {
  const n = rows.length / 12
  const byCell = new Map()
  const tmp = { p: [0, 0, 0], q: [0, 0, 0, 1], s: [1, 1, 1] }
  const which = new Array(n)
  for (let i = 0; i < n; i++) {
    const k = cellKey(...cellOf(rows[i * 12 + 9], rows[i * 12 + 11], size))
    which[i] = k
    byCell.set(k, (byCell.get(k) ?? 0) + 1)
  }
  const out = new Map()
  const fill = new Map()
  for (const [k, c] of byCell) {
    out.set(k, new Uint8Array(c * STRIDE))
    fill.set(k, 0)
  }
  for (let i = 0; i < n; i++) {
    const k = which[i]
    const buf = out.get(k)
    const j = fill.get(k)
    decompose(rows.subarray(i * 12, i * 12 + 12), tmp)
    writeRecord(new DataView(buf.buffer, buf.byteOffset, buf.byteLength), j * STRIDE, tmp, seed(i))
    fill.set(k, j + 1)
  }
  return out
}
