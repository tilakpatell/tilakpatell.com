import { zstdCompressSync } from 'node:zlib'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { T3TILE_MAGIC, t3tileFlags, t3tileLayout } from './v003Tile.js'
import {
  collectTransferables, createTileWorkerPool, decodeT3TileBuffer, handleTileWorkerMessage, inspectT3TileHeader, T3TILE_STREAM_NAMES,
} from './tileWorker.js'

const BOTH = Object.freeze({ wind: true, wear: true })
const TEN = ['height', 'albedo', 'masks0', 'masks1', 'weatherWear', 'horizonAO', 'categoricalId', 'scatterDensity', 'wind', 'wear']

// a small deterministic generator, so a fixture is the same on every run
function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * A .t3tile as the bake writes it: header, then every stream in layout order, raw or Zstd (node:zlib).
 * Streams hold smooth fields with a little noise, as land does; `categorical` fills that plane with one value.
 */
function buildTile({ size = 4, version = 4, optional = BOTH, codec = 1, seed = 7, categorical = null, rawBytesDelta = 0, flags } = {}) {
  const opt = version === 4 ? optional : {}
  const layout = t3tileLayout(size, opt)
  const rand = mulberry32(seed)
  const streams = new Map()
  for (const { name, channels, width, bytes } of layout) {
    const data = new Uint8Array(bytes)
    const texels = width * width
    if (name === 'height') {
      const view = new DataView(data.buffer)
      for (let p = 0; p < texels; p++) {
        const x = p % width, y = (p / width) | 0
        view.setUint16(p * 2, (30000 + 9000 * Math.sin(x * 0.071) * Math.cos(y * 0.053) + ((rand() * 8) | 0)) & 0xffff, true)
      }
    } else if (name === 'categoricalId') {
      for (let p = 0; p < texels; p++) {
        const x = p % width, y = (p / width) | 0
        data[p] = categorical ?? (((1 + (((x >> 4) + (y >> 5)) % 7)) << 4) | (1 + (((x + y) >> 6) % 7)))
      }
    } else {
      for (let i = 0; i < bytes; i++) {
        const p = (i / channels) | 0, c = i % channels, x = p % width, y = (p / width) | 0
        data[i] = (x * (c + 1) + y * 3 + c * 40 + ((rand() * 4) | 0)) & 255
      }
    }
    streams.set(name, data)
  }
  const raw = new Uint8Array(layout.reduce((total, stream) => total + stream.bytes, 0))
  let offset = 0
  for (const data of streams.values()) {
    raw.set(data, offset)
    offset += data.length
  }
  const payload = codec === 1 ? new Uint8Array(zstdCompressSync(raw)) : raw
  const headerBytes = version === 4 ? 16 : 12
  const file = new Uint8Array(headerBytes + payload.length)
  const header = new DataView(file.buffer)
  header.setUint32(0, T3TILE_MAGIC, true)
  file[4] = version
  file[5] = codec
  header.setUint16(6, size, true)
  header.setUint32(8, raw.length + rawBytesDelta, true)
  if (version === 4) file[12] = flags ?? t3tileFlags(opt)
  file.set(payload, headerBytes)
  return { file, streams, rawBytes: raw.length, layout }
}

let canonical
const canonicalTile = () => (canonical ??= buildTile({ size: 256, seed: 256 }))

// the decoded height plane back to little-endian bytes, whatever the machine
function heightBytes(height) {
  const out = new Uint8Array(height.length * 2)
  const view = new DataView(out.buffer)
  for (let i = 0; i < height.length; i++) view.setUint16(i * 2, height[i], true)
  return out
}

function firstDiff(a, b) {
  if (a.length !== b.length) return Math.min(a.length, b.length)
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return i
  return -1
}

/** Every stream byte for byte as written, and no NaN anywhere. */
function expectParity(tile, source) {
  expect(Object.keys(tile)).toEqual(['size', ...source.streams.keys()])
  for (const [name, bytes] of source.streams) {
    const stream = tile[name]
    const got = name === 'height' ? heightBytes(stream) : stream
    expect(stream.byteLength, name).toBe(bytes.byteLength)
    expect(firstDiff(got, bytes), name).toBe(-1)
    expect(stream.some(Number.isNaN), name).toBe(false)
  }
}

const respond = (bytes) => new Response(bytes.slice())
const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms))
const waitFor = async (check, tries = 200) => {
  for (let i = 0; i < tries && !check(); i++) await tick(2)
  return check()
}

