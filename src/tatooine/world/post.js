// The post chain on the node renderer: the scene pass (single-sampled, its
// normals and velocity beside it), reversed-Z-native half-res bilateral GTAO
// with Jimenez multi-bounce luminance compensation, #3495 screen-space contact
// shadows (8-tap reversed-Z safe), physically bounded crepuscular volumetric
// light shafts (Henyey-Greenstein g = 0.72), TRAA on WebGPU, and the Houdini
// camera (filmNode.js). On the WebGL 2 fallback neither TRAA nor GTAO runs,
// so the scene pass takes four MSAA samples there instead.

import { Vector3 } from 'three'
import { RenderPipeline } from 'three/webgpu'
import {
  clamp,
  float,
  mix,
  mrt,
  normalView,
  output,
  packNormalToRGB,
  pass,
  sample,
  screenSize,
  screenUV,
  sin,
  smoothstep,
  step,
  time,
  uniform,
  unpackRGBToNormal,
  vec2,
  vec3,
  vec4,
  velocity,
} from 'three/tsl'
import { traa } from 'three/addons/tsl/display/TRAANode.js'
import { createGtaoNode, gtaoTierFor } from '../../astra/light/gtaoNode.js'
import { attachContactShadows } from '../../astra/light/shadowRig.js'
import { createVolumetricShaftsNode, shaftsTierFor } from '../../astra/light/volumetricShaftsNode.js'
import { createFilm } from './filmNode.js'

/** GTAO reach, strength, and per-quality resolution scale (full-res 1.0 on RTX 5090 Ultra, scaled down cleanly). */
export const AO = Object.freeze({ radius: 1.5, strength: 0.85, scale: { ultra: 1.0, high: 0.5, mid: 0.35 } })
/** Contact-shadow reach and strength (grounds boots, rocks, and props against coarse CSM texels). */
export const CONTACT_SHADOW = Object.freeze({ strength: 0.78, maxDistance: 0.65, thickness: 0.08 })
/** Bounded crepuscular volumetric light shafts (warm Geonosis/Tatooine Mie forward scattering). */
export const SHAFTS = Object.freeze({ maxContribution: 0.1, baseIntensity: 0.18, scatteringG: 0.76 })

