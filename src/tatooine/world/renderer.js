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
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  return { renderer, webgpu }
}

/**
 * The frame's measures: fps over the last second of frames, and the GPU's milliseconds per frame
 * from its timestamps (WebGPU only; null elsewhere), averaged over the frames since the last read.
 */
export function createMeter(renderer, webgpu) {
  const times = []
  let gpuMs = null, pending = false, since = 0
  return {
    frame(now) {
      times.push(now)
      while (times.length > 1 && now - times[0] > 1000) times.shift()
      since++
      if (!webgpu || pending || since < 10) return
      pending = true
      const n = since
      since = 0
      Promise.all([renderer.resolveTimestampsAsync('render'), renderer.resolveTimestampsAsync('compute')])
        .then(([r, c]) => {
          if (Number.isFinite(r)) gpuMs = (r + (Number.isFinite(c) ? c : 0)) / n
        })
        .catch(() => {})
        .finally(() => (pending = false))
    },
    get fps() {
      return times.length > 1 ? ((times.length - 1) * 1000) / (times[times.length - 1] - times[0]) : 0
    },
    get gpuMs() {
      return gpuMs
    },
  }
}
