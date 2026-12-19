// A NumPy .npy file read in Node: little-endian float32, float64, uint8 or
// uint16, C order. Pure. Returns { shape, data } with data a typed array.

const TYPES = { '<f4': Float32Array, '<f8': Float64Array, '|u1': Uint8Array, '<u2': Uint16Array }

export function parseNpy(buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  if (bytes[0] !== 0x93 || String.fromCharCode(...bytes.subarray(1, 6)) !== 'NUMPY') throw new Error('not a .npy file')
  const major = bytes[6]
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const headerLen = major >= 2 ? view.getUint32(8, true) : view.getUint16(8, true)
  const start = major >= 2 ? 12 : 10
  const header = new TextDecoder().decode(bytes.subarray(start, start + headerLen))
  const descr = /'descr':\s*'([^']+)'/.exec(header)?.[1]
  const fortran = /'fortran_order':\s*True/.test(header)
  const shape = (/'shape':\s*\(([^)]*)\)/.exec(header)?.[1] ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map(Number)
  const T = TYPES[descr]
  if (!T) throw new Error(`unsupported dtype ${descr}`)
  if (fortran) throw new Error('fortran order is not supported')
  const offset = start + headerLen
  const count = shape.reduce((a, b) => a * b, 1)
  const copy = bytes.slice(offset, offset + count * T.BYTES_PER_ELEMENT)
  return { shape, data: new T(copy.buffer, 0, count) }
}
