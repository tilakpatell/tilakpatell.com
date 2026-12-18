import { bytes, json, part, url } from '../port/source.js'
import { planetSource } from './planetTiles.js'

export async function planetStream() {
  const row = await part('planet')
  const meta = await json('planet', 'meta.json')
  if (!row.coverage) return planetSource({ meta, fetchBytes: (file) => bytes('planet', file).catch(() => null) })
  const coverage = await json('planet', row.coverage)
  const base = new URL(await url('planet', ''), globalThis.location.href).href
  const worker = new Worker(new URL('./planetWorker.js', import.meta.url), { type: 'module' })
  const jobs = new Map()
  let serial = 0, stopped = null
  function stop(error) {
    stopped = error
    worker.terminate()
    for (const job of jobs.values()) job.reject(error)
    jobs.clear()
  }
  worker.onerror = (event) => stop(new Error(event.message))
  worker.onmessage = ({ data }) => {
    const job = jobs.get(data.id)
    jobs.delete(data.id)
    if (data.error) job.reject(new Error(data.error))
    else job.resolve(data.tile)
  }
  worker.postMessage({ meta, coverage, base })
  return {
    surfaces: true,
    tile(rect) {
      if (stopped) return Promise.reject(stopped)
      return new Promise((resolve, reject) => {
        const id = ++serial
        jobs.set(id, { resolve, reject })
        worker.postMessage({ id, rect })
      })
    },
    dispose: () => stop(new Error('Planet stream closed')),
  }
}
