// Read a Houdini land patch (the Tatooine spec on #3001, 7784230249; the
// patch format of #3261): its meta.json, its height EXR and its masks (EXR
// or PNG), into plain arrays on the patch's grid, row 0 the south edge.
//
// The readers are small and strict: OpenEXR scanline files, uncompressed,
// ZIPS or ZIP, HALF or FLOAT channels; PNG greyscale, grey with alpha, RGB or
// RGBA, at 8 or 16 bits, non-interlaced. Anything else is refused by name.

import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { inflateSync } from 'node:zlib'
import { INSTANCE_FLOATS } from '../../src/tatooine/land/instances.js'

// ---- OpenEXR ----

function halfToFloat(h) {
  const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 0x1f, m = h & 0x3ff
  if (e === 0) return s * 2 ** -14 * (m / 1024)
  if (e === 31) return m ? NaN : s * Infinity
  return s * 2 ** (e - 15) * (1 + m / 1024)
}

/** Parse an EXR's header: { channels: [{ name, type }], compression, box: [x0, y0, x1, y1], end } (end: offset after the header). */
export function exrHeader(buf) {
  if (buf.readUInt32LE(0) !== 20000630) throw new Error('not an OpenEXR file')
  const flags = buf.readUInt32LE(4)
  if (flags & 0x200) throw new Error('tiled EXR files are not read: write scanline')
  let o = 8
  const str = () => {
    const end = buf.indexOf(0, o)
    const s = buf.toString('latin1', o, end)
    o = end + 1
    return s
  }
  const h = { channels: [], compression: 0, box: null }
  for (;;) {
    const name = str()
    if (!name) break
    str() // the attribute's type
    const size = buf.readInt32LE(o)
    o += 4
    const at = o
    if (name === 'channels') {
      let p = at
      while (buf[p] !== 0) {
        const end = buf.indexOf(0, p)
        const cname = buf.toString('latin1', p, end)
        p = end + 1
        h.channels.push({ name: cname, type: buf.readInt32LE(p) })
        p += 16
      }
    } else if (name === 'compression') h.compression = buf[at]
    else if (name === 'dataWindow') h.box = [0, 1, 2, 3].map((k) => buf.readInt32LE(at + 4 * k))
    o = at + size
  }
  h.end = o
  return h
}

const LINES = { 0: 1, 2: 1, 3: 16 } // lines a chunk: none, ZIPS, ZIP

function unzip(data) {
  const raw = inflateSync(data)
  // undo the predictor, then the byte split
  for (let i = 1; i < raw.length; i++) raw[i] = (raw[i - 1] + raw[i] - 128) & 0xff
  const out = Buffer.alloc(raw.length), half = (raw.length + 1) >> 1
  for (let i = 0; i < raw.length; i++) out[i] = i % 2 === 0 ? raw[i >> 1] : raw[half + (i >> 1)]
  return out
}

/**
 * Read an EXR's channels: { width, height, channels: { name: Float32Array } }.
 * Row 0 is the file's first scanline (the top of the image).
 */
export function readExr(buf) {
  const h = exrHeader(buf)
  if (!(h.compression in LINES)) throw new Error(`EXR compression ${h.compression} is not read: use none, ZIPS or ZIP`)
  const [x0, y0, x1, y1] = h.box
  const width = x1 - x0 + 1, height = y1 - y0 + 1
  const chans = [...h.channels].sort((a, b) => (a.name < b.name ? -1 : 1))
  for (const c of chans) if (c.type !== 1 && c.type !== 2) throw new Error(`EXR channel ${c.name}: only HALF and FLOAT are read`)
  const bytes = chans.map((c) => (c.type === 1 ? 2 : 4))
  const lineBytes = bytes.reduce((s, b) => s + b * width, 0)
  const out = Object.fromEntries(chans.map((c) => [c.name, new Float32Array(width * height)]))
  const per = LINES[h.compression], blocks = Math.ceil(height / per)
  for (let b = 0; b < blocks; b++) {
    const at = Number(buf.readBigUInt64LE(h.end + 8 * b))
    const y = buf.readInt32LE(at) - y0, size = buf.readInt32LE(at + 4)
    let data = buf.subarray(at + 8, at + 8 + size)
    const lines = Math.min(per, height - y)
    if (h.compression !== 0 && size < lineBytes * lines) data = unzip(data)
    let p = 0
    for (let l = 0; l < lines; l++) {
      for (let c = 0; c < chans.length; c++) {
        const dst = out[chans[c].name], row = (y + l) * width
        for (let x = 0; x < width; x++) {
          dst[row + x] = bytes[c] === 2 ? halfToFloat(data.readUInt16LE(p)) : data.readFloatLE(p)
          p += bytes[c]
        }
      }
    }
  }
  return { width, height, channels: out }
}

// ---- PNG ----