export function createPost(renderer, scene, camera, { temporal, film: filmOn = true, quality = 'high' }) {
  const pipeline = new RenderPipeline(renderer)
  // the heat shimmer's strength, 0 to 1, the light's to set (pixels of refraction at most: 1.2)
  const shimmer = uniform(0)
  const scenePass = pass(scene, camera, { samples: temporal ? 0 : 4 })
  const reversedZ = renderer.reversedDepthBuffer === true
  const sunDir = new Vector3(0.4, 0.7, 0.3).normalize()
  let trackedSun = null
  const findSun = () => {
    if (trackedSun?.parent) return trackedSun
    trackedSun = null
    scene?.traverse?.((obj) => {
      if (!trackedSun && obj.isDirectionalLight) trackedSun = obj
    })
    return trackedSun
  }

  let color = scenePass.getTextureNode('output')
  let resolve = null
  let gtao = null
  let contactNode = null
  let shafts = null
  let manualSun = false
  const aoTier = temporal ? gtaoTierFor(quality, { webgpu: true }) : gtaoTierFor('off')
  const aoScale = temporal ? AO.scale[quality] : undefined

  if (temporal) {
    scenePass.setMRT(mrt({ output, normal: packNormalToRGB(normalView), velocity }))
    const rawDepth = scenePass.getTextureNode('depth')
    const packedNormals = scenePass.getTextureNode('normal')
    const sampledNormals = sample((coord) => unpackRGBToNormal(packedNormals.sample(coord)))
    const viewNormal = unpackRGBToNormal(packedNormals.sample(screenUV).rgb)

    if (reversedZ) {
      // heat shimmer over sun-baked ground: far land (reversed depth under 0.002, past
      // about 50 m) seen through a few pixels of moving refraction, never the sky (depth 0)
      const d = rawDepth.r
      const far = smoothstep(0.002, 0.0003, d).mul(step(1e-7, d))
      const p = screenUV.mul(vec2(90, 260))
      const t = time.mul(3)
      const wobble = vec2(sin(p.y.add(t.mul(1.3)).add(sin(p.x.mul(0.7).add(t)))), sin(p.y.mul(1.7).sub(t.mul(1.1))))
      const off = wobble.mul(shimmer.mul(far).mul(1.2)).div(screenSize)
      color = scenePass.getTextureNode('output').sample(screenUV.add(off))
    }

    if (aoScale && aoTier.enabled) {
      gtao = createGtaoNode({
        depthNode: rawDepth,
        normalNode: sampledNormals,
        camera,
        quality,
        reversedZ,
        radius: AO.radius,
        strength: AO.strength,
        resolutionScale: aoScale,
      })
      color = gtao.apply(color)
    }

    if (quality !== 'low') {
      contactNode = attachContactShadows({
        depthNode: rawDepth,
        normalNode: viewNormal,
        lightDir: sunDir,
        camera,
        domain: 'surface',
        quality: quality === 'ultra' ? 'ultra' : 'mid',
        reversedZ,
        maxDistance: CONTACT_SHADOW.maxDistance,
        thickness: CONTACT_SHADOW.thickness,
      })
      // Fade contact shadows smoothly into the distance so flat grazing desert planes stay band-free.
      const nearMask = reversedZ ? smoothstep(0.004, 0.025, rawDepth.r) : smoothstep(0.996, 0.975, rawDepth.r)
      const contactFactor = mix(float(1), clamp(contactNode, 0, 1), float(CONTACT_SHADOW.strength).mul(nearMask))
      color = vec4(color.rgb.mul(vec3(contactFactor)), color.a)
    }

    const shaftTier = shaftsTierFor(quality)
    if (shaftTier.enabled && quality !== 'low') {
      shafts = createVolumetricShaftsNode({
        depthNode: rawDepth,
        camera,
        sunDir,
        quality: quality === 'ultra' ? 'high' : 'mid',
        reversedZ,
        intensity: SHAFTS.baseIntensity,
        scatteringG: SHAFTS.scatteringG,
        maxContribution: SHAFTS.maxContribution,
      })
      color = shafts.apply(color)
    }

    // TRAA reads the reversed buffer as it is
    resolve = traa(color, rawDepth, scenePass.getTextureNode('velocity'), camera)
    color = resolve
  }

  const syncSun = () => {
    if (manualSun) return
    const sun = findSun()
    if (!sun) return
    sunDir.subVectors(sun.position, sun.target.position)
    if (sunDir.lengthSq() > 1e-10) sunDir.normalize()
    if (shafts) {
      // Boost shafts gently near binary sunset/sunrise horizon; keep high noon subtle and crisp.
      const lowSun = Math.max(0, Math.min(1, 1 - sunDir.y / 0.45))
      const duskGain = 0.2 + 0.8 * lowSun * lowSun
      shafts.setSun({
        dir: sunDir,
        color: sun.color,
        intensity: SHAFTS.baseIntensity * duskGain * (sunDir.y > -0.05 ? 1 : 0),
      })
    }
  }

  const film = createFilm()
  // (a proof may look at the exposed scene through three's own sRGB output instead: ?film=off)
  pipeline.outputNode = filmOn ? film.node(color) : color
  pipeline.outputColorTransform = !filmOn

  return {
    pipeline,
    film,
    scenePass,
    gtao,
    contactShadow: Boolean(contactNode),
    shafts,
    temporal: Boolean(resolve),
    ao: Boolean(gtao),
    shimmer,
    setSunDir(dir, colorIn = null) {
      manualSun = Boolean(dir)
      if (!dir) return
      if (Array.isArray(dir)) sunDir.set(dir[0], dir[1], dir[2]).normalize()
      else sunDir.copy(dir).normalize()
      if (shafts) shafts.setSun({ dir: sunDir, color: colorIn })
    },
    render() {
      syncSun()
      return pipeline.render()
    },
    /** After a cut (a proof's jump), the history is not this view's. */
    resetHistory: () => resolve?.resetHistory?.(),
    dispose() {
      resolve?.dispose?.()
      shafts?.dispose?.()
      gtao?.dispose?.()
      scenePass.dispose()
      pipeline.dispose()
    },
  }
}
