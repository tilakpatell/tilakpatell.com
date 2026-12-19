// The .t3tile reader off the main thread. A Web Worker takes a tile's bytes
// (or its URL), checks the header, inflates the Zstd payload and unpacks the
// streams with v003Tile.js's own parser, so the layout is the site's one
// contract and never a copy of it; the streams come back transferred, not
// copied. The pool on the main thread spreads tiles over a few workers, least
// busy first, and decodes on the main thread instead (the same parser, the
// same result) where there are no workers or one cannot be made.
//
// Header, 16 bytes in version 4 (`<IBBHIB3s`): magic T3TL, version, codec
// (0 raw, 1 Zstd), size u16, raw byte count u32, flags (wind 1, wear 2) and
// three reserved; version 3 is its first 12. A 256-texel version 4 tile with
// both optional planes is 1,048,576 bytes raw, in ten streams.
//
// In a worker this module answers messages itself; imported anywhere else it
// only exports, and never sets globalThis.onmessage.

import {
  parseV003Tile, t3tileLayout, t3tileFlags, t3tileOptional, T3TILE_MAGIC, T3TILE_HEADER_BYTES, T3TILE_V4_HEADER_BYTES, T3TILE_FLAGS,
  V003_CHANNELS, V004_STREAMS,
} from './v003Tile.js'

const KNOWN_FLAGS = t3tileFlags(Object.fromEntries(Object.keys(T3TILE_FLAGS).map((name) => [name, true])))

/** Every stream a .t3tile may hold, in file order: version 3's eight, then version 4's optional ones. */
export const T3TILE_STREAM_NAMES = Object.freeze([...Object.keys(V003_CHANNELS), ...Object.keys(V004_STREAMS)])

const isArrayBuffer = (value) => Object.prototype.toString.call(value) === '[object ArrayBuffer]'

/** The bytes of an ArrayBuffer, SharedArrayBuffer or any view, not copied. */
function bytesOf(input) {
  if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength)
  if (isArrayBuffer(input) || Object.prototype.toString.call(input) === '[object SharedArrayBuffer]') return new Uint8Array(input)
  throw new TypeError('Expected .t3tile bytes (an ArrayBuffer or a view of one)')
}

/**
 * Read and check a .t3tile header without inflating it. Throws as parseV003Tile
 * would, with its words, on a bad magic, version, codec, unknown stream flag,
 * size or raw length; nonzero reserved bytes, which the reader ignores, are
 * named in `warnings`.
 */
export function inspectT3TileHeader(input) {
  const bytes = bytesOf(input)
  if (bytes.length < T3TILE_HEADER_BYTES) throw new Error('Truncated .t3tile header')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const magic = view.getUint32(0, true)
  const version = bytes[4]
  if (magic !== T3TILE_MAGIC || (version !== 3 && version !== 4)) throw new Error('Unsupported .t3tile format')
  const codec = bytes[5]
  if (codec > 1) throw new Error('Unsupported .t3tile codec')
  const warnings = []
  let flags = 0
  let headerBytes = T3TILE_HEADER_BYTES
  if (version === 4) {
    if (bytes.length < T3TILE_V4_HEADER_BYTES) throw new Error('Truncated .t3tile header')
    flags = bytes[12]
    if (flags & ~KNOWN_FLAGS) throw new Error('Unsupported .t3tile streams')
    if (bytes[13] || bytes[14] || bytes[15]) warnings.push('Nonzero .t3tile reserved bytes')
    headerBytes = T3TILE_V4_HEADER_BYTES
  }
  const optional = t3tileOptional(flags)
  const size = view.getUint16(6, true)
  const layout = t3tileLayout(size, optional)
  const rawBytes = layout.reduce((total, stream) => total + stream.bytes, 0)
  if (view.getUint32(8, true) !== rawBytes) throw new Error('Invalid .t3tile payload length')
  const compressedBytes = bytes.length - headerBytes
  if (codec === 0 && compressedBytes !== rawBytes) throw new Error('Invalid .t3tile decoded length')
  if (codec === 1 && compressedBytes === 0) throw new Error('Truncated .t3tile payload')
  return {
    magic, version, codec, codecName: codec === 1 ? 'zstd' : 'raw', size, rawBytes, flags, optional, headerBytes, compressedBytes,
    compressionRatio: rawBytes / compressedBytes, fileBytes: bytes.length,
    streamNames: layout.map((stream) => stream.name), layout, warnings,
  }
}

/** Every stream's ArrayBuffer on a decoded tile, each once: a postMessage transfer list. */
export function collectTransferables(tile) {
  const buffers = new Set()
  for (const value of Object.values(tile ?? {})) {
    if (!ArrayBuffer.isView(value)) continue
    const { buffer } = value
    if (isArrayBuffer(buffer) && buffer.detached !== true) buffers.add(buffer)
  }
  return [...buffers]
}

