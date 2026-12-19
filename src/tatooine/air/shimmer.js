// Heat shimmer in pure WebGPU TSL (+0 raw GLSL): the superheated air layer
// over sun-baked desert sand and behind repulsorlift turbines refracts distant
// terrain and horizon silhouettes. Works directly inside three/webgpu node
// post-processing chains and exports pure strength math for world/post.js.

import { Vector2 } from 'three/webgpu'
import {
  Fn,
  mx_noise_float,
  screenSize,
  screenUV,
  smoothstep,
  step,
  time,
  uniform,
  vec2,
  vec3,
} from 'three/tsl'

/** Centralized RTX 5090 Ultra knobs for desert heat shimmer. */
export const SHIMMER_ULTRA = Object.freeze({
  maxPixelBend: 1.8,
  riseSpeed: 3.6,
  windDrift: 1.8,
  reversedNearCut: 0.0022,
  reversedFarFull: 0.00028,
})

/**
 * Combine desert ground shimmer (air/heat.js) with optional hover-speeder
 * exhaust heat contribution, clamped smoothly to [0, 1.4]. Pure.
 */
export function combineShimmer(groundShimmer = 0, speederHeat = 0, storm = 0) {
  const clearAir = Math.max(0, 1 - storm * 1.4)
  return Math.min(1.4, Math.max(0, groundShimmer * clearAir + speederHeat * 0.25))
}

/**
 * Build a pure-TSL screen-space heat shimmer node for reversed-Z WebGPU post chains.
 * Never pulls sky pixels (depth == 0) onto foreground geometry.
 */
export function createHeatShimmerNode(colorTexNode, depthNode, { strength = uniform(0), wind = uniform(new Vector2(1, 0)) } = {}) {
  const node = Fn(() => {
    const d = depthNode.r
    const far = smoothstep(SHIMMER_ULTRA.reversedNearCut, SHIMMER_ULTRA.reversedFarFull, d).mul(step(1e-7, d))
    const px = screenUV.mul(screenSize)
    const p = vec3(
      px.x.div(11.0).add(wind.x.mul(time).mul(SHIMMER_ULTRA.windDrift)),
      px.y.div(3.4).sub(time.mul(SHIMMER_ULTRA.riseSpeed)),
      time.mul(0.85),
    )
    const bend = vec2(
      mx_noise_float(p),
      mx_noise_float(p.add(vec3(19.7, 7.3, 4.1))),
    )
    const off = bend.mul(strength).mul(far).mul(SHIMMER_ULTRA.maxPixelBend).div(screenSize)
    return colorTexNode.sample(screenUV.add(off))
  })()

  return { node, strength, wind }
}
