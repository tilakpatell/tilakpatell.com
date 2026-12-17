import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { deflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { exrHeader, loadPatch, readExr, readPng } from './houdini.mjs'

// A minimal OpenEXR writer, for the tests: FLOAT channels, scanline,
// compression 0 (none) or 3 (ZIP, 16 lines a chunk), as Houdini writes them.
function writeExr({ width, height, channels, compression = 0 }) {
  const names = Object.keys(channels).sort()
  const attr = (name, type, value) => Buffer.concat([Buffer.from(`${name}\0${type}\0`, 'latin1'), Buffer.from(new Int32Array([value.length]).buffer), value])
  const chl = Buffer.concat([
    ...names.map((n) => Buffer.concat([Buffer.from(`${n}\0`, 'latin1'), Buffer.from(new Int32Array([2, 0, 1, 1]).buffer)])),
    Buffer.from([0]),
  ])
  const box = Buffer.from(new Int32Array([0, 0, width - 1, height - 1]).buffer)
  const header = Buffer.concat([
    Buffer.from(new Uint32Array([20000630, 2]).buffer),
    attr('channels', 'chlist', chl),
    attr('compression', 'compression', Buffer.from([compression])),
    attr('dataWindow', 'box2i', box),
    attr('displayWindow', 'box2i', box),
    attr('lineOrder', 'lineOrder', Buffer.from([0])),
    Buffer.from([0]),
  ])
  const per = compression === 3 ? 16 : 1, blocks = Math.ceil(height / per)
  const chunks = []
  for (let b = 0; b < blocks; b++) {
    const y = b * per, lines = Math.min(per, height - y)
    const raw = Buffer.alloc(lines * names.length * width * 4)
    let p = 0
    for (let l = 0; l < lines; l++) for (const n of names) for (let x = 0; x < width; x++) (raw.writeFloatLE(channels[n][(y + l) * width + x], p), (p += 4))
    let data = raw
    if (compression === 3) {
      // EXR's ZIP: split bytes into even and odd halves, then a delta predictor, then zlib
      const half = (raw.length + 1) >> 1, split = Buffer.alloc(raw.length)
      for (let i = 0; i < raw.length; i++) split[i % 2 === 0 ? i >> 1 : half + (i >> 1)] = raw[i]
      for (let i = split.length - 1; i > 0; i--) split[i] = (split[i] - split[i - 1] + 128 + 256) & 0xff
      const packed = deflateSync(split)
      // as OpenEXR does: a chunk that compression would not shrink is stored raw
      data = packed.length < raw.length ? packed : raw
    }
    chunks.push(Buffer.concat([Buffer.from(new Int32Array([y, data.length]).buffer), data]))
  }
  const table = Buffer.alloc(8 * blocks)
  let at = header.length + table.length
  chunks.forEach((c, b) => {
    table.writeBigUInt64LE(BigInt(at), 8 * b)
    at += c.length
  })
  return Buffer.concat([header, table, ...chunks])
}

// A minimal PNG writer: 8-bit greyscale, filter 1 (sub) on odd rows, 0 on even.
function writePng(width, height, grey, channels = 1) {
  const crcTable = Array.from({ length: 256 }, (_, k) => {
    let c = k
    for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    return c >>> 0
  })
  const crc = (b) => {
    let r = 0xffffffff
    for (const v of b) r = crcTable[(r ^ v) & 255] ^ (r >>> 8)
    return (r ^ 0xffffffff) >>> 0
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4), sum = Buffer.alloc(4), body = Buffer.concat([Buffer.from(type), data])
    len.writeUInt32BE(data.length)
    sum.writeUInt32BE(crc(body))
    return Buffer.concat([len, body, sum])
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(width, 0)
  head.writeUInt32BE(height, 4)
  head[8] = 8
  head[9] = channels === 3 ? 2 : 0
  const stride = width * channels
  const rows = Buffer.alloc(height * (stride + 1))
  for (let y = 0; y < height; y++) {
    const f = y % 2
    rows[y * (stride + 1)] = f
    for (let x = 0; x < stride; x++) {
      const v = grey[y * stride + x], left = x >= channels ? grey[y * stride + x - channels] : 0
      rows[y * (stride + 1) + 1 + x] = f === 1 ? (v - left + 256) & 0xff : v
    }
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))])
}

const ramp = (w, h, f) => Float32Array.from({ length: w * h }, (_, i) => f(i % w, Math.floor(i / w)))

