import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PortError, base, bytes, configure, json, manifest, part, url } from './source.js'

const files = {
  'http://x/manifest.json': { parts: { cameras: { version: 'v003', path: 'cameras/v003' } } },
  'http://x/cameras/v003/cameras.json': { cameras: { walk: {} } },
}
const fakeFetch = vi.fn(async (u) => (u in files
  ? { ok: true, status: 200, json: async () => files[u], arrayBuffer: async () => new ArrayBuffer(8) }
  : { ok: false, status: 404 }))

beforeEach(() => {
  fakeFetch.mockClear()
  configure({ base: 'http://x/', fetch: fakeFetch })
})

describe('the port source', () => {
  it('drops a trailing slash from the base and defaults to the dev server', () => {
    expect(base()).toBe('http://x')
    configure({})
    expect(base()).toBe('http://localhost:5178')
  })
  it('finds a part through the manifest, fetching the manifest once', async () => {
    expect((await part('cameras')).version).toBe('v003')
    expect(await url('cameras', 'cameras.json')).toBe('http://x/cameras/v003/cameras.json')
    await manifest()
    expect(fakeFetch).toHaveBeenCalledTimes(1)
    await manifest({ fresh: true })
    expect(fakeFetch).toHaveBeenCalledTimes(2)
  })
  it('reads json and bytes', async () => {
    expect((await json('cameras', 'cameras.json')).cameras).toHaveProperty('walk')
    expect((await bytes('cameras', 'cameras.json')).byteLength).toBe(8)
  })
  it('names what went wrong', async () => {
    await expect(part('land')).rejects.toMatchObject({ code: 'missing-part', part: 'land' })
    await expect(json('cameras', 'nope.json')).rejects.toMatchObject({ code: 'http', status: 404 })
    configure({ base: 'http://x', fetch: async () => { throw new Error('down') } })
    await expect(manifest()).rejects.toBeInstanceOf(PortError)
  })
})
