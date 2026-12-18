import { describe, expect, it } from 'vitest'
import { dirOf } from '../../astra/planet/cubeface.js'
import { surfaceReader, packSurface } from './planetSurface.js'

const tile = (value, province) => ({
  material: Uint8Array.of(value, 80, 60, 40),
  weather: Uint8Array.of(255 - value, 122, 139, province),
})

describe('published cube-sphere surfaces', () => {
  it('reads each face in its own orientation and falls back as a complete footprint', () => {
    const read = surfaceReader(1, (level, face, row, column) => {
      if (level === 0) return tile(90, face + 1)
      if (row === 1 && column === 1) return null
      return tile(20, 2)
    })
    for (let face = 0; face < 6; face++) {
      expect([...read(dirOf(face, 0, 0), 1)]).toEqual([90, 80, 60, 40, 165, 122, 139, face + 1])
      expect(read(dirOf(face, -0.8, -0.8), 1)[0]).toBe(20)
    }
  })

  it('filters across tile edges but never averages province IDs', () => {
    const read = surfaceReader(1, (level, face, row, column) => tile(100 * column + 40 * row, column ? 7 : 1))
    expect([...read(dirOf(0, 0, 0), 1)]).toEqual([70, 80, 60, 40, 185, 122, 139, 7])
    expect(read(dirOf(0, -0.01, 0), 1)[7]).toBe(1)
  })

  it('lays rock, gravel, sand and salt into the land packing without inventing wear', () => {
    const masks = new Uint8Array(32)
    const weather = new Uint8Array(8)
    packSurface([10, 20, 30, 40, 50, 120, 128, 6], 1, masks, weather)
    expect([...masks.slice(4, 8)]).toEqual([10, 0, 40, 20])
    expect(masks[28]).toBe(30)
    expect(masks.slice(8, 28).some(Boolean)).toBe(false)
    expect([...weather.slice(4)]).toEqual([50, 120, 128, 6])
  })
})
