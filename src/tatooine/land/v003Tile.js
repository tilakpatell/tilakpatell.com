import { cubeTexel } from './planetFootprint.js'

export const T3TILE_MAGIC = 0x4c543354 // T3TL in little endian
export const T3TILE_HEADER_BYTES = 12
export const V003_TILE_SIZE = 256
export const V003_CHANNELS = Object.freeze({
  height: [2, false], albedo: [3, false], masks0: [4, true], masks1: [4, true],
  weatherWear: [4, true], horizonAO: [4, true], categoricalId: [1, false], scatterDensity: [4, false],
})

export function t3tileLayout(size) {
  if (!Number.isInteger(size) || size < 2 || size > V003_TILE_SIZE || size % 2) throw new RangeError('Invalid .t3tile size')
  return Object.entries(V003_CHANNELS).map(([name, [channels, half]]) => {
    const width = half ? size / 2 : size
    return { name, channels, width, bytes: width ** 2 * channels }
  })
}

export const packCategoricalId = (areaId, physicsId) => {
  if (![areaId, physicsId].every((id) => Number.isInteger(id) && id >= 1 && id <= 7)) throw new RangeError('Invalid .t3tile categorical ID')
  return (areaId << 4) | physicsId
}

export const unpackCategoricalId = (value) => ({ areaId: value >> 4, physicsId: value & 15 })

let decoder
async function decodeZstd(bytes, size) {
  if (!decoder) decoder = import('three/addons/libs/zstddec.module.js').then(async ({ ZSTDDecoder }) => {
    const decoder = new ZSTDDecoder()
    await decoder.init()
    return decoder
  })
  return (await decoder).decode(bytes, size)
}

/** T3TL, version u8, codec u8 (0 raw or 1 Zstd), square size u16 LE, raw byte count u32 LE. */
export async function parseV003Tile(input) {
  const bytes = ArrayBuffer.isView(input) ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength) : new Uint8Array(input)
  if (bytes.length < T3TILE_HEADER_BYTES) throw new Error('Truncated .t3tile header')
  const header = new DataView(bytes.buffer, bytes.byteOffset, T3TILE_HEADER_BYTES)
  if (header.getUint32(0, true) !== T3TILE_MAGIC || bytes[4] !== 3) throw new Error('Unsupported .t3tile format')
  const codec = bytes[5]
  if (codec > 1) throw new Error('Unsupported .t3tile codec')
  const size = header.getUint16(6, true)
  const layout = t3tileLayout(size)
  const rawBytes = layout.reduce((total, stream) => total + stream.bytes, 0)
  if (header.getUint32(8, true) !== rawBytes) throw new Error('Invalid .t3tile payload length')
  const payload = bytes.subarray(T3TILE_HEADER_BYTES)
  const raw = codec === 1 ? await decodeZstd(payload, rawBytes) : payload
  if (raw.length !== rawBytes) throw new Error('Invalid .t3tile decoded length')
  const result = { size }
  let offset = 0
  for (const { name, bytes: length } of layout) {
    const stream = raw.subarray(offset, offset + length)
    if (name === 'height') {
      const endian = new DataView(stream.buffer, stream.byteOffset, length)
      result.height = Uint16Array.from({ length: length / 2 }, (_, i) => endian.getUint16(i * 2, true))
    } else {
      result[name] = stream.slice()
    }
    offset += length
  }
  for (const value of result.categoricalId) {
    const area = value >> 4, physics = value & 15
    if (area < 1 || area > 7 || physics < 1 || physics > 7) throw new Error('Invalid .t3tile categorical ID')
  }
  return result
}

export function nearestCategoricalId(tile, u, v) {
  const edge = tile.size - 1
  const x = Math.max(0, Math.min(edge, Math.floor(u * tile.size)))
  const y = Math.max(0, Math.min(edge, Math.floor(v * tile.size)))
  return unpackCategoricalId(tile.categoricalId[y * tile.size + x])
}

/**
 * Fill a one-texel border from the next tile, turning along cube edges.
 * A three-face corner has no fourth sample, so the interior corner is copied.
 * Missing neighbors use the matching own edge until they arrive.
 */
export function gutteredChannel({ tile, name, level, face, row, column, getTile, interior }) {
  const [bytes, half] = V003_CHANNELS[name]
  const channels = name === 'height' ? 1 : bytes
  const size = half ? tile.size / 2 : tile.size
  const target = interior ?? size
  const width = target + 2
  const Channel = tile[name].constructor
  const data = new Channel(width ** 2 * channels)
  const sample = (i) => Math.min(size - 1, Math.floor((i + 0.5) * size / target))
  for (let y = -1; y <= target; y++) {
    for (let x = -1; x <= target; x++) {
      const inTile = x >= 0 && y >= 0 && x < target && y < target
      const at = inTile ? null : cubeTexel(target, level, face, row * target + y, column * target + x)
      const source = at && getTile?.(level, at.face, at.row, at.column)
      const sx = sample(source ? at.x : Math.min(target - 1, Math.max(0, x)))
      const sy = sample(source ? at.y : Math.min(target - 1, Math.max(0, y)))
      const from = (sy * size + sx) * channels, to = ((y + 1) * width + x + 1) * channels
      for (let c = 0; c < channels; c++) data[to + c] = (source ?? tile)[name][from + c]
    }
  }
  return { data, width }
}

export const tileSkirtDepth = (nodeSpan) => Math.max(0.5, 0.015 * nodeSpan)
