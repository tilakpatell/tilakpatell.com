import { faceOf } from '../../astra/planet/cubeface.js'
import { CELLS } from './tiles.js'

export const MASK_SAMPLES = CELLS / 2 + 1
export const PLANET_SETS = [
  ['rock', 'pavement', 'gravel', 'sand'],
  ['silt', 'talus', 'ledge', 'varnish'],
  ['deposit', 'fresh', 'shelter', 'bed'],
  ['salt', 'flow', 'block', 'wind'],
]

export function surfaceReader(size, getTile) {
  const face = {}
  const result = new Uint8Array(8)
  const tiles = new Array(4)
  const offsets = new Uint32Array(4)
  return (direction, start) => {
    faceOf(direction, face)
    for (let level = start; level >= 0; level--) {
      const width = size << level
      const radial = (face.s + 1) * width / 2 - 0.5
      const vertical = (face.t + 1) * width / 2 - 0.5
      const left = Math.floor(radial), top = Math.floor(vertical)
      const east = radial - left, north = vertical - top
      let valid = true
      for (let tap = 0; tap < 4; tap++) {
        const column = Math.min(width - 1, Math.max(0, left + (tap & 1)))
        const row = Math.min(width - 1, Math.max(0, top + (tap >> 1)))
        tiles[tap] = getTile(level, face.face, Math.floor(row / size), Math.floor(column / size))
        if (!tiles[tap]?.material) {
          valid = false
          break
        }
        offsets[tap] = ((row % size) * size + column % size) * 4
      }
      if (!valid) continue
      for (let channel = 0; channel < 7; channel++) {
        const field = channel < 4 ? 'material' : 'weather'
        const slot = channel % 4
        const southRow = tiles[0][field][offsets[0] + slot] * (1 - east) + tiles[1][field][offsets[1] + slot] * east
        const northRow = tiles[2][field][offsets[2] + slot] * (1 - east) + tiles[3][field][offsets[3] + slot] * east
        result[channel] = Math.round(southRow * (1 - north) + northRow * north)
      }
      const nearest = Number(east >= 0.5) + 2 * Number(north >= 0.5)
      result[7] = tiles[nearest].weather[offsets[nearest] + 3]
      return result
    }
    return null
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