const FLOAT_VIEWS = new Set(['[object Float32Array]', '[object Float64Array]'])

function validateTile(tile, header) {
  if (tile.size !== header.size) throw new Error('Invalid .t3tile size')
  for (const { name, bytes } of header.layout) {
    const stream = tile[name]
    if (!ArrayBuffer.isView(stream)) throw new Error(`Missing .t3tile stream ${name}`)
    if (stream.byteLength !== bytes) throw new Error(`Invalid .t3tile stream ${name} length`)
    // the integer planes cannot hold a NaN; a float plane is read through
    if (FLOAT_VIEWS.has(Object.prototype.toString.call(stream)) && stream.some(Number.isNaN)) throw new Error(`NaN in .t3tile stream ${name}`)
  }
  for (const name of Object.keys(tile)) {
    if (T3TILE_STREAM_NAMES.includes(name) && !header.streamNames.includes(name)) throw new Error(`Unexpected .t3tile stream ${name}`)
  }
}

/**
 * Decode one .t3tile: its header checked, then parseV003Tile. With `validate`,
 * every stream the header names is there at its exact length, and no float plane holds a NaN.
 * `byteLength` is the decoded bytes, `header.fileBytes` the bytes read.
 */
export async function decodeT3TileBuffer(input, { validate = true } = {}) {
  const header = inspectT3TileHeader(input)
  const tile = await parseV003Tile(input)
  if (validate) validateTile(tile, header)
  const byteLength = header.layout.reduce((total, { name }) => total + (tile[name]?.byteLength ?? 0), 0)
  return { tile, header, streamCount: header.layout.length, byteLength }
}

const workerJobs = new Map()

async function decodeJob(data, post, fetchFn, jobs) {
  const { id, buffer, url, meta } = data
  const controller = new AbortController()
  jobs.set(id, controller)
  const { signal } = controller
  try {
    let input = buffer
    if (input == null) {
      if (!url) throw new Error('A decode needs a buffer or a url')
      if (typeof fetchFn !== 'function') throw new Error('No fetch to read a tile url with')
      const response = await fetchFn(url, { signal })
      if (!response.ok) throw new Error(`${url}: ${response.status}`)
      input = await response.arrayBuffer()
    }
    signal.throwIfAborted()
    const { tile, header } = await decodeT3TileBuffer(input, { validate: data.validate !== false })
    signal.throwIfAborted()
    post({ type: 'result', id, tile, header, meta }, collectTransferables(tile))
  } catch (error) {
    if (signal.aborted) post({ type: 'cancelled', id })
    else post({ type: 'error', id, error: error?.message ?? String(error) })
  } finally {
    if (jobs.get(id) === controller) jobs.delete(id)
  }
}

/**
 * One message to the tile worker, answered through `postMessageFn(message, transfer)`:
 * ping → pong; cancel → the job of that id aborted; decode (a `buffer`, or a `url`
 * fetched) → result with its streams transferred, error, or cancelled when aborted.
 * Every decode ends in exactly one of result, error or cancelled.
 */
export async function handleTileWorkerMessage(data, postMessageFn, { fetchFn = globalThis.fetch, jobs = workerJobs } = {}) {
  const post = (message, transfer) => postMessageFn(message, transfer ?? [])
  const { type, id } = data ?? {}
  if (type === 'ping') return post({ type: 'pong', id })
  if (type === 'cancel') {
    jobs.get(id)?.abort()
    return undefined
  }
  if (type === 'decode') return decodeJob(data, post, fetchFn, jobs)
  return post({ type: 'error', id, error: `Unknown tile worker message: ${String(type)}` })
}

// Answer messages only inside a real worker: importing this on a page or under a test leaves onmessage alone.
const WorkerScope = globalThis.WorkerGlobalScope
if (typeof WorkerScope === 'function' && globalThis instanceof WorkerScope) {
  globalThis.onmessage = ({ data }) => {
    handleTileWorkerMessage(data, (message, transfer) => globalThis.postMessage(message, transfer)).catch((error) => {
      globalThis.postMessage({ type: 'error', id: data?.id, error: error?.message ?? String(error) })
    })
  }
}

// `new Worker(new URL(…, import.meta.url))` as written is how Vite finds and bundles a worker;
// `Worker` here is whichever constructor the pool was given.
const spawnTileWorker = (Worker) => new Worker(new URL('./tileWorker.js', import.meta.url), { type: 'module' })

const abortError = (signal) => signal?.reason ?? new DOMException('The tile decode was aborted', 'AbortError')

