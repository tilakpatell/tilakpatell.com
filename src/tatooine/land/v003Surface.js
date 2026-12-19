import { cubeFootprint } from './planetFootprint.js'
import { MASK_SAMPLES, PLANET_SETS } from './planetSurface.js'
import { SAMPLES } from './tiles.js'
import { unpackCategoricalId } from './v003Tile.js'

export function v003Surface(size, getTile) {
  const exact = cubeFootprint(size, getTile)
  const half = cubeFootprint(size / 2, getTile)
  const halfNames = ['masks0', 'masks1', 'weatherWear', 'horizonAO']
  const masksFrom = (sample, name, channel) => {
    let value = 0
    for (let i = 0; i < 4; i++) value += sample.tiles[i][name][sample.offsets[i] * 4 + channel] * sample.weights[i]
    return Math.round(value)
  }
  return (points, level, chart) => {
    const pixelCount = MASK_SAMPLES ** 2
    const masks = new Uint8Array(pixelCount * PLANET_SETS.length * 4)
    const weather = new Uint8Array(pixelCount * 4)
    const light = new Uint8Array(SAMPLES ** 2 * 4)
    const categories = new Uint8Array(pixelCount)
    const band = new Uint8Array(16)
    const dir = [0, 0, 0]
    let center = null
    for (let row = 0; row < SAMPLES; row++) {
      for (let column = 0; column < SAMPLES; column++) {
        const q = row * SAMPLES + column
        chart.toDir(points[q * 2], points[q * 2 + 1], dir)
        const sample = half(dir, level)
        if (!sample) continue
        for (let c = 0; c < 4; c++) light[q * 4 + c] = masksFrom(sample, 'horizonAO', c)
        if (row % 2 || column % 2) continue
        const pixel = (row / 2) * MASK_SAMPLES + column / 2
        const at = exact(dir, sample.level)
        if (!at) continue
        const tile = at.tiles[at.nearest]
        categories[pixel] = tile.categoricalId[at.offsets[at.nearest]]
        if (pixel === (pixelCount - 1) / 2) {
          const { areaId, physicsId } = unpackCategoricalId(categories[pixel])
          center = { ...tile.address, areaId, physicsId }
        }
        for (let plane = 0; plane < halfNames.length - 1; plane++) {
          for (let c = 0; c < 4; c++) band[plane * 4 + c] = masksFrom(sample, halfNames[plane], c)
        }
        const offset = pixel * 4
        masks.set([band[0], band[5], band[3], band[1]], offset)
        masks.set([band[6], band[4], band[9], band[8]], pixelCount * 4 + offset)
        masks.set([band[7], 0, 0, 0], pixelCount * 8 + offset)
        masks.set([band[2], 0, 0, band[10]], pixelCount * 12 + offset)
        weather.set([band[11], 0, 0, band[8]], offset)
      }
    }
    return { masks, weather, light, categories, center }
  }
}
