import { describe, expect, it } from 'vitest'
import { arrayMipmaps, layerStats, qualitySize } from './sets.js'

describe('the surface sets', () => {
  it('loads 4K on Ultra and High, 2K on Mid, 1K on Low', () => {
    expect(['ultra', 'high', 'mid', 'low'].map(qualitySize)).toEqual(['4k', '4k', '2k', '1k'])
  })

  it('reads each layer from the index and marks one it lacks', () => {
    const index = { sets: { sand: { metres: 1.8, stats: { meanLinear: [0.29, 0.22, 0.13], meanLum: 0.23, ao: 0.93, roughness: 0.97, height: { mean: 0.5, sd: 0.027 } } } } }
    const [sand, gone] = layerStats(index, ['sand', 'nothing'])
    expect(sand).toMatchObject({ set: 'sand', metres: 1.8, meanLum: 0.23, heightSd: 0.027, missing: false })
    expect(gone.missing).toBe(true)
    expect(gone.metres).toBe(2)
  })

  it('puts the layers one after another at every level', () => {
    const lvl = (v, w) => ({ data: new Uint8Array(w * w).fill(v), width: w, height: w })
    const m = arrayMipmaps([
      [lvl(1, 4), lvl(1, 2)],
      [lvl(2, 4), lvl(2, 2)],
    ])
    expect(m).toHaveLength(2)
    expect(Array.from(m[1].data)).toEqual([1, 1, 1, 1, 2, 2, 2, 2])
    expect(m[0].data.length).toBe(32)
    expect(() => arrayMipmaps([[lvl(1, 4)], [lvl(1, 2)]])).toThrow()
  })
})