/** Bytes to post: the caller's own buffer when it may be given up whole, else a copy (theirs stays usable). */
function postable(input, transfer) {
  if (transfer && isArrayBuffer(input)) return input
  const bytes = bytesOf(input)
  if (transfer && isArrayBuffer(bytes.buffer) && bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength) return bytes.buffer
  return bytes.slice().buffer
}

const absolute = (url) => {
  try {
    return globalThis.location?.href ? new URL(url, globalThis.location.href).href : String(url)
  } catch {
    return String(url)
  }
}

/**
 * Decode tiles on `concurrency` workers, or on the main thread where workers
 * cannot be had (no Worker, or one throws on construction, unless
 * `fallbackOnError` is false). `WorkerCtor` given as undefined means no workers.
 * A worker that errors is let go and its tiles decoded on the main thread.
 */
export function createTileWorkerPool(options = {}) {
  const { concurrency = 2, workerFactory = null, fallbackOnError = true } = options
  const WorkerCtor = 'WorkerCtor' in options ? options.WorkerCtor : globalThis.Worker
  const count = Math.max(1, Math.floor(Number(concurrency)) || 1)
  const slots = []
  // jobs on a worker, by id; and every job not yet settled, worker or main thread
  const jobs = new Map()
  const live = new Set()
  const stats = { pending: 0, completed: 0, cancelled: 0, failed: 0, bytesIn: 0, bytesOut: 0, ratioSum: 0 }
  let mode = 'fallback'
  let fallbackReason = null
  let nextId = 1
  let cursor = 0
  let disposed = false

  const factory = typeof workerFactory === 'function'
    ? workerFactory
    : typeof WorkerCtor === 'function' ? () => spawnTileWorker(WorkerCtor) : null

  function listen(worker, type, handler) {
    if (typeof worker.addEventListener === 'function') worker.addEventListener(type, handler)
    else worker[`on${type}`] = handler
  }

  if (factory) {
    try {
      for (let i = 0; i < count; i++) {
        const slot = { worker: factory(i), busy: 0, index: i }
        slots.push(slot)
        listen(slot.worker, 'message', (event) => onWorkerMessage(slot, event.data))
        listen(slot.worker, 'error', (event) => onWorkerError(slot, event))
      }
      mode = 'worker'
    } catch (error) {
      for (const slot of slots.splice(0)) slot.worker.terminate?.()
      if (fallbackOnError === false) throw error
      fallbackReason = `Tile worker could not start: ${error?.message ?? String(error)}`
    }
  } else {
    fallbackReason = 'No Worker in this context'
  }

  function settle(job, outcome, value) {
    if (job.settled) return
    job.settled = true
    live.delete(job)
    stats.pending--
    job.signal?.removeEventListener('abort', job.onAbort)
    if (outcome === 'resolve') {
      const { header } = value
      stats.completed++
      stats.bytesIn += header.fileBytes
      stats.bytesOut += header.rawBytes
      stats.ratioSum += header.compressionRatio
      job.resolve(value)
    } else {
      if (outcome === 'cancel') stats.cancelled++
      else stats.failed++
      job.reject(value)
    }
  }

  function newJob(signal, meta) {
    let resolve, reject
    const promise = new Promise((res, rej) => { resolve = res; reject = rej })
    const job = { id: nextId++, promise, resolve, reject, signal, meta, settled: false, slot: null, onAbort: null, fallback: null }
    live.add(job)
    stats.pending++
    return job
  }

  // the main thread's own decode: the same parser, the same result
  async function decodeHere(job, input, url, fetchFn) {
    try {
      let bytes = input
      if (bytes == null) {
        const response = await fetchFn(url, { signal: job.signal })
        if (!response.ok) throw new Error(`${url}: ${response.status}`)
        bytes = await response.arrayBuffer()
      }
      job.signal?.throwIfAborted()
      if (job.settled) return
      const { tile, header } = await decodeT3TileBuffer(bytes)
      job.signal?.throwIfAborted()
      settle(job, 'resolve', { tile, header, meta: job.meta, mode: 'fallback' })
    } catch (error) {
      if (job.signal?.aborted) settle(job, 'cancel', abortError(job.signal))
      else settle(job, 'reject', error)
    }
  }

  function pick() {
    let best = null
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[(cursor + i) % slots.length]
      if (!best || slot.busy < best.busy) best = slot
    }
    cursor = (slots.indexOf(best) + 1) % slots.length
    return best
  }

  function dispatch(job, message, transfer, fallback) {
    const slot = pick()
    job.slot = slot
    job.fallback = fallback
    slot.busy++
    jobs.set(job.id, job)
    try {
      slot.worker.postMessage({ type: 'decode', id: job.id, ...message }, transfer)
    } catch (error) {
      slot.busy--
      jobs.delete(job.id)
      settle(job, 'reject', error)
    }
  }

  function onWorkerMessage(slot, data) {
    const job = jobs.get(data?.id)
    if (!job || job.slot !== slot || !['result', 'error', 'cancelled'].includes(data.type)) return
    jobs.delete(job.id)
    slot.busy = Math.max(0, slot.busy - 1)
    if (data.type === 'result') settle(job, 'resolve', { tile: data.tile, header: data.header, meta: job.meta, mode: 'worker' })
    else if (data.type === 'error') settle(job, 'reject', new Error(data.error))
    else settle(job, 'cancel', abortError(job.signal))
  }

  // a worker that fails (its script would not load, say) is let go; its tiles are decoded here
  function onWorkerError(slot, event) {
    event?.preventDefault?.()
    const at = slots.indexOf(slot)
    if (at < 0) return
    slots.splice(at, 1)
    slot.worker.terminate?.()
    cursor = 0
    const reason = event?.message ?? event?.error?.message ?? 'Tile worker failed'
    if (!slots.length) {
      mode = 'fallback'
      fallbackReason = `Tile worker failed: ${reason}`
    }
    for (const job of [...jobs.values()]) {
      if (job.slot !== slot) continue
      jobs.delete(job.id)
      if (job.settled) continue
      if (fallbackOnError === false) settle(job, 'reject', new Error(reason))
      else job.fallback()
    }
  }

  function start(signal, meta, run) {
    const job = newJob(signal, meta)
    if (disposed) settle(job, 'reject', new Error('Tile worker pool disposed'))
    else if (signal?.aborted) settle(job, 'cancel', abortError(signal))
    else {
      if (signal) {
        job.onAbort = () => {
          try {
            if (job.slot && jobs.has(job.id)) job.slot.worker.postMessage({ type: 'cancel', id: job.id })
          } finally {
            settle(job, 'cancel', abortError(signal))
          }
        }
        signal.addEventListener('abort', job.onAbort, { once: true })
      }
      run(job)
    }
    return job.promise
  }

  const lost = (job) => () => settle(job, 'reject', new Error('Tile worker failed with a transferred buffer'))

  /** Decode a tile's bytes. The caller's buffer is copied for the worker unless `transfer` gives it up. */
  function decode(input, { signal, meta, transfer = false } = {}) {
    return start(signal, meta, (job) => {
      if (mode !== 'worker') return decodeHere(job, input)
      let buffer
      try {
        buffer = postable(input, transfer)
      } catch (error) {
        return settle(job, 'reject', error)
      }
      // the caller's bytes are still here unless given up, should the worker fail before answering
      dispatch(job, { buffer }, [buffer], transfer ? lost(job) : () => decodeHere(job, input))
    })
  }

  /** Fetch a tile and decode it: in the worker with the global fetch, else fetched here and handed over. */
  function fetchAndDecode(url, { signal, fetchFn = globalThis.fetch, meta } = {}) {
    return start(signal, meta, async (job) => {
      if (typeof fetchFn !== 'function') return settle(job, 'reject', new Error('No fetch to read a tile url with'))
      if (mode === 'worker' && fetchFn === globalThis.fetch) {
        return dispatch(job, { url: absolute(url) }, [], () => decodeHere(job, null, url, fetchFn))
      }
      if (mode !== 'worker') return decodeHere(job, null, url, fetchFn)
      try {
        const response = await fetchFn(url, { signal })
        if (!response.ok) throw new Error(`${url}: ${response.status}`)
        const buffer = postable(await response.arrayBuffer(), true)
        if (job.settled) return undefined
        if (disposed || mode !== 'worker') return decodeHere(job, buffer)
        dispatch(job, { buffer }, [buffer], lost(job))
      } catch (error) {
        if (signal?.aborted) settle(job, 'cancel', abortError(signal))
        else settle(job, 'reject', error)
      }
      return undefined
    })
  }

  function getStats() {
    return {
      mode, workerCount: slots.length, pending: stats.pending, completed: stats.completed, cancelled: stats.cancelled, failed: stats.failed,
      bytesIn: stats.bytesIn, bytesOut: stats.bytesOut, meanCompressionRatio: stats.completed ? stats.ratioSum / stats.completed : 0,
      busy: slots.map((slot) => slot.busy), fallbackReason,
    }
  }

  /** Let every worker go and reject what is still pending. */
  function dispose() {
    if (disposed) return
    disposed = true
    for (const slot of slots.splice(0)) slot.worker.terminate?.()
    jobs.clear()
    const error = new Error('Tile worker pool disposed')
    for (const job of [...live]) settle(job, 'reject', error)
  }

  return {
    get mode() { return mode },
    get workerCount() { return slots.length },
    get fallbackReason() { return fallbackReason },
    decode,
    fetchAndDecode,
    getStats,
    dispose,
  }
}
