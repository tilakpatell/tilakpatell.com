// The node renderer for Tatooine: three's WebGPURenderer, on WebGPU where the
// device has it (a reversed 32-bit depth, the GPU's timestamps) and on its own
// WebGL 2 backend where not. Its frame time and rate, measured, for a proof.

import * as THREE from 'three'
import { WebGPURenderer } from 'three/webgpu'

async function hasWebGPU() {
  if (typeof navigator === 'undefined' || !navigator.gpu) return false
  return Boolean(await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }).catch(() => null))
}

/** { renderer, webgpu }: the renderer initialised on the best backend the device has. */
export async function createRenderer(canvas, { forceWebGL = false } = {}) {
  const webgpu = !forceWebGL && (await hasWebGPU())
  // the ground reads more textures a pass than WebGPU's default 16, and keeps its tiles in one array of more than 256 layers
  const adapter = webgpu ? await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }).catch(() => null) : null
  const requiredLimits = {}
  for (const name of ['maxSampledTexturesPerShaderStage', 'maxTextureArrayLayers', 'maxSamplersPerShaderStage']) {
    if (adapter?.limits?.[name]) requiredLimits[name] = adapter.limits[name]
  }
  const renderer = new WebGPURenderer({
    requiredLimits,
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
    forceWebGL: !webgpu,
    reversedDepthBuffer: webgpu,
    // without the reversed float depth, 0.1 m to 300 km needs a logarithmic one
    logarithmicDepthBuffer: !webgpu,
    trackTimestamp: webgpu,
  })
  await renderer.init()
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  // the film (filmNode.js) is the only tone map
  renderer.toneMapping = THREE.NoToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  return { renderer, webgpu }
}

/** The median of a list of numbers, or null for none. Pure. */
export function median(list) {
  if (!list.length) return null
  const s = list.slice().sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/**
 * The frame's measures, each the median over the last 60 frames: fps and the frame interval
 * from the page's clock, and the GPU's milliseconds for one whole frame (every render and
 * compute pass: the shadow cascades, the scene, GTAO, TRAA, the film) from its timestamps,
 * WebGPU only. three's pool gives the last whole frame's passes summed at each read, and
 * holds 128 passes, so it is read every other frame.
 */
export function createMeter(renderer, webgpu) {
  const times = [], gpu = []
  let pending = false, since = 0
  const keep = (list, v) => {
    list.push(v)
    if (list.length > 60) list.shift()
  }
  return {
    frame(now) {
      keep(times, now)
      since++
      if (!webgpu || pending || since < 2) return
      pending = true
      since = 0
      Promise.all([renderer.resolveTimestampsAsync('render'), renderer.resolveTimestampsAsync('compute')])
        .then(([r, c]) => {
          if (Number.isFinite(r) && r > 0) keep(gpu, r + (Number.isFinite(c) ? c : 0))
        })
        .catch(() => {})
        .finally(() => (pending = false))
    },
    /** Milliseconds between frames on the page's clock. */
    get frameMs() {
      return median(times.slice(1).map((t, i) => t - times[i]))
    },
    get fps() {
      const ms = this.frameMs
      return ms ? 1000 / ms : 0
    },
    get gpuMs() {
      return median(gpu)
    },
    /** For a proof: the last read frame's passes in the order drawn, 'r' render or 'c' compute, with their milliseconds. */
    get passes() {
      const out = []
      for (const type of ['render', 'compute']) {
        const pool = renderer.backend?.timestampQueryPool?.[type]
        if (!pool?.timestamps) continue
        const last = Math.max(...(pool.frames ?? [0]))
        for (const [uid, ms] of pool.timestamps) {
          const m = uid.match(/^(r|c):(\d+):(.*):f(\d+)$/)
          if (m && Number(m[4]) === last) out.push({ kind: m[1], call: Number(m[2]), context: m[3], ms: Math.round(ms * 1000) / 1000 })
        }
      }
      return out.sort((a, b) => (a.kind === b.kind ? a.call - b.call : a.kind === 'r' ? -1 : 1))
    },
  }
}
