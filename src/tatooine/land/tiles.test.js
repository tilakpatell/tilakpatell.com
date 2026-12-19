import { describe, expect, it } from 'vitest'
import {
  CELLS, GRID, MORPH_A, MORPH_B, RHO, SAMPLES, dataLevelOf, decodeHeights, heightFrom, landIndex, morphOf,
  nodeSize, normalFrom, sampleTile, selectNodes, tileAt, tileKey, tileRect,
} from './tiles.js'

// a manifest shaped as web-port's land_tiles.py writes it: root 32,768 m, the region's window
const manifest = {
  root_m: 32768,
  tile_cells: 256,
  region: { window: { x0: -12288, z0: -12288, sizeX: 24576, sizeZ: 24576 } },
  mouth: { window: { x0: 3976, z0: 776, size: 2048 } },
  tiles: { '0/0_0': [0, 300], '1/0_0': [0, 100], '1/1_1': [5, 50], '5/20_10': [10, 20] },
}

const plane = (a, b, c) => {
  const h = new Float32Array(SAMPLES * SAMPLES)
  for (let r = 0; r < SAMPLES; r++) for (let col = 0; col < SAMPLES; col++) h[r * SAMPLES + col] = a + b * col + c * r
  return h
}

describe('the tile grid', () => {
  it('tiles the whole chart, the antipode inside it', () => {
    expect(GRID / 2).toBeGreaterThan(Math.PI * 5232500)
    const t = tileRect(3, 2, 5)
    expect(t.size).toBe(GRID / 8)
    expect(t.step).toBe(GRID / 8 / CELLS)
    expect(tileAt(3, t.x0 + 1, t.z0 + 1)).toEqual([2, 5])
    expect(tileAt(3, t.x0 + t.size, t.z0)).toEqual([3, 5]) // a seam goes east
  })

  it('reads the land export onto the grid, its rows from the north', () => {
    const ix = landIndex(manifest)
    expect(ix.shift).toBe(10)
    // the land's level 0 straddles the grid's tiles and is left to level 1
    expect(ix.size).toBe(3)
    // land 1/0_0 is the north-west quarter of the root: x from −16384, chart z from +16384 (world z −16384)
    const off = (2 * (GRID / 32768 - 1)) / 2
    expect(ix.has(11, off, off)).toBe(true)
    const t = tileRect(11, off, off)
    expect(t.x0).toBe(-16384)
    expect(t.z0).toBe(-16384)
    expect(t.step).toBe(64)
    const t5 = tileRect(15, 20 + (32 * 1023) / 2, 10 + (32 * 1023) / 2)
    expect(t5.x0).toBe(-16384 + 20 * 1024)
    expect(t5.z0).toBe(-16384 + 10 * 1024) // ty 10 from the north: world z = −(16384 − 10·1024)
    expect(ix.range(15, 20 + 16368, 10 + 16368)).toEqual([10, 20])
    // the region's window in the stage frame (z = −north)
    expect(ix.window).toEqual({ x0: -12288, z0: -12288, x1: 12288, z1: 12288 })
    expect(ix.mouth).toEqual({ x0: 3976, z0: -2824, x1: 6024, z1: -776 })
  })

  it('decodes 16-bit heights to metres', () => {
    const v = new Uint16Array(SAMPLES * SAMPLES)
    v[0] = 0
    v[1] = 65535
    v[2] = 32768
    const h = decodeHeights(v.buffer, 100, 200)
    expect(h[0]).toBe(100)
    expect(h[1]).toBe(200)
    expect(h[2]).toBeCloseTo(150, 2)
    expect(() => decodeHeights(new Uint16Array(4).buffer, 0, 1)).toThrow()
  })
})

