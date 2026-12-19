import { cubeFootprint } from './planetFootprint.js'
import { CELLS } from './tiles.js'

export const MASK_SAMPLES = CELLS / 2 + 1
export const PLANET_SETS = [
  ['rock', 'pavement', 'gravel', 'sand'],
  ['silt', 'talus', 'ledge', 'varnish'],
  ['deposit', 'fresh', 'shelter', 'bed'],
  ['salt', 'flow', 'block', 'wind'],
]

export function surfaceReader(size, getTile) {
  const footprint = cubeFootprint(size, getTile)
  const result = new Uint8Array(8)
  return (direction, start) => {
    const sample = footprint(direction, start)
    if (!sample) return null
    const { tiles, offsets, weights, nearest } = sample
    for (let channel = 0; channel < 7; channel++) {
      const field = channel < 4 ? 'material' : 'weather'
      let value = 0
      for (let tap = 0; tap < 4; tap++) {
        value += tiles[tap][field][4 * offsets[tap] + channel % 4] * weights[tap]
      }
      result[channel] = Math.round(value)
    }
    result[7] = tiles[nearest].weather[4 * offsets[nearest] + 3]
    return result
  }
}

export function packSurface(sample, index, masks, weather) {
  const offset = index * 4
  masks[offset] = sample[0]
  masks[offset + 2] = sample[3]
  masks[offset + 3] = sample[1]
  masks[3 * weather.length + offset] = sample[2]
  for (let channel = 0; channel < 4; channel++) weather[offset + channel] = sample[channel + 4]
}
