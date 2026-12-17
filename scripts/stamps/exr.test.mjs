import { describe, it, expect } from 'vitest'
import { readExrHeight, writeExr } from './exr.mjs'
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js'
import { FloatType } from 'three'

const w = 37, h = 23, height = new Float32Array(w * h), other = new Float32Array(w * h)
for (let k = 0; k < w * h; k++) { height[k] = (k % w) * 10.5 - Math.floor(k / w) * 300 + 0.25; other[k] = 7 }

describe('EXR heights', () => {
  it('reads back what it wrote, north row first, in metres', () => {
    for (const name of ['R', 'Y', 'height']) for (const zip of [false, true]) {
      const r = readExrHeight(writeExr(w, h, { [name]: height }, { zip }))
      expect([r.w, r.h, r.channel]).toEqual([w, h, name])
      expect(Array.from(r.data)).toEqual(Array.from(height))
    }
  })
  it('picks the height channel among others', () => {
    const r = readExrHeight(writeExr(w, h, { A: other, height, mask: other }, { zip: true }))
    expect(r.channel).toBe('height')
    expect(Array.from(r.data)).toEqual(Array.from(height))
  })
  it('writes ZIP as OpenEXR does: three’s own loader reads it the same', () => {
    const b = writeExr(w, h, { R: height, G: other, B: other }, { zip: true })
    const l = new EXRLoader(); l.setDataType(FloatType)
    const t = l.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) expect(t.data[((h - 1 - j) * w + i) * 4]).toBe(height[j * w + i])
  })
  it('reads a ZIP file whose noisy rows are stored raw, as OpenEXR stores them', () => {
    const W = 1024, H = 8, n = new Float32Array(W * H)
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) n[j * W + i] = 800 + 20 * Math.sin(i / 9) * Math.cos(j / 7) + 600 * Math.exp(-(((Math.hypot(i - 512, j - 512) / 512) - 0.5) ** 2) / 0.005)
    const r = readExrHeight(writeExr(W, H, { height: n }, { zip: true }))
    expect(Array.from(r.data)).toEqual(Array.from(n))
  })
  it('refuses what is not an EXR', () => {
    expect(() => readExrHeight(new Uint8Array(64))).toThrow(/OpenEXR/)
  })
})
