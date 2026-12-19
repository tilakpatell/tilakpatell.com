// Animated desert dust devils in pure WebGPU TSL (+0 raw GLSL): up to 10
// twisting vortex funnels on RTX 5090 Ultra rendered via ONE single InstancedMesh
// of 3D noisy volumetric dust-cloud segments (`SphereGeometry` + `attribute('aAlpha')`
// + `normalView.z.abs()` + multi-octave `mx_noise_float`). Instant WGSL compile,
// zero shader hangs, grounded swirling basal skirts, helical ascending columns,
// and warm sunlit ochre/amber depth contrast.

import * as THREE from 'three'
import {
  Color,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshBasicNodeMaterial,
  SphereGeometry,
  Vector3,
} from 'three/webgpu'
import {
  abs,
  attribute,
  clamp,
  float,
  mix,
  mx_noise_float,
  normalView,
  positionLocal,
  positionWorld,
  pow,
  smoothstep,
  time,
  uniform,
  vec3,
} from 'three/tsl'
import { ORIGIN } from '../world/origin.js'

/** How many devils can be drawn at once (RTX 5090 Ultra max-out). */
export const MAX_DEVILS = 10

/** Centralized RTX 5090 Ultra knobs for dust devils. */
export const DEVIL_ULTRA = Object.freeze({
  maxDevils: MAX_DEVILS,
  segmentsPerDevil: 36,
})

/** How much of a devil a local 10 m wind leaves standing, 0..1. */
export const devilShear = (u10) => Math.max(0, Math.min(1, 1 - (u10 - 3) / 7))

/**
 * Pool of pure-TSL volumetric dust devils (single InstancedMesh / single WGSL shader).
 * Keeps `(scene, aerial, quality)` compatibility while supporting WebGPU TSL lighting.
 */
