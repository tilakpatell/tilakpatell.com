import { describe, expect, it } from 'vitest'
import { dirOf } from '../../astra/planet/cubeface.js'
import { surfaceReader, packSurface } from './planetSurface.js'
import { planetSource } from './planetTiles.js'
import { chart } from './chart.js'

const tile = (value, province) => ({
  material: Uint8Array.of(value, 80, 60, 40),
  weather: Uint8Array.of(255 - value, 122, 139, province),
})

describe('published cube-sphere surfaces', () => {
  it('reads each face in its own orientation and falls back as a complete footprint', () => {
    const read = surfaceReader(1, (level, face, row, column) => {
      if (level === 0) return tile(90, face + 1)
      if (level === 1 && row === 1 && column === 1) return null
      return tile(20, 2)
    })
    for (let face = 0; face < 6; face++) {
      expect([...read(dirOf(face, 0, 0), 1)]).toEqual([90, 80, 60, 40, 165, 122, 139, face + 1])
      expect(read(dirOf(face, -0.4, -0.4), 2)[0]).toBe(20)
    }
  })

  it('meets across all twelve oriented edges and all eight three-face corners', async () => {
    const size = 8
    const faces = Array.from({ length: 6 }, (_, face) => Uint16Array.from({ length: size ** 2 }, (_, index) => face * 80 + index))
    const source = planetSource({
      meta: { radiusM: 100, heightRangeM: [0, 500], tiles: { tile: size, levels: '0', heightMinM: 0, heightStepM: 1 } },
      fetchBytes: async (path) => faces[Number(path.split('/')[2])].buffer,
    })
    const directions = []
    for (let axis = 0; axis < 3; axis++) {
      for (const first of [-1, 1]) for (const second of [-1, 1]) {
        for (const along of [-0.96, -0.48, 0.25, 0.93]) {
          const direction = [first, second]
          direction.splice(axis, 0, along)
          directions.push(direction)
        }
        if (axis === 0) for (const third of [-1, 1]) directions.push([first, second, third])
      }
    }
    const frame = chart()
    await source.heights(directions.flatMap((direction) => frame.toStage(direction)), 1)
    const read = surfaceReader(1, (level, face, row, column) => tile(30 * face + 2 * (row * size + column) % 80, face))
    for (const direction of directions) {
      const approaches = direction.flatMap((value, axis) => {
        if (Math.abs(value) !== 1) return []
        const from = [...direction]
        from[axis] *= 1 + 1e-10
        return [from]
      })
      const heights = approaches.map((from) => source.world.heightFn(from, 1))
      expect(heights[0]).toBeGreaterThan(0)
      expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(0.00001)
      const rock = approaches.map((from) => read(from, 3)[0])
      expect(Math.max(...rock) - Math.min(...rock)).toBeLessThanOrEqual(1)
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
