// The packed planet tiles' surface at a chart tile's samples: the land's
// masks in PLANET_SETS order, the wear, the wind, the baked light and the
// nearest categorical byte (never blended: an area or a physics class is
// one or the other).
//
//   weather: RGBA8 a mask sample, the wear the materials read by name:
//            wear_dust, wear_streak, wear_drift, varnish. A version 3 tile
//            carries the dust and the varnish only (packV003's weatherWear),
//            so its streaks and drift stay 0; a version 4 tile's `wear`
//            plane brings all of it.
//   wind:    RGBA8 a mask sample, wind1 east, wind1 north, wind2 east,
//            wind2 north, (v + 1) / 2: the tile's own winds where it carries
//            them (version 4), else the region's (air/wind.js, from 250°)
//            turned by the ground's slope at the sample, for both.

import { bytesFromWind, steerWind, WIND_TOWARD } from '../air/wind.js'
import { cubeFootprint } from './planetFootprint.js'
import { MASK_SAMPLES, PLANET_SETS } from './planetSurface.js'
import { SAMPLES } from './tiles.js'
import { unpackCategoricalId } from './v003Tile.js'

/** The region's wind at a sample of a SAMPLES² height grid `step` metres apart, turned by its slope: a unit [x, z]. */
export function sampleWind(heights, step, row, column) {
  if (!heights || !(step > 0)) return [WIND_TOWARD[0], WIND_TOWARD[1]]
  const at = (r, c) => heights[Math.min(SAMPLES - 1, Math.max(0, r)) * SAMPLES + Math.min(SAMPLES - 1, Math.max(0, c))]
  const c0 = Math.max(0, column - 1), c1 = Math.min(SAMPLES - 1, column + 1)
  const r0 = Math.max(0, row - 1), r1 = Math.min(SAMPLES - 1, row + 1)
  const gx = (at(row, c1) - at(row, c0)) / ((c1 - c0) * step)
  const gz = (at(r1, column) - at(r0, column)) / ((r1 - r0) * step)
  return steerWind(WIND_TOWARD, gx, gz)
}

export function v003Surface(size, getTile) {
  const exact = cubeFootprint(size, getTile)
  const half = cubeFootprint(size / 2, getTile)
  const halfNames = ['masks0', 'masks1', 'weatherWear', 'horizonAO']
  const masksFrom = (sample, name, channel) => {
    let value = 0
    for (let i = 0; i < 4; i++) value += sample.tiles[i][name][sample.offsets[i] * 4 + channel] * sample.weights[i]
    return Math.round(value)
  }
  // a version 4 plane is read only where every tap's tile carries it (a version 3 neighbour has none)
  const all = (sample, name) => sample.tiles.every((tile) => tile[name])
  /** `heights` (the tile's SAMPLES² metres) and `step` turn the region's wind by the slope where a tile has no wind of its own. */
  return (points, level, chart, heights = null, step = 0) => {
    const pixelCount = MASK_SAMPLES ** 2
    const masks = new Uint8Array(pixelCount * PLANET_SETS.length * 4)
    const weather = new Uint8Array(pixelCount * 4)
    const wind = new Uint8Array(pixelCount * 4)
    const light = new Uint8Array(SAMPLES ** 2 * 4)
    const categories = new Uint8Array(pixelCount)
    const band = new Uint8Array(16)
    const wear = new Uint8Array(4)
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
        // the wear: version 4's own plane (dust, streak, drift, fresh), else version 3's dust alone
        const worn = all(sample, 'wear')
        if (worn) for (let c = 0; c < 4; c++) wear[c] = masksFrom(sample, 'wear', c)
        else wear.set([band[11], 0, 0, 0])
        const offset = pixel * 4
        masks.set([band[0], band[5], band[3], band[1]], offset)
        masks.set([band[6], band[4], band[9], band[8]], pixelCount * 4 + offset)
        masks.set([band[7], wear[3], 0, 0], pixelCount * 8 + offset)
        masks.set([band[2], 0, 0, band[10]], pixelCount * 12 + offset)
        weather.set([wear[0], wear[1], wear[2], band[8]], offset)
        if (all(sample, 'wind')) {
          for (let c = 0; c < 4; c++) wind[offset + c] = masksFrom(sample, 'wind', c)
        } else {
          const [east, north] = bytesFromWind(sampleWind(heights, step, row, column))
          wind.set([east, north, east, north], offset)
        }
      }
    }
    return { masks, weather, wind, light, categories, center }
  }
}