describe('the .t3tile header', () => {
  it('reads a 16-byte version 4 Zstd header without inflating it', () => {
    const { file, rawBytes } = buildTile({ size: 4 })
    const header = inspectT3TileHeader(file)
    expect(header).toMatchObject({
      magic: 0x4c543354, version: 4, codec: 1, codecName: 'zstd', size: 4, rawBytes, flags: 0x03, optional: { wind: true, wear: true },
      headerBytes: 16, compressedBytes: file.length - 16, fileBytes: file.length, warnings: [],
    })
    expect(header.compressionRatio).toBe(rawBytes / (file.length - 16))
    expect(header.streamNames).toEqual(TEN)
    expect(T3TILE_STREAM_NAMES).toEqual(TEN)
    // an ArrayBuffer, a view part-way into a larger buffer and a DataView read the same
    const inside = new Uint8Array(file.length + 9)
    inside.set(file, 5)
    expect(inspectT3TileHeader(file.slice().buffer)).toEqual(header)
    expect(inspectT3TileHeader(inside.subarray(5, 5 + file.length))).toEqual(header)
    expect(inspectT3TileHeader(new DataView(inside.buffer, 5, file.length))).toEqual(header)
  })

  it('reads the canonical 256² flags 0x03 tile as 1,048,576 bytes in ten streams', () => {
    const { file, layout } = canonicalTile()
    const header = inspectT3TileHeader(file)
    expect(header.rawBytes).toBe(1048576)
    expect(header.size).toBe(256)
    expect(header.flags).toBe(0x03)
    expect(header.streamNames).toEqual(TEN)
    expect(header.layout).toEqual(layout)
    expect(header.compressionRatio).toBeGreaterThan(1)
    expect([...file.slice(12, 16)]).toEqual([3, 0, 0, 0])
  })

  it('reads a 12-byte version 3 header as it always was', () => {
    const { file, rawBytes } = buildTile({ size: 4, version: 3, codec: 0 })
    const header = inspectT3TileHeader(file)
    expect(header).toMatchObject({ version: 3, codec: 0, codecName: 'raw', headerBytes: 12, flags: 0, rawBytes, compressionRatio: 1 })
    expect(header.optional).toEqual({ wind: false, wear: false })
    expect(header.streamNames).toEqual(TEN.slice(0, 8))
  })

  it('refuses what parseV003Tile refuses, in its words, and names nonzero reserved bytes', () => {
    const good = () => buildTile({ size: 4 }).file
    expect(() => inspectT3TileHeader(good().slice(0, 11))).toThrow('Truncated .t3tile header')
    expect(() => inspectT3TileHeader(good().slice(0, 14))).toThrow('Truncated .t3tile header')
    const magic = good()
    magic[0] ^= 0xff
    expect(() => inspectT3TileHeader(magic)).toThrow('Unsupported .t3tile format')
    const version = good()
    version[4] = 5
    expect(() => inspectT3TileHeader(version)).toThrow('Unsupported .t3tile format')
    const codec = good()
    codec[5] = 2
    expect(() => inspectT3TileHeader(codec)).toThrow('Unsupported .t3tile codec')
    const flags = good()
    flags[12] |= 0x04
    expect(() => inspectT3TileHeader(flags)).toThrow('Unsupported .t3tile streams')
    expect(() => inspectT3TileHeader(buildTile({ size: 4, rawBytesDelta: 1 }).file)).toThrow('Invalid .t3tile payload length')
    // a flags byte naming more streams than the raw count holds
    expect(() => inspectT3TileHeader(buildTile({ size: 4, optional: { wind: true }, flags: 0x03 }).file)).toThrow('Invalid .t3tile payload length')
    const odd = good()
    new DataView(odd.buffer).setUint16(6, 5, true)
    expect(() => inspectT3TileHeader(odd)).toThrow('Invalid .t3tile size')
    expect(() => inspectT3TileHeader(buildTile({ size: 4, codec: 0 }).file.slice(0, -1))).toThrow('Invalid .t3tile decoded length')
    expect(() => inspectT3TileHeader(good().slice(0, 16))).toThrow('Truncated .t3tile payload')
    expect(() => inspectT3TileHeader('T3TL')).toThrow(TypeError)
    const reserved = good()
    reserved[14] = 1
    expect(inspectT3TileHeader(reserved).warnings).toEqual(['Nonzero .t3tile reserved bytes'])
  })
})