describe("reading Houdini's land", () => {
  for (const compression of [0, 3]) {
    it(`reads a float EXR, compression ${compression}, exactly`, () => {
      const w = 37, h = 21, height = ramp(w, h, (x, y) => x * 1.5 - y * 0.25 + 0.125)
      const buf = writeExr({ width: w, height: h, channels: { height }, compression })
      expect(exrHeader(buf).compression).toBe(compression)
      const img = readExr(buf)
      expect(img.width).toBe(w)
      expect(img.height).toBe(h)
      expect(Array.from(img.channels.height)).toEqual(Array.from(height))
    })
  }
  it('reads a ZIP file whose last chunk is stored raw, as OpenEXR stores chunks that would not shrink', () => {
    // 33 rows: three chunks, the last of one row of noise that deflate cannot shrink
    const w = 64, h = 33, height = ramp(w, h, (x, y) => (y === 32 ? Math.sin(x * 12.9898 + y * 78.233) * 43758.5453 : x + y))
    const img = readExr(writeExr({ width: w, height: h, channels: { height }, compression: 3 }))
    expect(Array.from(img.channels.height)).toEqual(Array.from(height))
  })
  it('reads a greyscale PNG through its row filters', () => {
    const w = 9, h = 6, grey = Uint8Array.from({ length: w * h }, (_, i) => (i * 37) % 256)
    const img = readPng(writePng(w, h, grey))
    expect(img.channels.length).toBe(1)
    expect(Array.from(img.channels[0], (v) => Math.round(v * 255))).toEqual(Array.from(grey))
  })
  it('loads a patch with row 0 its south edge, its masks on its grid, its wind in three channels', () => {
    const dir = mkdtempSync(join(tmpdir(), 'houdini-'))
    mkdirSync(dir, { recursive: true })
    const n = 5
    // the image's top row is the north: height rises northward
    const height = ramp(n, n, (x, y) => 100 - y * 10)
    writeFileSync(join(dir, 'height.exr'), writeExr({ width: n, height: n, channels: { height }, compression: 3 }))
    writeFileSync(join(dir, 'salt.png'), writePng(n, n, Uint8Array.from({ length: n * n }, (_, i) => (i < n ? 255 : 0))))
    const R = ramp(n, n, () => 1), G = ramp(n, n, () => 0), B = ramp(n, n, () => 7)
    writeFileSync(join(dir, 'wind.exr'), writeExr({ width: n, height: n, channels: { R, G, B } }))
    const hz = Object.fromEntries(Array.from({ length: 8 }, (_, k) => [`h${k}`, ramp(n, n, () => k * 5)]))
    writeFileSync(join(dir, 'horizon.exr'), writeExr({ width: n, height: n, channels: hz }))
    writeFileSync(join(dir, 'meta.json'), JSON.stringify({ id: 't', kind: 'badlands', metresPerPixel: 6, masks: { salt: 'salt.png', wind: 'wind.exr', horizon: 'horizon.exr', missing: 'none.png' } }))
    const p = loadPatch(dir)
    expect(p.n).toBe(n)
    expect(p.metres).toBe(6)
    expect(p.height[0]).toBe(60) // south-west: the image's bottom row
    expect(p.height[(n - 1) * n]).toBe(100) // north-west
    expect(p.masks.salt[(n - 1) * n]).toBe(1) // the image's top row is the patch's north row
    expect(p.masks.salt[0]).toBe(0)
    expect(p.wind[2][0]).toBe(7)
    expect(p.masks.missing).toBeUndefined()
    expect(p.masks.horizon.length).toBe(8)
    expect(p.masks.horizon[2][0]).toBe(10) // h2, east
    expect(p.instances).toBeNull()
  })

  it("reads Houdini's region as its script writes it: sand in 0.25 m steps, the wind as (v + 1) / 2 in a PNG", () => {
    const dir = mkdtempSync(join(tmpdir(), 'houdini-'))
    const n = 3
    writeFileSync(join(dir, 'height.exr'), writeExr({ width: n, height: n, channels: { height: ramp(n, n, () => 5) } }))
    writeFileSync(join(dir, 'sand.png'), writePng(n, n, Uint8Array.from({ length: n * n }, () => 40)))
    // toward the east-north-east: (cos 20°, sin 20°), each as (v + 1) / 2
    const rgb = new Uint8Array(n * n * 3)
    for (let k = 0; k < n * n; k++) rgb.set([Math.round(((Math.cos(0.349) + 1) / 2) * 255), Math.round(((Math.sin(0.349) + 1) / 2) * 255), 128], k * 3)
    writeFileSync(join(dir, 'wind.png'), writePng(n, n, rgb, 3))
    writeFileSync(join(dir, 'meta.json'), JSON.stringify({ id: 'tatooine-region', metresPerPixel: 6, northUp: true, masks: { sand: 'sand.png', wind: 'wind.png' } }))
    const p = loadPatch(dir)
    expect(p.masks.sandDepth[4]).toBeCloseTo(10, 5)
    expect(Math.hypot(p.wind[0][4], p.wind[1][4])).toBeCloseTo(1, 5)
    expect(Math.atan2(p.wind[1][4], p.wind[0][4])).toBeCloseTo(0.349, 2)
  })

  it("loads a patch's instance list, and refuses one that is not whole records", () => {
    const dir = mkdtempSync(join(tmpdir(), 'houdini-'))
    const n = 3
    writeFileSync(join(dir, 'height.exr'), writeExr({ width: n, height: n, channels: { height: ramp(n, n, () => 2) } }))
    const records = new Float32Array([1, 10, 20, -0.25, 0, 1, 0, 0, 0, 1, 1.5])
    writeFileSync(join(dir, 'instances.bin'), Buffer.from(records.buffer))
    writeFileSync(join(dir, 'meta.json'), JSON.stringify({ id: 't', metresPerPixel: 6, instances: { file: 'instances.bin', models: ['boulder1', 'vaporator'] } }))
    const p = loadPatch(dir)
    expect(p.instances.models).toEqual(['boulder1', 'vaporator'])
    expect([...p.instances.data]).toEqual([...records])
    writeFileSync(join(dir, 'instances.bin'), Buffer.from(records.buffer, 0, 40))
    expect(() => loadPatch(dir)).toThrow(/whole records/)
  })
})
