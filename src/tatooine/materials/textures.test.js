import { expect, it, vi } from 'vitest'
import { CompressedTexture, RGBAFormat } from 'three'
import { LAND_BOOT_LIMIT, LAND_BOOT_SETS, loadLandArrays } from './textures.js'

function dependencies() {
  const requests = []
  const fetcher = vi.fn((url) => {
    requests.push(url)
    return Promise.resolve({ ok: true, arrayBuffer: async () => new ArrayBuffer(12) })
  })
  const ktx2 = { parse: (_data, resolve) => resolve(new CompressedTexture([
    { data: new Uint8Array(16), width: 2, height: 2 },
  ], 2, 2, RGBAFormat)) }
  return { fetcher, ktx2, requests }
}

it('boots only six 1K source sets, preserves layer numbers, and promotes the nearest valid biome', async () => {
  const deps = dependencies()
  const layers = [...LAND_BOOT_SETS, 'pavement', 'lag']
  const land = await loadLandArrays({ ...deps, base: 'test', layers, quality: 'ultra' })
  expect(land.textures.normal.image.depth).toBe(layers.length)
  expect(land.size).toBe('1k')
  expect(deps.requests).toHaveLength(18)
  expect(deps.requests.every((url) => url.endsWith('.1k.ktx2'))).toBe(true)
  expect(land.telemetry.bootBytes).toBe(216)
  await land.streamActiveBiomeMips([{ areaId: 2, distanceM: 5001 }])
  expect(deps.requests).toHaveLength(18)
  await land.streamActiveBiomeMips([{ areaId: 2, distanceM: 150 }, { areaId: 4, distanceM: 30 }])
  expect(deps.requests.slice(18)).toEqual(['2k', '4k'].flatMap((size) => ['colorh', 'normal', 'arm'].map((map) => `test/saltcrust/${map}.${size}.ktx2`)))
  expect(land.telemetry.active).toEqual({ set: 'saltcrust', size: '4k', bytes: 48 })
  await land.streamActiveBiomeMips([{ areaId: 4, distanceM: 30 }])
  expect(deps.requests).toHaveLength(24)
  await land.streamActiveBiomeMips([{ areaId: 4, distanceM: 5100 }])
  expect(land.telemetry.active).toBeNull()
  land.dispose()
})

it('retries a failed promotion for the same active area', async () => {
  const deps = dependencies()
  const land = await loadLandArrays({ ...deps, base: 'test', layers: ['saltcrust'], quality: 'mid' })
  deps.fetcher.mockResolvedValueOnce({ ok: false, status: 503 })
  await land.streamActiveBiomeMips([{ areaId: 4, distanceM: 10 }])
  expect(land.telemetry.error).toContain('503')
  await land.streamActiveBiomeMips([{ areaId: 4, distanceM: 10 }])
  expect(land.telemetry.active?.size).toBe('2k')
  expect(land.telemetry.error).toBeNull()
  land.dispose()
})

it('rejects a manifest over the boot budget before starting a fetch', async () => {
  const deps = dependencies()
  const index = { sets: { sand: { files: { 'colorh.1k': { bytes: LAND_BOOT_LIMIT + 1 } } } } }
  await expect(loadLandArrays({ ...deps, base: 'test', layers: ['sand'], index })).rejects.toThrow('24 MB')
  expect(deps.fetcher).not.toHaveBeenCalled()
})
