import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { deflateSync } from 'node:zlib'
import { afterEach, describe, expect, it } from 'vitest'
import { classifyTexture, imageDimensions, normalizeTextures, textureMipBudget } from './ktx2Normalize.mjs'

function pngChunk(name, data) {
  const payload = Buffer.concat([Buffer.from(name), data])
  let crc = 0xffffffff
  for (const byte of payload) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  const head = Buffer.alloc(4), tail = Buffer.alloc(4)
  head.writeUInt32BE(data.length)
  tail.writeUInt32BE((crc ^ 0xffffffff) >>> 0)
  return Buffer.concat([head, payload, tail])
}

function fixturePng(width = 8, height = 8, color = [128, 128, 255, 255]) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  const bytes = Buffer.alloc((width * 4 + 1) * height)
  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) bytes.set(color, row * (width * 4 + 1) + col * 4 + 1)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(bytes)), pngChunk('IEND', Buffer.alloc(0)),
  ])
}

const temporary = []
async function fixtureDirectory() {
  const directory = await mkdtemp(join(tmpdir(), 'world-factory-audit-'))
  temporary.push(directory)
  return directory
}
afterEach(async () => {
  await Promise.all(temporary.splice(0).map((directory) => rm(directory, { recursive: true, force: true })))
})

describe('world factory KTX2 normalizer', () => {
  it('classifies case-insensitive PBR, normal maps and HDR sky inputs', () => {
    expect(classifyTexture('district/stoneBaseColor.webp')).toBe('color')
    expect(classifyTexture('character_normalGL.png')).toBe('normal')
    expect(classifyTexture('plaza_ORM.JPG')).toBe('orm')
    expect(classifyTexture('forest\\Normals\\leaves.png')).toBe('normal')
    expect(classifyTexture('twin-sun-sky.EXR')).toBe('hdr')
  })

  it('rounds mip extents and GPU block counts independently', () => {
    expect(textureMipBudget(7, 5, 'color')).toEqual({
      levels: 3, uncompressedBytes: 168, compressedBytes: 96, savingsBytes: 72,
    })
    expect(textureMipBudget(7, 5, 'orm').compressedBytes).toBe(48)
    expect(textureMipBudget(7, 5, 'hdr').uncompressedBytes).toBe(336)
    expect(textureMipBudget(1, 1, 'normal').savingsBytes).toBe(-12)
  })

  it('reads JPEG, WebP, PNG, Radiance and EXR dimensions directly', () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xc2, 0, 8, 8, 0, 9, 0, 11, 1])
    expect(imageDimensions(jpeg, '.jpeg')).toEqual({ width: 11, height: 9 })
    const webp = Buffer.concat([Buffer.from('RIFF\u0016\0\0\0WEBPVP8X\n\0\0\0'), Buffer.alloc(10)])
    webp.writeUIntLE(17, 24, 3)
    webp.writeUIntLE(18, 27, 3)
    expect(imageDimensions(webp, '.webp')).toEqual({ width: 18, height: 19 })
    expect(imageDimensions(fixturePng(9, 11), '.png')).toEqual({ width: 9, height: 11 })
    expect(imageDimensions(Buffer.from('#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 1024 +X 2048\n'), '.hdr'))
      .toEqual({ width: 2048, height: 1024 })
    const attributes = Buffer.from('dataWindow\0box2i\0')
    const prefix = Buffer.alloc(8)
    prefix.writeUInt32LE(20000630, 0)
    const box = Buffer.alloc(20)
    box.writeUInt32LE(16, 0)
    box.writeInt32LE(-4, 4)
    box.writeInt32LE(-3, 8)
    box.writeInt32LE(27, 12)
    box.writeInt32LE(12, 16)
    expect(imageDimensions(Buffer.concat([prefix, attributes, box]), '.exr')).toEqual({ width: 32, height: 16 })
  })

  it('audits without writing and reports corruption per asset', async () => {
    const directory = await fixtureDirectory()
    await writeFile(join(directory, 'cloth_orm.png'), fixturePng())
    await writeFile(join(directory, 'broken.webp'), 'invalid')
    const audit = await normalizeTextures(directory)
    expect(audit.dryRun).toBe(true)
    expect(audit.assets[0]).toMatchObject({ path: 'broken.webp', status: 'error' })
    expect(audit.assets[1]).toMatchObject({ path: 'cloth_orm.png', status: 'planned', levels: 4 })
    expect(audit.totals).toMatchObject({ assets: 2, errors: 1, written: 0, compressedBytes: 56, uncompressedBytes: 340 })
    expect(existsSync(audit.assets[1].output)).toBe(false)
  })

  it('reports missing conversion binaries without writing bogus KTX2 files', async () => {
    const directory = await fixtureDirectory()
    await writeFile(join(directory, 'face_normal.png'), fixturePng())
    const unavailable = join(directory, 'no-encoder')
    const audit = await normalizeTextures(directory, {
      dryRun: false, basisu: unavailable, toktx: unavailable, ffmpeg: unavailable,
    })
    expect(audit.totals).toMatchObject({ errors: 1, written: 0 })
    expect(audit.assets[0]).toMatchObject({ status: 'error', error: 'No toktx or basisu encoder available' })
  })

  const toktx = join(homedir(), 'tools', 'ktx', 'bin', 'toktx.exe')
  it.runIf(existsSync(toktx))('encodes real mipmapped normal, color and ORM assets with toktx', async () => {
    const directory = await fixtureDirectory()
    await writeFile(join(directory, 'coat_normal.png'), fixturePng())
    await writeFile(join(directory, 'coat_color.png'), fixturePng(8, 8, [70, 36, 16, 255]))
    await writeFile(join(directory, 'coat_orm.png'), fixturePng())
    const audit = await normalizeTextures(directory, { dryRun: false, toktx })
    expect(audit.assets.map(({ status, error }) => [status, error])).toEqual(Array(3).fill(['written', undefined]))
    expect(audit.totals.written).toBe(3)
    for (const { output } of audit.assets) {
      const data = await readFile(output)
      expect(data.toString('ascii', 1, 7)).toBe('KTX 20')
      expect(data.readUInt32LE(40)).toBe(4)
    }
    expect((await normalizeTextures(directory, { dryRun: false, toktx })).assets.every(({ status }) => status === 'existing')).toBe(true)
  })
})
