// The post chain on the node renderer: the scene pass (single-sampled, its
// normals and velocity beside it), GTAO where things meet (WebGPU, all but
// Low), TRAA where the device runs WebGPU, the Houdini camera (filmNode.js),
// and the output, already display-encoded so the pipeline's own transform is
// off. On the WebGL 2 fallback neither TRAA nor GTAO runs (the stack page's
// CANNOT), so the scene pass takes four samples there instead.

import { FloatType, RenderPipeline } from 'three/webgpu'
import { unpackRGBToNormal, packNormalToRGB, float, mix, mrt, normalView, output, pass, rtt, sample, screenSize, screenUV, sin, smoothstep, step, time, uniform, vec2, vec4, velocity } from 'three/tsl'
import { traa } from 'three/addons/tsl/display/TRAANode.js'
import { ao as gtao } from 'three/addons/tsl/display/GTAONode.js'
import { createFilm } from './filmNode.js'

/** GTAO's reach and strength: metres round a pixel, and how much of its darkening is kept. */
export const AO = Object.freeze({ radius: 1.5, strength: 0.85, scale: { ultra: 1, high: 0.75, mid: 0.5 } })

export function createPost(renderer, scene, camera, { temporal, film: filmOn = true, quality = 'high' }) {
  const pipeline = new RenderPipeline(renderer)
  // the heat shimmer's strength, 0 to 1, the light's to set (pixels of refraction at most: 1.2)
  const shimmer = uniform(0)
  const scenePass = pass(scene, camera, { samples: temporal ? 0 : 4 })
  let color = scenePass.getTextureNode('output')
  let resolve = null
  let occlusion = null
  const aoScale = temporal ? AO.scale[quality] : undefined
  if (temporal) {
    scenePass.setMRT(mrt({ output, normal: packNormalToRGB(normalView), velocity }))
    const rawDepth = scenePass.getTextureNode('depth')
    if (renderer.reversedDepthBuffer) {
      // heat shimmer over sun-baked ground: the far land (reversed depth under 0.002, past
      // about 50 m) seen through a few pixels of moving refraction, never the sky (depth 0)
      const d = rawDepth.r
      const far = smoothstep(0.002, 0.0003, d).mul(step(1e-7, d))
      const p = screenUV.mul(vec2(90, 260))
      const t = time.mul(3)
      const wobble = vec2(sin(p.y.add(t.mul(1.3)).add(sin(p.x.mul(0.7).add(t)))), sin(p.y.mul(1.7).sub(t.mul(1.1))))
      const off = wobble.mul(shimmer.mul(far).mul(1.2)).div(screenSize)
      color = scenePass.getTextureNode('output').sample(screenUV.add(off))
    }
    if (aoScale) {
      // GTAO reads depth 1 as the sky: under the reversed buffer it is given the complement, at full float (the stack page)
      const depth = renderer.reversedDepthBuffer ? rtt(vec4(float(1).sub(rawDepth.r)), null, null, { type: FloatType }) : rawDepth
      const normals = scenePass.getTextureNode('normal')
      occlusion = gtao(depth, sample((uv) => unpackRGBToNormal(normals.sample(uv))), camera)
      occlusion.resolutionScale = aoScale
      occlusion.radius.value = AO.radius
      color = vec4(color.rgb.mul(mix(float(1), occlusion.getTextureNode().r, AO.strength)), color.a)
    }
    // TRAA reads the reversed buffer as it is
    resolve = traa(color, rawDepth, scenePass.getTextureNode('velocity'), camera)
    color = resolve
  }
  const film = createFilm()
  // (a proof may look at the exposed scene through three's own sRGB output instead: ?film=off)
  pipeline.outputNode = filmOn ? film.node(color) : color
  pipeline.outputColorTransform = !filmOn
  return {
    pipeline,
    film,
    scenePass,
    temporal: Boolean(resolve),
    ao: Boolean(occlusion),
    shimmer,
    render: () => pipeline.render(),
    /** After a cut (a proof's jump), the history is not this view's. */
    resetHistory: () => resolve?.resetHistory?.(),
    dispose() {
      resolve?.dispose?.()
      occlusion?.dispose?.()
      scenePass.dispose()
      pipeline.dispose()
    },
  }
}
