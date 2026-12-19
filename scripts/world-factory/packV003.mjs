import { readFile, writeFile } from 'node:fs/promises'
import { zstdCompress } from 'node:zlib'
import { promisify } from 'node:util'
import { decodePNG } from '../../src/tatooine/land/png.js'
import { T3TILE_HEADER_BYTES, T3TILE_MAGIC, V003_TILE_SIZE, packCategoricalId, t3tileLayout } from '../../src/tatooine/land/v003Tile.js'

const compressZstd = promisify(zstdCompress)

export async function encodeV003Tile(tile, { compress = true } = {}) {
  const layout = t3tileLayout(tile.size)
  const raw = Buffer.alloc(layout.reduce((count, stream) => count + stream.bytes, 0))
  let offset = 0
  for (const { name, bytes } of layout) {
    const stream = tile[name]
    const type = name === 'height' ? Uint16Array : Uint8Array
    if (!(stream instanceof type) || stream.byteLength !== bytes) throw new Error(`Invalid ${name} stream (${bytes} bytes required)`)
    if (name === 'height') {
      for (let i = 0; i < stream.length; i++) raw.writeUInt16LE(stream[i], offset + 2 * i)
    } else {
      if (name === 'categoricalId') {
        for (const id of stream) packCategoricalId(id >> 4, id & 15)
      }
      raw.set(stream, offset)
    }
    offset += bytes
  }
  const packed = compress ? await compressZstd(raw) : raw
  const useCompressed = packed.length < raw.length
  const head = Buffer.alloc(T3TILE_HEADER_BYTES)
  head.writeUInt32LE(T3TILE_MAGIC, 0)
  head[4] = 3
  head[5] = Number(useCompressed)
  head.writeUInt16LE(tile.size, 6)
  head.writeUInt32LE(raw.length, 8)
  return Buffer.concat([head, useCompressed ? packed : raw])
}

function boxHalf(data, size) {
  const half = size / 2
  const out = new Uint8Array(half ** 2 * 4)
  for (let y = 0; y < half; y++) {
    for (let x = 0; x < half; x++) {
      for (let channel = 0; channel < 4; channel++) {
        const from = (2 * y * size + 2 * x) * 4 + channel
        out[(y * half + x) * 4 + channel] = Math.round((data[from] + data[from + 4] + data[from + size * 4] + data[from + size * 4 + 4]) / 4)
      }
    }
  }
  return out
}

/** Convert the frozen v003 loose tile files. Horizon tiles use the land-light RGBA encoding. */
export async function packV003({ input, output, horizon, size = V003_TILE_SIZE, compress = true }) {
  t3tileLayout(size)
  const load = async (name, path = `${input}.${name}.png`) => {
    const p = await decodePNG(await readFile(path))
    if (p.width !== size || p.height !== size) throw new Error(`Invalid dimensions for ${path}`)
    return p.data
  }
  const [h, m, n, v, w, a, e, x, ao] = await Promise.all([
    readFile(`${input}.h.bin`), ...['m', 'n', 'v', 'w', 'a', 'e', 'x'].map((file) => load(file)), horizon && load('ao', horizon),
  ])
  if (h.byteLength !== size ** 2 * 2) throw new Error('Invalid loose height dimensions')
  const height = Uint16Array.from({ length: size ** 2 }, (_, i) => h.readUInt16LE(i * 2))
  const albedo = new Uint8Array(size ** 2 * 3)
  const categoricalId = new Uint8Array(size ** 2)
  const weather = new Uint8Array(size ** 2 * 4)
  const horizonAO = ao ? boxHalf(ao, size) : new Uint8Array((size / 2) ** 2 * 4)
  if (!ao) for (let p = 0; p < horizonAO.length; p += 4) horizonAO.set([255, 255, 128, 128], p)
  for (let i = 0; i < categoricalId.length; i++) {
    const p = 4 * i
    albedo.set(a.subarray(p, p + 3), i * 3)
    categoricalId[i] = packCategoricalId(a[p + 3], e[p + 3])
    weather[p] = v[p]
    weather[p + 1] = v[p + 2]
    weather[p + 2] = Math.min(255, Math.round(Math.hypot(w[p] - 128, w[p + 1] - 128) * 2))
    weather[p + 3] = e[p]
  }
  const tile = await encodeV003Tile({
    size, height, albedo, masks0: boxHalf(m, size), masks1: boxHalf(n, size),
    weatherWear: boxHalf(weather, size), horizonAO, categoricalId, scatterDensity: x,
  }, { compress })
  await writeFile(output, tile)
  return { bytes: tile.length, size, horizon: Boolean(ao) }
}