export function createDevils(scene, aerial = null, quality = 'ultra') {
  void aerial
  const maxD = quality === 'low' ? 4 : MAX_DEVILS
  const segs = quality === 'low' ? 20 : DEVIL_ULTRA.segmentsPerDevil
  const total = maxD * segs

  const geometry = new SphereGeometry(1, 10, 8)
  const aAlpha = new Float32Array(total)
  const alphaAttr = new InstancedBufferAttribute(aAlpha, 1)
  geometry.setAttribute('aAlpha', alphaAttr)

  const uSunDir = uniform(new Vector3(0.4, 0.6, 0.3).normalize())
  const uLitColor = uniform(new Color(0.56, 0.36, 0.19))
  const uShadowColor = uniform(new Color(0.24, 0.13, 0.06))

  const P = positionWorld.add(ORIGIN)
  const swirlP = vec3(P.x.mul(0.065), P.y.mul(0.045).sub(time.mul(0.65)), P.z.mul(0.065))
  const n1 = mx_noise_float(swirlP).mul(0.5).add(0.5)
  const n2 = mx_noise_float(swirlP.mul(2.6).add(vec3(9.3, 4.1, 17.7))).mul(0.5).add(0.5)
  const wisp = smoothstep(0.16, 0.78, n1.mul(0.64).add(n2.mul(0.36)))
  const softEdge = pow(abs(normalView.z), 1.9)
  const sunSide = clamp(positionLocal.x.mul(uSunDir.x).add(positionLocal.y.mul(uSunDir.y)).add(positionLocal.z.mul(uSunDir.z)).mul(0.55).add(0.5), 0.15, 1.0)
  const dustCol = mix(uShadowColor, uLitColor, clamp(sunSide.mul(0.75).add(n1.mul(0.25)), 0, 1))

  const material = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
  })
  material.colorNode = dustCol.mul(float(0.82).add(n2.mul(0.34)))
  material.opacityNode = clamp(attribute('aAlpha', 'float').mul(softEdge).mul(wisp), 0, 0.76)
  material.name = 'tatooine_dust_devils_tsl'

  const mesh = new InstancedMesh(geometry, material, total)
  mesh.name = 'tatooine-dust-devils'
  mesh.visible = false
  mesh.frustumCulled = false
  mesh.renderOrder = 9
  scene.add(mesh)

  const dummy = new THREE.Object3D()

  function setLight({ suns = [] } = {}) {
    const s0 = suns[0]
    const elevY = s0?.direction ? s0.direction[1] : 0.45
    if (s0?.direction) uSunDir.value.fromArray(s0.direction)
    const nightAmt = THREE.MathUtils.smoothstep(0.10 - elevY, 0, 0.22)
    const sunsetAmt = THREE.MathUtils.smoothstep(0.35 - elevY, 0, 0.30) * (1 - nightAmt)
    uLitColor.value.setRGB(
      THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.56, 0.62, sunsetAmt), 0.05, nightAmt),
      THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.38, 0.29, sunsetAmt), 0.06, nightAmt),
      THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.22, 0.12, sunsetAmt), 0.09, nightAmt),
    )
    uShadowColor.value.setRGB(
      THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.24, 0.22, sunsetAmt), 0.02, nightAmt),
      THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.14, 0.10, sunsetAmt), 0.025, nightAmt),
      THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.07, 0.04, sunsetAmt), 0.04, nightAmt),
    )
  }

  return {
    mesh,
    setLight,
    update(list, tSeconds, groundHeight = () => 0, windAt = null) {
      let any = false
      const t = tSeconds % 3600
      for (let dIdx = 0; dIdx < maxD; dIdx++) {
        const d = list[dIdx]
        const shear = windAt && d ? devilShear(windAt(d.x, 10, d.z).u10 ?? 0) : 1
        const str = d ? d.strength * shear : 0
        const active = Boolean(d && str > 0.01)
        const base = dIdx * segs
        if (!active) {
          for (let s = 0; s < segs; s++) {
            aAlpha[base + s] = 0
            dummy.position.set(0, -9999, 0)
            dummy.scale.set(0.0001, 0.0001, 0.0001)
            dummy.updateMatrix()
            mesh.setMatrixAt(base + s, dummy.matrix)
          }
          continue
        }
        any = true
        const gy = groundHeight(d.x, d.z)
        for (let s = 0; s < segs; s++) {
          const u = s / (segs - 1)
          const y = u * d.height
          // Basal sand skirt flares wide near ground; column pinches then widens upward into frayed funnel
          const skirtFlare = Math.exp(-u * 10) * 1.65
          const funnelR = d.radius * (0.75 + Math.pow(u, 1.25) * 2.4 + skirtFlare)
          const helixAngle = d.spin * (t * 2.8 + u * 16.0) + dIdx * 2.1
          const wobble = funnelR * (0.36 + u * 0.25)
          const leanX = y * 0.08
          const px = d.x + leanX + Math.cos(helixAngle) * wobble
          const pz = d.z + Math.sin(helixAngle) * wobble
          const py = gy + y + funnelR * 0.25

          const segR = funnelR * (0.95 + 0.35 * Math.sin(u * 14 + t * 2))
          const segH = (d.height / segs) * (1.85 + u * 1.4)
          dummy.position.set(px, py, pz)
          dummy.rotation.set(0, -helixAngle, 0)
          dummy.scale.set(segR, Math.max(segR * 0.65, segH), segR * 1.15)
          dummy.updateMatrix()
          mesh.setMatrixAt(base + s, dummy.matrix)
          const heightFade = Math.sin(Math.min(1, u * 1.15 + 0.08) * Math.PI) * Math.pow(1 - u, 0.45)
          aAlpha[base + s] = Math.min(0.82, str * (0.28 + 0.56 * heightFade + skirtFlare * 0.2))
        }
      }
      mesh.visible = any
      if (any) {
        mesh.instanceMatrix.needsUpdate = true
        alphaAttr.needsUpdate = true
      }
    },
    dispose() {
      scene.remove(mesh)
      geometry.dispose()
      material.dispose()
    },
  }
}
