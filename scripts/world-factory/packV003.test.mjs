import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { afterEach, describe, expect, it } from 'vitest'
import { parseV003Tile, unpackCategoricalId } from '../../src/tatooine/land/v003Tile.js'
import { packV003 } from './packV003.mjs'

const temporary = []
afterEach(async () => {
  await Promise.all(temporary.splice(0).map((directory) => rm(directory, { recursive: true, force: true })))
})

async function image(file, size, pixel) {
  const bytes = Buffer.from(Array.from({ length: size ** 2 }, (_, i) => pixel(i)).flat())
  await sharp(bytes, { raw: { width: size, height: size, channels: 4 } }).png().toFile(file)
}

async function looseTile(size = 4) {
  const directory = await mkdtemp(join(tmpdir(), 't3tile-packer-'))
  temporary.push(directory)
  const input = join(directory, 'tile')
  const output = join(directory, 'tile.t3tile')
  const horizon = join(directory, 'horizon.png')
  const height = Buffer.alloc(size ** 2 * 2)
  for (let i = 0; i < size ** 2; i++) height.writeUInt16LE(45000 + i, 2 * i)
  await Promise.all([
    writeFile(`${input}.h.bin`, height),
    image(`${input}.m.png`, size, (i) => [i, 28, 66, 100]),
    image(`${input}.n.png`, size, (i) => [76, i, 62, 35]),
    image(`${input}.v.png`, size, (i) => [i, 1, 93, 2]),
    image(`${input}.w.png`, size, () => [131, 132, 0, 255]),
    image(`${input}.a.png`, size, (i) => [109, 187, 203, i % 7 + 1]),
    image(`${input}.e.png`, size, (i) => [43, 93, 12, i % 5 + 1]),
    image(`${input}.x.png`, size, (i) => [153, 144, i % 255, 31]),
    image(horizon, size, (i) => [i, 43, 99, 155]),
  ])
  return { input, output, horizon, size }
}

describe('loose image to .t3tile integration', () => {
  it('preserves 16-bit heights and packs all eight streams with data alpha intact', async () => {
    const paths = await looseTile()
    const result = await packV003(paths)
    const binary = await readFile(paths.output)
    const tile = await parseV003Tile(binary)
    expect(result).toEqual({ bytes: binary.length, size: 4, horizon: true, version: 4 })
    expect(binary[4]).toBe(4)
    // version 4 keeps both winds' directions and the wear version 3 dropped
    expect([...tile.wind.slice(0, 4)]).toEqual([131, 132, 0, 255])
    expect([...tile.wear.slice(0, 4)]).toEqual([43, 93, 12, 1])
    expect(tile.height).toEqual(Uint16Array.from({ length: 16 }, (_, i) => 45000 + i))
    expect([...tile.albedo.slice(0, 6)]).toEqual([109, 187, 203, 109, 187, 203])
    expect([...tile.masks0.slice(0, 8)]).toEqual([3, 28, 66, 100, 5, 28, 66, 100])
    expect([...tile.masks1.slice(0, 4)]).toEqual([76, 3, 62, 35])
    expect([...tile.weatherWear.slice(0, 4)]).toEqual([3, 93, 10, 43])
    expect([...tile.horizonAO.slice(0, 4)]).toEqual([3, 43, 99, 155])
    expect([...tile.scatterDensity.slice(-4)]).toEqual([153, 144, 15, 31])
    expect(unpackCategoricalId(tile.categoricalId[6])).toEqual({ areaId: 7, physicsId: 2 })
  })

  it('writes compressed and raw tiles that decode to the same channels', async () => {
    const options = await looseTile(32)
    delete options.horizon
    expect((await packV003(options)).horizon).toBe(false)
    await packV003({ ...options, version: 3 })
    const old = await parseV003Tile(await readFile(options.output))
    expect((await readFile(options.output))[4]).toBe(3)
    expect(old.wind).toBeUndefined()
    expect(old.wear).toBeUndefined()
    await packV003(options)
    const compressed = await readFile(options.output)
    expect(compressed[5]).toBe(1)
    await packV003({ ...options, compress: false })
    const raw = await readFile(options.output)
    expect(raw[5]).toBe(0)
    expect(compressed.length).toBeLessThan(raw.length)
    const tile = await parseV003Tile(raw)
    expect(await parseV003Tile(compressed)).toEqual(tile)
    expect([...tile.horizonAO.slice(0, 4)]).toEqual([255, 255, 128, 128])
  })

  it('rejects shape, unknown categorical ranges and incomplete input before publishing a tile', async () => {
    const paths = await looseTile()
    await image(`${paths.input}.a.png`, paths.size, () => [45, 48, 52, 8])
    await expect(packV003(paths)).rejects.toThrow(/categorical ID/)
    await image(`${paths.input}.a.png`, 2, () => [45, 48, 52, 1])
    await expect(packV003(paths)).rejects.toThrow(/Invalid dimensions/)
    await rm(`${paths.input}.a.png`)
    await expect(packV003(paths)).rejects.toThrow(/ENOENT/)
    await expect(access(paths.output)).rejects.toThrow(/ENOENT/)
  })
})