describe('decoding a .t3tile', () => {
  it('decodes a small Zstd version 4 tile byte for byte', async () => {
    const source = buildTile({ size: 4 })
    const { tile, header, streamCount, byteLength } = await decodeT3TileBuffer(source.file)
    expect(streamCount).toBe(10)
    expect(byteLength).toBe(source.rawBytes)
    expect(header.codecName).toBe('zstd')
    expect(tile.size).toBe(4)
    expectParity(tile, source)
  })

  it('decodes the canonical 256² flags 0x03 Zstd tile: 1,048,576 bytes, ten streams, byte for byte', async () => {
    const source = canonicalTile()
    const { tile, header, streamCount, byteLength } = await decodeT3TileBuffer(source.file)
    expect(header.rawBytes).toBe(1048576)
    expect(byteLength).toBe(1048576)
    expect(streamCount).toBe(10)
    expect(header.compressionRatio).toBeGreaterThan(1)
    expect(source.file.length).toBeLessThan(1048576)
    expectParity(tile, source)
    expect(tile.height).toBeInstanceOf(Uint16Array)
    expect(tile.height).toHaveLength(65536)
    expect(tile.scatterDensity).toHaveLength(262144)
    expect(tile.wind).toHaveLength(65536)
    expect(tile.wear).toHaveLength(65536)
  })

  it('decodes version 3 tiles, raw and Zstd, with their eight streams', async () => {
    for (const codec of [0, 1]) {
      const source = buildTile({ size: 8, version: 3, codec })
      const { tile, header, streamCount } = await decodeT3TileBuffer(source.file)
      expect(header.headerBytes).toBe(12)
      expect(streamCount).toBe(8)
      expect(tile.wind).toBeUndefined()
      expectParity(tile, source)
    }
  })

  it('refuses a bad categorical ID, a lying length and a payload that inflates short', async () => {
    await expect(decodeT3TileBuffer(buildTile({ size: 4, categorical: 0x01 }).file)).rejects.toThrow('Invalid .t3tile categorical ID')
    await expect(decodeT3TileBuffer(buildTile({ size: 4, rawBytesDelta: -1 }).file)).rejects.toThrow('Invalid .t3tile payload length')
    // a Zstd frame of fewer bytes than the header promises
    const { file } = buildTile({ size: 4 })
    const short = new Uint8Array(zstdCompressSync(new Uint8Array(100)))
    const lying = new Uint8Array(16 + short.length)
    lying.set(file.subarray(0, 16))
    lying.set(short, 16)
    await expect(decodeT3TileBuffer(lying)).rejects.toThrow('Invalid .t3tile decoded length')
    await expect(decodeT3TileBuffer(new Uint8Array(4))).rejects.toThrow('Truncated .t3tile header')
  })

  it('collects each stream buffer once, for a zero-copy transfer', async () => {
    const { tile } = await decodeT3TileBuffer(buildTile({ size: 4 }).file)
    const buffers = collectTransferables(tile)
    expect(buffers).toHaveLength(10)
    expect(new Set(buffers).size).toBe(10)
    for (const name of TEN) expect(buffers).toContain(tile[name].buffer)
    const shared = new Uint8Array(8)
    expect(collectTransferables({ size: 2, a: shared, b: shared.subarray(4), n: 3 })).toEqual([shared.buffer])
    expect(collectTransferables(null)).toEqual([])
  })
})

