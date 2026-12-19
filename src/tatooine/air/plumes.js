// Blowing dune crest sand streamers in pure WebGPU TSL (+0 raw GLSL):
// when wind crosses the saltation threshold, grains shear off sharp dune
// brinks (crests.js) and stream downwind and upward in glowing backlit
// filaments. Raymarched inside a camera-relative volume anchored to ORIGIN.

import * as THREE from 'three'
import {
  BackSide,
  BoxGeometry,
  Mesh,
  MeshBasicNodeMaterial,
  Vector2,
  Vector3,
} from 'three/webgpu'
import {
  Break,
  cameraPosition,
  clamp,
  dot,
  exp,
  float,
  Fn,
  If,
  length,
  Loop,
  max,
  min,
  mix,
  mx_noise_float,
  normalize,
  positionWorld,
  pow,
  smoothstep,
  texture,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import { ORIGIN } from '../world/origin.js'

/** Centralized RTX 5090 Ultra knobs for blowing dune-crest sand streamers. */
export const PLUMES_ULTRA = Object.freeze({
  reach: 480,
  top: 46,
  steps: { ultra: 32, high: 24, mid: 18, low: 12 },
})

/**
 * Pure-TSL volumetric dune-crest sand plumes.
 * Keeps `(scene, aerial, quality)` compatibility while supporting WebGPU TSL lighting.
 */
export function createPlumes(scene, aerial = null, quality = 'ultra') {
  const steps = PLUMES_ULTRA.steps[quality] ?? PLUMES_ULTRA.steps.ultra

  // 1x1 dummy half-float crest mask until setCrests() provides the real terrain mask
  const dummyTex = new THREE.DataTexture(new Uint16Array([0, 0, 0, 0]), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType)
  dummyTex.minFilter = THREE.LinearFilter
  dummyTex.magFilter = THREE.LinearFilter
  dummyTex.wrapS = dummyTex.wrapT = THREE.ClampToEdgeWrapping
  dummyTex.needsUpdate = true

  const crestTexNode = texture(dummyTex)
  const uOrigin = uniform(new Vector2(-2000, -2000))
  const uSize = uniform(4000)
  const uMinY = uniform(0)
  const uRangeY = uniform(1)
  const uStrength = uniform(0)
  const uWind = uniform(new Vector2(0.94, -0.34))
  const uTime = uniform(0)
  const uExposure = aerial?.exposure ?? uniform(1)
  const uSunDir0 = uniform(new Vector3(0.4, 0.5, 0.3).normalize())
  const uSunDir1 = uniform(new Vector3(0.42, 0.48, 0.32).normalize())
  const uSunLight0 = uniform(new Vector3(92000, 78000, 62000))
  const uSunLight1 = uniform(new Vector3(24000, 14000, 8000))
  const uDiffuse = uniform(new Vector3(14000, 11500, 8800))
  const uAlbedo = uniform(new Vector3(0.76, 0.62, 0.44))

  const crestAt = (xz) => crestTexNode.sample(clamp(xz.sub(uOrigin).div(max(uSize, 1)), 0, 1))
  const groundAt = (xz) => uMinY.add(crestAt(xz).b.mul(uRangeY))

  const plumeDensity = Fn(([p]) => {
    const y = p.y.sub(groundAt(p.xz))
    const out = float(0).toVar()
    If(y.greaterThan(0).and(y.lessThan(PLUMES_ULTRA.top)), () => {
      // Wind carries sand ~4.2 m downwind per metre of rise off the brink
      const src = p.xz.sub(uWind.mul(y.mul(4.2).add(5.5)))
      const cm = crestAt(src)
      const brink = mix(cm.r, cm.a, smoothstep(0, 8.5, y))
      If(brink.greaterThan(0.015), () => {
        const along = dot(p.xz, uWind)
        const cross = dot(p.xz, vec2(uWind.y.negate(), uWind.x))
        const n1 = mx_noise_float(vec3(along.sub(uTime.mul(10.5)).mul(0.055), cross.mul(0.32), y.mul(0.14))).mul(0.5).add(0.5)
        const n2 = mx_noise_float(vec3(along.sub(uTime.mul(16.0)).mul(0.18), cross.mul(0.95), y.mul(0.38))).mul(0.5).add(0.5)
        const streak = smoothstep(0.28, 0.76, n1.mul(0.65).add(n2.mul(0.35)))
        out.assign(uStrength.mul(brink).mul(exp(y.negate().div(7.5))).mul(streak).mul(0.95))
      })
    })
    return out
  })

  const plumeNode = Fn(() => {
    const ro = cameraPosition.add(ORIGIN)
    const hitW = positionWorld.add(ORIGIN)
    const seg = hitW.sub(ro)
    const rd = normalize(seg)
    const t1 = min(length(seg), PLUMES_ULTRA.reach)

    const T = float(1).toVar()
    const L = vec3(0).toVar()
    const prev = float(0).toVar()

    Loop(steps, ({ i }) => {
      const t = t1.mul(pow(float(i).add(0.5).div(steps), 1.55))
      const dt = t.sub(prev)
      prev.assign(t)
      const p = ro.add(rd.mul(t))
      If(p.y.lessThan(groundAt(p.xz)), () => {
        Break()
      })
      const d = plumeDensity(p)
      If(d.greaterThan(1e-5), () => {
        const lit = uDiffuse.toVar()
        If(uSunDir0.y.greaterThan(-0.02), () => {
          const ca = dot(rd, uSunDir0)
          const g = float(0.64)
          const ph = float(1).sub(g.mul(g)).div(pow(max(float(1).add(g.mul(g)).sub(g.mul(2).mul(ca)), 0.001), 1.5).mul(4 * Math.PI))
          lit.addAssign(uSunLight0.mul(float(0.38).add(ph.mul(4 * Math.PI * 0.62))))
        })
        If(uSunDir1.y.greaterThan(-0.02), () => {
          const ca1 = dot(rd, uSunDir1)
          const g1 = float(0.64)
          const ph1 = float(1).sub(g1.mul(g1)).div(pow(max(float(1).add(g1.mul(g1)).sub(g1.mul(2).mul(ca1)), 0.001), 1.5).mul(4 * Math.PI))
          lit.addAssign(uSunLight1.mul(float(0.38).add(ph1.mul(4 * Math.PI * 0.62))))
        })
        const absorb = float(1).sub(exp(d.negate().mul(dt)))
        L.addAssign(T.mul(absorb).mul(uAlbedo).mul(lit).div(Math.PI))
        T.mulAssign(float(1).sub(absorb))
        If(T.lessThan(0.02), () => {
          Break()
        })
      })
    })

    const alpha = clamp(float(1).sub(T), 0, 1)
    const col = L.div(max(alpha, 0.002)).mul(uExposure)
    return vec4(col, alpha)
  })

  const res = plumeNode()
  const material = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    side: BackSide,
  })
  material.colorNode = res.rgb
  material.opacityNode = res.a
  material.name = 'tatooine_crest_plumes_tsl'

  const mesh = new Mesh(new BoxGeometry(1, 1, 1), material)
  mesh.name = 'tatooine-crest-plumes'
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.renderOrder = 9
  scene.add(mesh)

  let mask = null
  let maskTex = null

  function setLight({ suns = [], diffuse = null, exposure = null, wind = null } = {}) {
    if (suns[0]?.direction) uSunDir0.value.fromArray(suns[0].direction)
    if (suns[0]?.rgbLux) uSunLight0.value.fromArray(suns[0].rgbLux)
    else if (suns[0]?.color && Number.isFinite(suns[0].illuminance)) {
      uSunLight0.value.set(
        suns[0].color[0] * suns[0].illuminance,
        suns[0].color[1] * suns[0].illuminance,
        suns[0].color[2] * suns[0].illuminance,
      )
    }
    if (suns[1]?.direction) uSunDir1.value.fromArray(suns[1].direction)
    if (suns[1]?.rgbLux) uSunLight1.value.fromArray(suns[1].rgbLux)
    else if (suns[1]?.color && Number.isFinite(suns[1].illuminance)) {
      uSunLight1.value.set(
        suns[1].color[0] * suns[1].illuminance,
        suns[1].color[1] * suns[1].illuminance,
        suns[1].color[2] * suns[1].illuminance,
      )
    }
    if (diffuse) uDiffuse.value.fromArray(diffuse)
    if (Number.isFinite(exposure)) uExposure.value = exposure
    if (wind) {
      const l = Math.hypot(wind[0] ?? 1, wind[2] ?? 0) || 1
      uWind.value.set((wind[0] ?? 1) / l, (wind[2] ?? 0) / l)
    }
  }

  return {
    mesh,
    setLight,
    setCrests(m) {
      if (!m) return
      maskTex?.dispose()
      const half = new Uint16Array(m.data.length)
      for (let i = 0; i < m.data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(m.data[i])
      const t = new THREE.DataTexture(half, m.res, m.res, THREE.RGBAFormat, THREE.HalfFloatType)
      t.minFilter = THREE.LinearFilter
      t.magFilter = THREE.LinearFilter
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
      t.generateMipmaps = false
      t.needsUpdate = true
      maskTex = t
      crestTexNode.value = t
      uOrigin.value.set(m.origin[0], m.origin[1])
      uSize.value = m.size
      uMinY.value = m.minY
      uRangeY.value = Math.max(0.01, m.maxY - m.minY)
      mask = m
    },
    update(strength, tSeconds, camPos) {
      mesh.visible = Boolean(mask) && strength > 0.02
      if (!mesh.visible) return
      uStrength.value = strength
      uTime.value = tSeconds % 3600
      mesh.position.set(camPos.x, mask.minY + (mask.maxY - mask.minY + PLUMES_ULTRA.top) / 2, camPos.z)
      mesh.scale.set(2 * PLUMES_ULTRA.reach, mask.maxY - mask.minY + PLUMES_ULTRA.top + 12, 2 * PLUMES_ULTRA.reach)
    },
    dispose() {
      scene.remove(mesh)
      mesh.geometry.dispose()
      material.dispose()
      maskTex?.dispose()
      dummyTex.dispose()
    },
  }
}
