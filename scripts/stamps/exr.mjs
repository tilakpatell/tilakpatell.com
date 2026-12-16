// OpenEXR heights for the stamps. readExrHeight(bytes) → { w, h, data,
// channel }: the height channel ('height', 'R', 'Y', 'Z' or 'P.y', else the
// first), row 0 the top (north) edge as Houdini writes a north-up map.
// Scanline files with no compression, ZIPS or ZIP, FLOAT or HALF, are read
// here; any other compression goes through three's EXRLoader, which takes
// only RGB(A) or Y channels.
import { inflateSync, deflateSync } from 'node:zlib'
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js'
import { FloatType } from 'three'

const PREFER = ['height', 'R', 'Y', 'Z', 'P.y']
const LINES = { 0: 1, 2: 1, 3: 16 } // none, ZIPS, ZIP

function header(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  if (v.getUint32(0, true) !== 20000630) throw new Error('not an OpenEXR file')
  if (v.getUint8(5) & 0x06) throw new Error('tiled or deep EXR: write scanlines')
  let o = 8
  const str = () => { let e = o; while (b[e]) e++; const t = Buffer.from(b.subarray(o, e)).toString('latin1'); o = e + 1; return t }
  const h = {}
  for (;;) {
    const name = str()
    if (!name) break
    const type = str(), size = v.getUint32(o, true); o += 4
    const at = o
    if (type === 'chlist') {
      h.channels = []
      let c = at
      while (b[c]) {
        let e = c; while (b[e]) e++
        const n = Buffer.from(b.subarray(c, e)).toString('latin1')
        h.channels.push({ name: n, type: v.getInt32(e + 1, true) }) // 1 HALF, 2 FLOAT
        c = e + 1 + 16
      }
    } else if (type === 'compression') h.compression = b[at]
    else if (name === 'dataWindow') h.box = [0, 1, 2, 3].map(k => v.getInt32(at + 4 * k, true))
    o = at + size
  }
  h.channels.sort((a, c) => (a.name < c.name ? -1 : a.name > c.name ? 1 : 0))
  return { h, offset: o, view: v }
}

function half(u) {
  const s = u & 0x8000 ? -1 : 1, e = (u >> 10) & 31, f = u & 1023
  if (e === 0) return s * f * 2 ** -24
  if (e === 31) return f ? NaN : s * Infinity
  return s * (1 + f / 1024) * 2 ** (e - 15)
}

function unzip(src) {
  const t = inflateSync(src)
  for (let i = 1; i < t.length; i++) t[i] = (t[i - 1] + t[i] - 128) & 255
  const out = Buffer.alloc(t.length), half = (t.length + 1) >> 1
  for (let i = 0, a = 0, c = half; i < t.length; i++) out[i] = i & 1 ? t[c++] : t[a++]
  return out
}

export function readExrHeight(bytes) {
  const { h, offset, view } = header(bytes)
  if (!(h.compression in LINES)) return viaThree(bytes)
  const [x0, y0, x1, y1] = h.box, w = x1 - x0 + 1, H = y1 - y0 + 1
  const pick = PREFER.map(n => h.channels.find(c => c.name === n)).find(Boolean) ?? h.channels[0]
  const per = LINES[h.compression], blocks = Math.ceil(H / per), out = new Float32Array(w * H)
  for (let k = 0; k < blocks; k++) {
    const at = Number(view.getBigUint64(offset + 8 * k, true))
    const y = view.getInt32(at, true) - y0, size = view.getInt32(at + 4, true)
    const raw = bytes.subarray(at + 8, at + 8 + size), rows = Math.min(per, H - y)
    const full = rows * w * h.channels.reduce((s, c) => s + (c.type === 1 ? 2 : 4), 0)
    const d = h.compression === 0 || size === full ? Buffer.from(raw) : unzip(raw)
    let o = 0
    for (let r = 0; r < rows; r++) for (const c of h.channels) {
      const bytesPer = c.type === 1 ? 2 : 4
      if (c === pick) for (let i = 0; i < w; i++) out[(y + r) * w + i] = bytesPer === 2 ? half(d.readUInt16LE(o + 2 * i)) : d.readFloatLE(o + 4 * i)
      o += w * bytesPer
    }
  }
  return { w, h: H, data: out, channel: pick.name }
}

function viaThree(bytes) {
  const loader = new EXRLoader()
  loader.setDataType(FloatType)
  const { width: w, height: h, data } = loader.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
  const stride = data.length / (w * h), out = new Float32Array(w * h)
  // EXRLoader puts the bottom row first (GL's way); turn it back.
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) out[(h - 1 - j) * w + i] = data[(j * w + i) * stride]
  return { w, h, data: out, channel: 'R' }
}

// A scanline EXR of FLOAT channels, rows top to bottom: `channels` maps a
// name to its w x h data. ZIPS when `zip`, else uncompressed. For tests and
// fixtures; Houdini writes the real ones.
export function writeExr(w, h, channels, { zip = false } = {}) {
  const names = Object.keys(channels).sort()
  const u32 = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v); return b }
  const i32s = (...v) => { const b = Buffer.alloc(4 * v.length); v.forEach((x, k) => b.writeInt32LE(x, 4 * k)); return b }
  const f32s = (...v) => { const b = Buffer.alloc(4 * v.length); v.forEach((x, k) => b.writeFloatLE(x, 4 * k)); return b }
  const attrs = []
  const attr = (n, type, value) => attrs.push(Buffer.concat([Buffer.from(n + '\0' + type + '\0', 'latin1'), u32(value.length), value]))
  attr('channels', 'chlist', Buffer.concat([...names.map(n => Buffer.concat([Buffer.from(n + '\0', 'latin1'), i32s(2), Buffer.from([0, 0, 0, 0]), i32s(1, 1)])), Buffer.from([0])]))
  attr('compression', 'compression', Buffer.from([zip ? 2 : 0]))
  attr('dataWindow', 'box2i', i32s(0, 0, w - 1, h - 1))
  attr('displayWindow', 'box2i', i32s(0, 0, w - 1, h - 1))
  attr('lineOrder', 'lineOrder', Buffer.from([0]))
  attr('pixelAspectRatio', 'float', f32s(1))
  attr('screenWindowCenter', 'v2f', f32s(0, 0))
  attr('screenWindowWidth', 'float', f32s(1))
  const head = Buffer.concat([Buffer.from([0x76, 0x2f, 0x31, 0x01, 2, 0, 0, 0]), ...attrs, Buffer.from([0])])
  const lines = []
  for (let y = 0; y < h; y++) {
    let d = Buffer.concat(names.map(n => f32s(...channels[n].subarray(y * w, (y + 1) * w))))
    if (zip) {
      const t = Buffer.alloc(d.length), half = (d.length + 1) >> 1
      for (let i = 0, a = 0, c = half; i < d.length; i++) { if (i & 1) t[c++] = d[i]; else t[a++] = d[i] }
      for (let i = t.length - 1; i > 0; i--) t[i] = (t[i] - t[i - 1] + 128 + 256) & 255
      const packed = deflateSync(t)
      // OpenEXR keeps a block that does not shrink as it is.
      if (packed.length < d.length) d = packed
    }
    lines.push(Buffer.concat([i32s(y, d.length), d]))
  }
  const table = Buffer.alloc(8 * h)
  let at = head.length + 8 * h
  for (let y = 0; y < h; y++) { table.writeBigUInt64LE(BigInt(at), 8 * y); at += lines[y].length }
  return new Uint8Array(Buffer.concat([head, table, ...lines]))
}
