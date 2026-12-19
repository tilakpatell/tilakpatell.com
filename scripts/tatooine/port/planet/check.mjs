import assert from 'node:assert/strict'
import { closeSync, openSync, readFileSync, readSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { dirOf } from '../../../../src/astra/planet/cubeface.js'
import { chart } from '../../../../src/tatooine/land/chart.js'
import { planetSource } from '../../../../src/tatooine/land/planetTiles.js'
import { MASK_SAMPLES } from '../../../../src/tatooine/land/planetSurface.js'
import { SAMPLES, tileRect } from '../../../../src/tatooine/land/tiles.js'

const root = process.env.TAT_SHARED ?? join(homedir(), 'tatooine-master')
const json = (file) => JSON.parse(readFileSync(file, 'utf8'))
const published = join(root, 'planet/map')
const { version } = json(join(published, 'current.json'))
const part = json(join(root, 'web/manifest.json')).parts.planet
assert.equal(part.version, version)
const web = join(root, 'web', part.path)
const meta = json(join(web, 'meta.json'))
const width = meta.planet.faceSamples
const level = Math.log2(width / meta.tiles.tile)
const step = meta.radiusM * Math.PI / (2 * width)
const source = planetSource({
  meta, coverage: json(join(web, part.coverage)),
  fetchBytes: async (file) => Uint8Array.from(readFileSync(join(web, file))).buffer,
})

function raster(name, bytes, dtype) {
  const handle = openSync(join(published, version, 'planet', `${name}.npy`), 'r')
  const header = Buffer.alloc(1024)
  readSync(handle, header, 0, header.length, 0)
  assert.equal(header.toString('ascii', 1, 6), 'NUMPY')
  const start = header[6] === 1 ? 10 + header.readUInt16LE(8) : 12 + header.readUInt32LE(8)
  const description = header.toString('ascii', 10, start)
  assert.ok(description.includes(dtype) && description.includes('False') && description.includes(`(6, ${width}, ${width}`))
  return {
    at(index) {
      const data = Buffer.alloc(bytes)
      assert.equal(readSync(handle, data, 0, bytes, start + index * bytes), bytes)
      return data
    },
    close: () => closeSync(handle),
  }
}

const heights = raster('height', 4, '<f4'), masks = raster('masks', 8, '|u1')
const seed = 20261218
let state = seed
const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32
const spots = []
try {
  const frame = chart()
  for (let spot = 0; spot < 10; spot++) {
    const face = Math.floor(random() * 6), row = Math.floor(random() * width), column = Math.floor(random() * width)
    const index = (face * width + row) * width + column
    const point = frame.toStage(dirOf(face, (2 * column + 1) / width - 1, (2 * row + 1) / width - 1))
    const tile = await source.tile({ x0: point[0], z0: point[1], step })
    const error = Math.abs(tile.h[0] - heights.at(index).readFloatLE())
    assert.ok(error <= meta.tiles.heightStepM / 2 + 0.001, `height error ${error}`)
    const channels = [tile.masks[0], tile.masks[3], tile.masks[3 * tile.weather.length], tile.masks[2], ...tile.weather.slice(0, 4)]
    assert.deepEqual(channels, [...masks.at(index)])
    spots.push({ face, row, column, errorMetres: error, province: channels[7] })
  }
} finally {
  heights.close()
  masks.close()
}

const [west, east] = await Promise.all([515, 516].map((column) => source.tile(tileRect(10, column, 512))))
for (let row = 0; row < SAMPLES; row++) assert.equal(west.h[(row + 1) * SAMPLES - 1], east.h[row * SAMPLES])
for (const field of ['masks', 'weather']) {
  const stride = MASK_SAMPLES * 4
  for (let offset = 0; offset < west[field].length; offset += stride) {
    assert.deepEqual(west[field].subarray(offset + stride - 4, offset + stride), east[field].subarray(offset, offset + 4))
  }
}
console.log(JSON.stringify({ version, level, seed, spots, edge: 'identical', maxErrorMetres: Math.max(...spots.map((spot) => spot.errorMetres)) }, null, 2))