describe('the tile worker’s messages', () => {
  it('importing it leaves onmessage alone', () => {
    expect(globalThis.onmessage ?? null).toBe(null)
  })

  it('answers ping with pong', async () => {
    const post = vi.fn()
    await handleTileWorkerMessage({ type: 'ping', id: 4 }, post)
    expect(post).toHaveBeenCalledWith({ type: 'pong', id: 4 }, [])
  })

  it('decodes a buffer and transfers all ten stream buffers, none copied', async () => {
    const source = canonicalTile()
    const posts = []
    const meta = { key: 'L9/F2/12/40' }
    await handleTileWorkerMessage({ type: 'decode', id: 1, buffer: source.file.slice().buffer, meta }, (message, transfer) => posts.push({ message, transfer }))
    expect(posts).toHaveLength(1)
    const [{ message, transfer }] = posts
    expect(message).toMatchObject({ type: 'result', id: 1, meta })
    expect(message.header.rawBytes).toBe(1048576)
    expect(transfer).toHaveLength(10)
    expect(new Set(transfer).size).toBe(10)
    for (const name of TEN) expect(transfer).toContain(message.tile[name].buffer)
    // the list is a real transfer list: the clone takes the buffers and leaves these detached
    const received = structuredClone(message, { transfer })
    for (const buffer of transfer) expect(buffer.byteLength).toBe(0)
    expectParity(received.tile, source)
  })

  it('fetches a url, and reports a failed fetch or a bad tile as an error', async () => {
    const source = buildTile({ size: 4 })
    const fetchFn = vi.fn(async (url) => (url.endsWith('missing.t3tile') ? new Response(null, { status: 404 }) : respond(source.file)))
    const posts = []
    const post = (message) => posts.push(message)
    await handleTileWorkerMessage({ type: 'decode', id: 2, url: 'https://tiles.test/a.t3tile' }, post, { fetchFn })
    expect(fetchFn.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal)
    expect(posts[0].type).toBe('result')
    expectParity(posts[0].tile, source)
    await handleTileWorkerMessage({ type: 'decode', id: 3, url: 'https://tiles.test/missing.t3tile' }, post, { fetchFn })
    expect(posts[1]).toEqual({ type: 'error', id: 3, error: 'https://tiles.test/missing.t3tile: 404' })
    const bad = source.file.slice()
    bad[0] = 0
    await handleTileWorkerMessage({ type: 'decode', id: 4, buffer: bad }, post)
    expect(posts[2]).toEqual({ type: 'error', id: 4, error: 'Unsupported .t3tile format' })
    await handleTileWorkerMessage({ type: 'decode', id: 5 }, post)
    expect(posts[3]).toMatchObject({ type: 'error', id: 5 })
    await handleTileWorkerMessage({ type: 'nonsense', id: 6 }, post)
    expect(posts[4]).toMatchObject({ type: 'error', id: 6 })
  })

  it('cancels a job in flight: its fetch aborted, cancelled posted, no error', async () => {
    const jobs = new Map()
    let fetchSignal
    const fetchFn = (url, { signal }) => {
      fetchSignal = signal
      return new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }))
    }
    const posts = []
    const running = handleTileWorkerMessage({ type: 'decode', id: 9, url: 'https://tiles.test/slow.t3tile' }, (m) => posts.push(m), { fetchFn, jobs })
    expect(jobs.has(9)).toBe(true)
    await handleTileWorkerMessage({ type: 'cancel', id: 9 }, (m) => posts.push(m), { jobs })
    await running
    expect(fetchSignal.aborted).toBe(true)
    expect(posts).toEqual([{ type: 'cancelled', id: 9 }])
    expect(jobs.size).toBe(0)
  })
})

/**
 * A Worker in this process: each message structured-cloned with its transfer list
 * (so a transferred buffer is really detached) and answered by handleTileWorkerMessage
 * on a later task, as a real worker would.
 */
function mockWorkerClass({ fetchFn, made = [], failOnPost = false } = {}) {
  return class MockWorker {
    constructor(url, options) {
      Object.assign(this, { url, options, received: [], terminated: false, jobs: new Map(), listeners: { message: [], error: [] } })
      made.push(this)
    }

    addEventListener(type, handler) {
      this.listeners[type]?.push(handler)
    }

    emit(type, event) {
      if (!this.terminated) for (const handler of this.listeners[type]) handler(event)
    }

    postMessage(data, transfer = []) {
      if (this.terminated) return
      const message = structuredClone(data, { transfer })
      this.received.push(message)
      setTimeout(() => {
        if (this.terminated) return
        if (failOnPost) return this.emit('error', { message: 'worker script failed', preventDefault: () => {} })
        handleTileWorkerMessage(message, (reply, list) => {
          const out = structuredClone(reply, { transfer: list })
          setTimeout(() => this.emit('message', { data: out }), 0)
        }, { fetchFn, jobs: this.jobs })
      }, 0)
    }

    terminate() {
      this.terminated = true
    }
  }
}

