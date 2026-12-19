// A baked world's file and its reader.
//
// The file ('ASTB', version 1): a header, then each field face by face, row
// by row. Height is 16 bits, HEIGHT_STEP metres a step from HEIGHT_FLOOR
// (-11 km to +12 km); every other field is 8 bits over 0..1. Each row is
// stored as differences from the one before it (a gentle ground is mostly
// small numbers), so the whole compresses well; the compression itself
// (gzip) is the caller's: Node's zlib in the baker, the browser's own
// DecompressionStream in the page.
//
// The reader is a cubic B-spline over the texels, taking its taps from the
// next face where it passes an edge (grid.js's texelAt), so the ground has
// no crease anywhere (bilinear reading is what made the old atlases' facets)
// and no step at a face's edge. The site reads it on the CPU, in the engine's
// workers and for collision alike: one function for the picture and the feet.
import { locate, texelAt } from './grid.js'

export const HEIGHT_FLOOR = -11000
export const HEIGHT_STEP = 0.35
const MAGIC = [65, 83, 84, 66] // 'ASTB'
const VERSION = 1

export function encodeBake({ N, key, fields }) {
  const names = Object.keys(fields)
  if (names[0] !== 'height') throw new Error('A bake starts with its height')
  const per = N * N, n = 6 * per
  const keyBytes = new TextEncoder().encode(key)
  const head = 4 + 2 + 4 + 2 + keyBytes.length + 1
  let size = head
  for (const name of names) size += 1 + new TextEncoder().encode(name).length + (name === 'height' ? 2 : 1) * n
  const out = new Uint8Array(size), view = new DataView(out.buffer)
  out.set(MAGIC, 0)
  view.setUint16(4, VERSION, true)
  view.setUint32(6, N, true)
  view.setUint16(10, keyBytes.length, true)
  out.set(keyBytes, 12)
  let at = 12 + keyBytes.length
  out[at++] = names.length
  for (const name of names) {
    const nb = new TextEncoder().encode(name)
    out[at++] = nb.length; out.set(nb, at); at += nb.length
    const src = fields[name], wide = name === 'height'
    const max = wide ? 65535 : 255
    const q = new Int32Array(n)
    for (let k = 0; k < n; k++) {
      const v = wide ? (src[k] - HEIGHT_FLOOR) / HEIGHT_STEP : src[k] * 255
      const r = v < 0 ? 0 : v > max ? max : Math.floor(v + 0.5)
      q[k] = r
    }
    // Differences from the row before, within each face, wrapped to the width.
    for (let k = n - 1; k >= 0; k--) {
      const j = (k % per) / N | 0
      const d = j > 0 ? q[k] - q[k - N] : q[k]
      const w = d & max
      if (wide) view.setUint16(at + 2 * k, w, true)
      else out[at + k] = w
    }
    at += (wide ? 2 : 1) * n
  }
  return out
}

export function decodeBake(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  for (let i = 0; i < 4; i++) if (bytes[i] !== MAGIC[i]) throw new Error('Not a baked world')
  if (view.getUint16(4, true) !== VERSION) throw new Error('A baked world of another version')
  const N = view.getUint32(6, true), per = N * N, n = 6 * per
  const keyLength = view.getUint16(10, true)
  const key = new TextDecoder().decode(bytes.subarray(12, 12 + keyLength))
  let at = 12 + keyLength
  const count = bytes[at++], fields = {}
  for (let f = 0; f < count; f++) {
    const len = bytes[at++]
    const name = new TextDecoder().decode(bytes.subarray(at, at + len)); at += len
    const wide = name === 'height', max = wide ? 65535 : 255
    const q = new Int32Array(n), out = new Float32Array(n)
    for (let k = 0; k < n; k++) {
      const j = (k % per) / N | 0
      const d = wide ? view.getUint16(at + 2 * k, true) : bytes[at + k]
      q[k] = j > 0 ? (q[k - N] + d) & max : d
      out[k] = wide ? HEIGHT_FLOOR + q[k] * HEIGHT_STEP : q[k] / 255
    }
    fields[name] = out
    at += (wide ? 2 : 1) * n
  }
  return { N, key, fields }
}

// The next level down: each texel the area-weighted mean of the four it
// covers. Low reads the same world, smaller.
export function halve(N, field, area) {
  const M = N >> 1, out = new Float32Array(6 * M * M)
  for (let f = 0; f < 6; f++) for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    let sum = 0, w = 0
    for (let d = 0; d < 4; d++) {
      const k = f * N * N + (2 * j + (d >> 1)) * N + 2 * i + (d & 1)
      const a = area ? area[k] : 1
      sum += field[k] * a; w += a
    }
    out[f * M * M + j * M + i] = sum / w
  }
  return out
}

// A field read at a direction: the cubic B-spline over the 4 x 4 texels
// round the point (their centres at i + 0.5), across faces' edges.
export function sampler(N, field) {
  const wts = (t, w) => {
    const s = 1 - t
    w[0] = s * s * s / 6
    w[1] = (3 * t * t * t - 6 * t * t + 4) / 6
    w[2] = (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6
    w[3] = t * t * t / 6
  }
  const wu = [0, 0, 0, 0], wv = [0, 0, 0, 0]
  return (x, y, z) => {
    const a = locate(x, y, z, N)
    const u = a.u - 0.5, v = a.v - 0.5
    const fl = q => (q >= 0 ? q | 0 : (q | 0) - ((q | 0) === q ? 0 : 1))
    const i = fl(u), j = fl(v)
    wts(u - i, wu); wts(v - j, wv)
    let sum = 0
    for (let b = 0; b < 4; b++) for (let c = 0; c < 4; c++) sum += wu[c] * wv[b] * field[texelAt(a.face, i - 1 + c, j - 1 + b, N)]
    return sum
  }
}
