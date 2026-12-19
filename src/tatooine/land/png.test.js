import { describe, expect, it } from 'vitest'
import { Buffer } from 'node:buffer'
import { deflateSync } from 'node:zlib'
import { decodePNG } from './png.js'

// a PNG written by hand: every filter type once, RGBA with a zero alpha that a canvas would wipe
function png(width, height, rows, filters) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    return c >>> 0
  })
  const crc = (buf) => {
    let c = 0xffffffff
    for (const v of buf) c = crcTable[(c ^ v) & 255] ^ (c >>> 8)
    return (c ^ 0xffffffff) >>> 0
  }
  const chunk = (type, data) => {
    const out = Buffer.alloc(12 + data.length)
    out.writeUInt32BE(data.length, 0)
    out.write(type, 4, 'ascii')
    Buffer.from(data).copy(out, 8)
    out.writeUInt32BE(crc(out.subarray(4, 8 + data.length)), 8 + data.length)
    return out
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  // encode each row with its filter
  const stride = width * 4
  const raw = []
  for (let y = 0; y < height; y++) {
    const f = filters[y % filters.length]
    raw.push(f)
    for (let x = 0; x < stride; x++) {
      const a = x >= 4 ? rows[y][x - 4] : 0
      const up = y > 0 ? rows[y - 1][x] : 0
      const c = y > 0 && x >= 4 ? rows[y - 1][x - 4] : 0
      let pred = 0
      if (f === 1) pred = a
      else if (f === 2) pred = up
      else if (f === 3) pred = (a + up) >> 1
      else if (f === 4) {
        const p = a + up - c
        const pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c)
        pred = pa <= pb && pa <= pc ? a : pb <= pc ? up : c
      }
      raw.push((rows[y][x] - pred) & 255)
    }
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Buffer.from(raw))), chunk('IEND', Buffer.alloc(0))])
}

describe('decodePNG', () => {
  it('gives the bytes as written, alpha untouched, through every filter', async () => {
    const w = 7, h = 5
    const rows = Array.from({ length: h }, (_, y) => Array.from({ length: w * 4 }, (_, x) => (x * 37 + y * 101 + ((x * y) % 13)) & 255))
    rows[2][3] = 0 // a texel with no alpha keeps its colour
    const file = png(w, h, rows, [0, 1, 2, 3, 4])
    const out = await decodePNG(file.buffer.slice(file.byteOffset, file.byteOffset + file.length))
    expect(out.width).toBe(w)
    expect(out.height).toBe(h)
    expect([...out.data]).toEqual(rows.flat())
  })
})