describe('the tile worker pool, on workers', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('spawns module workers on its own URL and deals tiles round-robin, least busy first', async () => {
    const made = []
    const pool = createTileWorkerPool({ WorkerCtor: mockWorkerClass({ made }) })
    expect(pool.mode).toBe('worker')
    expect(pool.workerCount).toBe(2)
    expect(made).toHaveLength(2)
    expect(String(made[0].url)).toMatch(/\/tileWorker\.js$/)
    expect(made[0].options).toEqual({ type: 'module' })
    const sources = [1, 2, 3, 4].map((seed) => buildTile({ size: 8, seed }))
    const metas = sources.map((_, i) => ({ i }))
    const results = await Promise.all(sources.map((s, i) => pool.decode(s.file, { meta: metas[i] })))
    expect(made.map((w) => w.received.map((m) => m.id))).toEqual([[1, 3], [2, 4]])
    results.forEach((result, i) => {
      expect(result.mode).toBe('worker')
      expect(result.meta).toBe(metas[i])
      expectParity(result.tile, sources[i])
      // the caller's bytes were copied for the worker, not taken
      expect(sources[i].file.byteLength).toBeGreaterThan(0)
    })
    const stats = pool.getStats()
    expect(stats).toMatchObject({ mode: 'worker', workerCount: 2, pending: 0, completed: 4, cancelled: 0, failed: 0, busy: [0, 0] })
    expect(stats.bytesIn).toBe(sources.reduce((t, s) => t + s.file.length, 0))
    expect(stats.bytesOut).toBe(sources.reduce((t, s) => t + s.rawBytes, 0))
    expect(stats.meanCompressionRatio).toBeCloseTo(results.reduce((t, r) => t + r.header.compressionRatio, 0) / 4, 12)
    pool.dispose()
    expect(made.every((w) => w.terminated)).toBe(true)
  })

  it('decodes the canonical tile on a worker, and gives up the caller’s buffer only when asked', async () => {
    const pool = createTileWorkerPool({ concurrency: 1, workerFactory: () => new (mockWorkerClass())() })
    const source = canonicalTile()
    const mine = source.file.slice().buffer
    const result = await pool.decode(mine, { transfer: true })
    expect(mine.byteLength).toBe(0)
    expect(result.header.rawBytes).toBe(1048576)
    expect(result.header.compressionRatio).toBeGreaterThan(1)
    expectParity(result.tile, source)
    const kept = source.file.slice()
    await pool.decode(kept)
    expect(kept.byteLength).toBe(source.file.byteLength)
    pool.dispose()
  })

  it('cancels a tile on its AbortSignal, in the worker too, and counts it', async () => {
    let workerFetch
    const fetchFn = (url, { signal }) => {
      workerFetch = signal
      return new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }))
    }
    const made = []
    const pool = createTileWorkerPool({ concurrency: 2, WorkerCtor: mockWorkerClass({ fetchFn, made }) })
    const controller = new AbortController()
    // the global fetch: the worker reads the url itself
    const slow = pool.fetchAndDecode('https://tiles.test/slow.t3tile', { signal: controller.signal })
    await waitFor(() => workerFetch)
    expect(pool.getStats().busy).toEqual([1, 0])
    controller.abort()
    await expect(slow).rejects.toMatchObject({ name: 'AbortError' })
    expect(made[0].received.map((m) => m.type)).toEqual(['decode', 'cancel'])
    expect(await waitFor(() => workerFetch.aborted && pool.getStats().busy[0] === 0)).toBe(true)
    expect(pool.getStats()).toMatchObject({ pending: 0, cancelled: 1, completed: 0, failed: 0 })
    // a signal already aborted never reaches a worker
    const gone = new AbortController()
    gone.abort()
    await expect(pool.decode(buildTile().file, { signal: gone.signal })).rejects.toMatchObject({ name: 'AbortError' })
    expect(made[1].received).toHaveLength(0)
    expect(pool.getStats().cancelled).toBe(2)
    pool.dispose()
  })

  it('reports a bad tile as failed and fetches with a fetch of its own before handing over', async () => {
    const pool = createTileWorkerPool({ WorkerCtor: mockWorkerClass() })
    const bad = buildTile({ size: 4, categorical: 0x01 })
    await expect(pool.decode(bad.file)).rejects.toThrow('Invalid .t3tile categorical ID')
    const source = buildTile({ size: 8, seed: 3 })
    const fetchFn = vi.fn(async () => respond(source.file))
    const result = await pool.fetchAndDecode('tiles/8.t3tile', { fetchFn, meta: 'eight' })
    expect(fetchFn).toHaveBeenCalledTimes(1)
    expect(result).toMatchObject({ mode: 'worker', meta: 'eight' })
    expectParity(result.tile, source)
    const missing = await pool.fetchAndDecode('tiles/none.t3tile', { fetchFn: async () => new Response(null, { status: 404 }) }).catch((e) => e)
    expect(missing.message).toBe('tiles/none.t3tile: 404')
    expect(pool.getStats()).toMatchObject({ completed: 1, failed: 2, pending: 0 })
    pool.dispose()
  })

  it('dispose lets the workers go and rejects what is pending', async () => {
    const made = []
    const fetchFn = () => new Promise(() => {})
    const pool = createTileWorkerPool({ WorkerCtor: mockWorkerClass({ fetchFn, made }) })
    const hanging = pool.fetchAndDecode('https://tiles.test/never.t3tile')
    await tick(5)
    expect(pool.getStats().pending).toBe(1)
    pool.dispose()
    await expect(hanging).rejects.toThrow('Tile worker pool disposed')
    expect(made.every((w) => w.terminated)).toBe(true)
    expect(pool.getStats()).toMatchObject({ pending: 0, failed: 1, workerCount: 0 })
    await expect(pool.decode(buildTile().file)).rejects.toThrow('Tile worker pool disposed')
    pool.dispose()
  })

  it('a worker that fails is let go, and its tiles are decoded on the main thread', async () => {
    const pool = createTileWorkerPool({ concurrency: 1, WorkerCtor: mockWorkerClass({ failOnPost: true }) })
    expect(pool.mode).toBe('worker')
    const source = buildTile({ size: 8, seed: 11 })
    const result = await pool.decode(source.file)
    expect(result.mode).toBe('fallback')
    expectParity(result.tile, source)
    expect(pool.mode).toBe('fallback')
    expect(pool.getStats()).toMatchObject({ mode: 'fallback', workerCount: 0, completed: 1, failed: 0 })
    expect(pool.fallbackReason).toMatch(/worker script failed/)
    pool.dispose()
  })
})