/** Read a PNG's channels as 0..1: { width, height, channels: [Float32Array, …] }. Row 0 is the top. */
export function readPng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG file')
  let o = 8, width = 0, height = 0, depth = 8, type = 0, interlace = 0
  const idat = []
  while (o < buf.length) {
    const len = buf.readUInt32BE(o), kind = buf.toString('latin1', o + 4, o + 8), d = buf.subarray(o + 8, o + 8 + len)
    if (kind === 'IHDR') (width = d.readUInt32BE(0)), (height = d.readUInt32BE(4)), (depth = d[8]), (type = d[9]), (interlace = d[12])
    else if (kind === 'IDAT') idat.push(d)
    else if (kind === 'IEND') break
    o += 12 + len
  }
  if (interlace) throw new Error('interlaced PNGs are not read')
  const n = { 0: 1, 4: 2, 2: 3, 6: 4 }[type]
  if (!n || (depth !== 8 && depth !== 16)) throw new Error(`PNG colour type ${type} at ${depth} bits is not read`)
  const bpp = (n * depth) / 8, stride = width * bpp
  const raw = inflateSync(Buffer.concat(idat)), img = Buffer.alloc(stride * height)
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), row = y * stride
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? img[row + x - bpp] : 0, b = y ? img[row - stride + x] : 0, c = x >= bpp && y ? img[row - stride + x - bpp] : 0
      let v = src[x]
      if (f === 1) v += a
      else if (f === 2) v += b
      else if (f === 3) v += (a + b) >> 1
      else if (f === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c)
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c
      }
      img[row + x] = v & 0xff
    }
  }
  const channels = Array.from({ length: n }, () => new Float32Array(width * height))
  for (let i = 0; i < width * height; i++) {
    for (let c = 0; c < n; c++) channels[c][i] = depth === 8 ? img[i * bpp + c] / 255 : img.readUInt16BE(i * bpp + 2 * c) / 65535
  }
  return { width, height, channels }
}

// ---- the patch ----

/** `sand.png`'s step: metres of sand a grey level (Houdini's region). */
export const SAND_STEP = 0.25

/** Flip rows: images run top to bottom, the patch's grid south (row 0) to north. */
function southUp(a, width, height) {
  const out = new Float32Array(a.length)
  for (let y = 0; y < height; y++) out.set(a.subarray((height - 1 - y) * width, (height - y) * width), y * width)
  return out
}

/**
 * One field of the patch, by its file, row 0 the south edge. `want`: 'one'
 * takes the height's channel (height, R, Y, Z or P.y, else the first), 'rgb'
 * takes three channels in order.
 */
function field(dir, file, want = 'one') {
  const buf = readFileSync(join(dir, file))
  const exr = file.endsWith('.exr')
  const img = exr ? readExr(buf) : readPng(buf)
  const list = exr ? Object.entries(img.channels) : img.channels.map((c, i) => [String(i), c])
  let take
  if (want === 'horizon') {
    take = Array.from({ length: 8 }, (_, k) => img.channels?.[`h${k}`]).filter(Boolean)
    if (take.length < 8) throw new Error(`${file}: the horizon needs eight channels, h0 … h7`)
  } else if (want === 'rgb') {
    take = exr ? ['R', 'G', 'B'].map((k) => img.channels[k]).filter(Boolean) : list.slice(0, 3).map(([, c]) => c)
    if (take.length < 3) throw new Error(`${file}: the wind needs three channels (R, G, B)`)
  } else {
    const named = exr && ['height', 'R', 'Y', 'Z', 'P.y'].find((k) => img.channels[k])
    take = [named ? img.channels[named] : list[0][1]]
  }
  return { width: img.width, height: img.height, data: take.map((c) => southUp(c, img.width, img.height)) }
}

/**
 * Load a patch folder: { meta, n, metres, height: Float32Array, masks: { name: Float32Array }, wind: [Float32Array x3] | null }.
 * The horizon (eight channels) and the bent normal (three) are lists of arrays.
 * Every field is checked to be on the patch's grid. `instances` is Houdini's
 * placements ({ models, data: Float32Array }), or null.
 */
export function loadPatch(dir) {
  const meta = JSON.parse(readFileSync(join(dir, existsSync(join(dir, 'meta.json')) ? 'meta.json' : `${dir.split('/').pop()}.json`), 'utf8'))
  const hFile = meta.height ?? 'height.exr'
  const h = field(dir, hFile)
  const n = h.width
  if (h.height !== n) throw new Error(`the patch's height is ${h.width}×${h.height}: it must be square`)
  const masks = {}
  let wind = null
  for (const [name, file] of Object.entries(meta.masks ?? {})) {
    if (!existsSync(join(dir, file))) continue
    const f = field(dir, file, name === 'wind' || name === 'bentNormal' ? 'rgb' : name === 'horizon' ? 'horizon' : 'one')
    if (f.width !== n || f.height !== n) throw new Error(`mask ${name} is ${f.width}×${f.height}, not the height's ${n}×${n}`)
    if (name === 'wind') wind = f.data
    else if (name === 'horizon' || name === 'bentNormal') masks[name] = f.data
    else masks[name] = f.data[0]
  }
  // Houdini's region as its script writes it (scripts/houdini/tatooine/README.md): sand depth as
  // `sand.png` in 0.25 m steps, and the wind's direction as (v + 1) / 2 in an 8-bit PNG
  if (masks.sand && !masks.sandDepth) masks.sandDepth = masks.sand.map((v) => Math.round(v * 255) * SAND_STEP)
  if (wind && /\.png$/i.test(meta.masks?.wind ?? '')) {
    for (let k = 0; k < wind[0].length; k++) {
      const x = 2 * wind[0][k] - 1, y = 2 * wind[1][k] - 1
      const l = Math.hypot(x, y) || 1
      wind[0][k] = x / l
      wind[1][k] = y / l
    }
  }
  const metres = meta.metresPerPixel ?? (meta.footprintKm * 1000) / (n - 1)
  // what Houdini placed on it (src/tatooine/land/instances.js): eleven float32s a record
  let instances = null
  const list = meta.instances
  if (list?.file && existsSync(join(dir, list.file))) {
    const b = readFileSync(join(dir, list.file))
    if (b.length % (4 * INSTANCE_FLOATS)) throw new Error(`${list.file} is ${b.length} bytes: not whole records of ${INSTANCE_FLOATS} float32s`)
    instances = { models: list.models ?? [], data: new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) }
  }
  return { meta, n, metres, height: h.data[0], masks, wind, instances }
}