describe('heightAt', () => {
  it('is exact on the samples and on a plane everywhere', () => {
    const h = plane(10, 0.5, -0.25)
    expect(sampleTile(h, 7, 9)).toBeCloseTo(10 + 3.5 - 2.25, 5)
    expect(sampleTile(h, 7.3, 9.6)).toBeCloseTo(10 + 0.5 * 7.3 - 0.25 * 9.6, 4)
    expect(sampleTile(h, 256, 256)).toBeCloseTo(10 + 128 - 64, 4)
  })

  it('takes the finest tile in, and two tiles agree on their shared edge', () => {
    const d = 20
    const [i, j] = tileAt(d, 100, 100)
    const t = tileRect(d, i, j)
    const cache = new Map()
    // the coarse tile under it: a plane in metres
    const [ci, cj] = tileAt(d - 1, 100, 100)
    const ct = tileRect(d - 1, ci, cj)
    const metresPlane = (rect) => {
      const h = new Float32Array(SAMPLES * SAMPLES)
      for (let r = 0; r < SAMPLES; r++) for (let c = 0; c < SAMPLES; c++) h[r * SAMPLES + c] = 0.01 * (rect.x0 + c * rect.step) + 0.02 * (rect.z0 + r * rect.step)
      return h
    }
    cache.set(tileKey(d - 1, ci, cj), metresPlane(ct))
    expect(heightFrom(cache, 100.3, 100.7)).toBeCloseTo(1.003 + 2.014, 3)
    // a finer tile in wins
    const fine = metresPlane(t)
    for (let q = 0; q < fine.length; q++) fine[q] += 5
    cache.set(tileKey(d, i, j), fine)
    expect(heightFrom(cache, 100.3, 100.7)).toBeCloseTo(8.017, 3)
    // the east neighbour, the same plane: on the seam both give the same
    const east = metresPlane(tileRect(d, i + 1, j))
    for (let q = 0; q < east.length; q++) east[q] += 5
    cache.set(tileKey(d, i + 1, j), east)
    const xSeam = t.x0 + t.size
    for (const z of [t.z0 + 0.3, t.z0 + 17.71, t.z0 + t.size - 1]) {
      const west = sampleTile(fine, CELLS, (z - t.z0) / t.step)
      expect(heightFrom(cache, xSeam, z)).toBeCloseTo(west, 4)
    }
    expect(heightFrom(new Map(), 0, 0)).toBeNaN()
    const n = normalFrom(cache, 100.3, 100.7)
    expect(n[1]).toBeCloseTo(1 / Math.hypot(0.01, 1, 0.02), 4)
  })
})

describe('the mesh quadtree', () => {
  const flat = () => [0, 10]
  it('reads the data level whose samples are its vertices', () => {
    expect(dataLevelOf(12, 64)).toBe(10)
    expect(GRID / 2 ** 12 / 64).toBe(GRID / (2 ** 10 * CELLS))
  })

  it('covers the chart with no gap and no overlap', () => {
    const nodes = selectNodes({ eye: [123, 1.7, -456], finest: 21, bounds: flat })
    let area = 0
    for (const n of nodes) area += n.size * n.size
    expect(area / (GRID * GRID)).toBeCloseTo(1, 9)
    // finest nodes round the eye
    expect(Math.max(...nodes.map((n) => n.n))).toBe(21)
    // about 80 a level round the eye, before the frustum takes three quarters
    expect(nodes.length).toBeLessThan(22 * 90)
  })

  it('meets a coarser neighbour only where the finer is whole morphed and the coarser not begun', () => {
    for (const eye of [[0, 2, 0], [5000.5, 300, -2200.25], [-77, 30000, 913]]) {
      const nodes = selectNodes({ eye, finest: 22, bounds: flat })
      const key = (n) => `${n.n}/${n.i}/${n.j}`
      const at = new Map(nodes.map((n) => [key(n), n]))
      for (const a of nodes) {
        // the neighbour across each edge, at a's level or coarser
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          for (let up = 1; up <= 3; up++) {
            const n = a.n - up
            const b = at.get(`${n}/${(a.i + di) >> up}/${(a.j + dj) >> up}`)
            if (!b) continue
            expect(up).toBe(1) // never two levels apart
            // the shared edge's points: a whole morphed there, b not begun
            const ex = di === 1 ? a.x0 + a.size : di === -1 ? a.x0 : null
            const ez = dj === 1 ? a.z0 + a.size : dj === -1 ? a.z0 : null
            for (let s = 0; s <= 8; s++) {
              const x = ex ?? a.x0 + (a.size * s) / 8
              const z = ez ?? a.z0 + (a.size * s) / 8
              const dist = Math.hypot(x - eye[0], 5 - eye[1], z - eye[2])
              expect(morphOf(dist, a.size)).toBe(1)
              expect(morphOf(dist, b.size)).toBe(0)
            }
          }
        }
      }
    }
  })

  it('keeps the morph bounds the proof needs', () => {
    expect(MORPH_A).toBeGreaterThanOrEqual(RHO + Math.SQRT2)
    expect(MORPH_B).toBeLessThanOrEqual(2 * RHO)
    expect(morphOf(MORPH_A * 16, 16)).toBe(0)
    expect(morphOf(MORPH_B * 16, 16)).toBe(1)
  })

  it('holds a node whole while its children cannot be drawn, and leaves the chart past its edge', () => {
    const nodes = selectNodes({ eye: [0, 2, 0], finest: 22, bounds: flat, canSplit: (n) => n < 8 })
    expect(Math.max(...nodes.map((n) => n.n))).toBe(8)
    const cut = selectNodes({ eye: [0, 2, 0], finest: 22, bounds: flat, radius: 1e6 })
    for (const n of cut) {
      const nx = Math.max(n.x0, Math.min(0, n.x0 + n.size)), nz = Math.max(n.z0, Math.min(0, n.z0 + n.size))
      expect(Math.hypot(nx, nz)).toBeLessThanOrEqual(1e6)
    }
    expect(nodeSize(0)).toBe(GRID)
  })
})