describe('the tile worker pool, without workers', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('decodes the canonical Zstd tile on the main thread when WorkerCtor is undefined', async () => {
    // even with a Worker on the page, WorkerCtor: undefined means none
    const spawned = vi.fn()
    vi.stubGlobal('Worker', function Worker() { spawned() })
    const pool = createTileWorkerPool({ WorkerCtor: undefined })
    expect(pool.mode).toBe('fallback')
    expect(pool.workerCount).toBe(0)
    expect(spawned).not.toHaveBeenCalled()
    const source = canonicalTile()
    const result = await pool.decode(source.file)
    expect(result.mode).toBe('fallback')
    expect(result.header.rawBytes).toBe(1048576)
    expectParity(result.tile, source)
    const fetched = await pool.fetchAndDecode('tiles/c.t3tile', { fetchFn: async () => respond(source.file), meta: 7 })
    expect(fetched.meta).toBe(7)
    expect(pool.getStats()).toMatchObject({ mode: 'fallback', workerCount: 0, completed: 2, pending: 0, bytesOut: 2 * 1048576 })
    expect(pool.getStats().meanCompressionRatio).toBeGreaterThan(1)
    pool.dispose()
  })

  it('falls back when a Worker cannot be made, unless told not to', async () => {
    const Throwing = function Worker() { throw new Error('module workers are blocked') }
    const pool = createTileWorkerPool({ WorkerCtor: Throwing })
    expect(pool.mode).toBe('fallback')
    expect(pool.fallbackReason).toMatch(/module workers are blocked/)
    const source = buildTile({ size: 16, seed: 5 })
    const result = await pool.decode(source.file)
    expect(result.mode).toBe('fallback')
    expectParity(result.tile, source)
    expect(() => createTileWorkerPool({ WorkerCtor: Throwing, fallbackOnError: false })).toThrow('module workers are blocked')
    // a factory that throws part-way lets go of the workers it made
    const made = []
    const MockWorker = mockWorkerClass({ made })
    const flaky = createTileWorkerPool({ concurrency: 3, workerFactory: (i) => { if (i === 2) throw new Error('no third'); return new MockWorker() } })
    expect(flaky.mode).toBe('fallback')
    expect(made.every((w) => w.terminated)).toBe(true)
    // with no Worker at all (as in Node), the default is the main thread
    expect(createTileWorkerPool().mode).toBe(typeof globalThis.Worker === 'function' ? 'worker' : 'fallback')
    pool.dispose()
    flaky.dispose()
  })

  it('cancels on the main thread too', async () => {
    const pool = createTileWorkerPool({ WorkerCtor: undefined })
    const controller = new AbortController()
    const fetchFn = (url, { signal }) => new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }))
    const pending = pool.fetchAndDecode('tiles/slow.t3tile', { signal: controller.signal, fetchFn })
    controller.abort()
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    const decoding = pool.decode(buildTile({ size: 8 }).file, { signal: controller.signal })
    await expect(decoding).rejects.toMatchObject({ name: 'AbortError' })
    expect(pool.getStats()).toMatchObject({ cancelled: 2, pending: 0, completed: 0 })
    pool.dispose()
  })
})
