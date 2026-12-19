// The haboob dust wall + low-visibility storm streaks in pure WebGPU TSL
// (+0 raw GLSL):
// 1. Towering Mad Max: Fury Road multi-layered volumetric cauliflower dust-wall
//    front built from 260 huge billowing eroded 3D dust-lobe clouds riding along
//    sky/haboob.js's advancing outflow front: dark iron-oxide rolling underbelly,
//    glowing backlit burnt-amber/ochre towering crests, grounded cleanly into the
//    desert floor with zero horizon seam.
// 2. Layered wind-whipped moody amber-ochre storm streaks & turbulent sand gusts
//    sweeping past the camera when the storm engulfs the player (NEVER washed-out
//    white; keeps warm #b87c4a–#d8a36c haze and legible muted terrain silhouettes).

import * as THREE from 'three'
import {
  Color,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshBasicNodeMaterial,
  PlaneGeometry,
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
  uv,
  vec3,
} from 'three/tsl'
import { ORIGIN } from '../world/origin.js'
import { frontAt } from '../sky/haboob.js'

/** Centralized RTX 5090 Ultra knobs for the haboob wall & storm streaks. */
export const HABOOB_ULTRA = Object.freeze({
  lobeCount: 280,
  spanM: 6400,
  streakCount: 180,
})

/**
 * Create the pure-TSL billowing volumetric haboob wall + moody ochre storm streaks.
 * Keeps `(scene, aerial, quality)` compatibility while supporting WebGPU TSL lighting.
 */
export function createHaboobWall(scene, aerial = null, quality = 'ultra') {
  void aerial
  const lobeCount = quality === 'low' ? 110 : HABOOB_ULTRA.lobeCount
  const streakCount = quality === 'low' ? 70 : HABOOB_ULTRA.streakCount

  const uTime = uniform(0)
  const uStorm = uniform(0)
  const uFade = uniform(1)
  const uSunDir = uniform(new Vector3(0.4, 0.5, 0.3).normalize())
  // Scene-linear exposed warm amber-ochre haboob palette (#b87c4a crest -> dark iron-oxide base)
  const uCrestColor = uniform(new Color(0.56, 0.30, 0.13))
  const uMidColor = uniform(new Color(0.36, 0.17, 0.07))
  const uBaseColor = uniform(new Color(0.14, 0.06, 0.025))

  // ---- 1. Multi-Layered Billowing Volumetric Haboob Outflow Lobes ----
  const lobeGeo = new SphereGeometry(1, 14, 10)
  const aHeightFrac = new Float32Array(lobeCount)
  const heightAttr = new InstancedBufferAttribute(aHeightFrac, 1)
  lobeGeo.setAttribute('aHeightFrac', heightAttr)

  const P = positionWorld.add(ORIGIN)
  const churnP = vec3(P.x.mul(0.0042), P.y.mul(0.0055).sub(uTime.mul(0.032)), P.z.mul(0.0042))
  const nCoarse = mx_noise_float(churnP).mul(0.5).add(0.5)
  const nMid = mx_noise_float(churnP.mul(2.35).add(vec3(11.3, 4.7, 19.1))).mul(0.5).add(0.5)
  const nFine = mx_noise_float(churnP.mul(5.4).add(vec3(27.1, 8.9, 3.4))).mul(0.5).add(0.5)
  const fbm = nCoarse.mul(0.52).add(nMid.mul(0.32)).add(nFine.mul(0.16))

  // Turbulent cauliflower silhouette erosion + dramatic sunlit rim vs dark rolling base
  const hFrac = attribute('aHeightFrac', 'float')
  const edgeVol = pow(abs(normalView.z), 1.55)
  const billowMask = smoothstep(0.16, 0.72, fbm.add(edgeVol.mul(0.42)))
  const sunRim = clamp(positionLocal.x.mul(uSunDir.x).add(positionLocal.y.mul(uSunDir.y)).add(positionLocal.z.mul(uSunDir.z)).mul(0.55).add(0.48), 0.08, 1.0)
  const verticalShade = smoothstep(0.0, 0.85, hFrac.mul(0.72).add(positionLocal.y.mul(0.32)).add(fbm.mul(0.22)))
  const bodyCol = mix(uBaseColor, mix(uMidColor, uCrestColor, clamp(sunRim.mul(0.75).add(fbm.mul(0.35)), 0, 1)), verticalShade)
  // Subtle backlit amber scatter along upper wispy edges
  const backlit = pow(float(1).sub(abs(normalView.z)), 2.2).mul(hFrac).mul(0.42)
  const lobeColor = bodyCol.add(uCrestColor.mul(backlit))

  const material = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
  })
  material.colorNode = lobeColor.mul(float(0.84).add(nFine.mul(0.32)))
  material.opacityNode = clamp(billowMask.mul(edgeVol.mul(0.85).add(0.15)).mul(uFade).mul(0.94), 0, 0.96)
  material.name = 'tatooine_haboob_billows_tsl'

  const mesh = new InstancedMesh(lobeGeo, material, lobeCount)
  mesh.name = 'tatooine-haboob'
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.renderOrder = 8
  scene.add(mesh)

  // Deterministic turbulent multi-tier cauliflower tower layout across the advancing wall
  let prng = 197742
  const rand = () => {
    prng = (Math.imul(prng, 1664525) + 1013904223) >>> 0
    return prng / 4294967296
  }
  const lobes = Array.from({ length: lobeCount }, (_, i) => {
    const tier = i % 4 // 0: grounded rolling nose, 1: mid billowing wall, 2: towering cauliflower heads, 3: deep opaque backing
    const across = (rand() - 0.5) * HABOOB_ULTRA.spanM
    // Cluster towers organically along the front so silhouette has dramatic peaks & saddles
    const towerWave = 0.62 + 0.52 * Math.sin(across * 0.0022 + 0.8) * Math.cos(across * 0.0011 - 0.4)
    const yFrac = tier === 0
      ? 0.02 + rand() * 0.22
      : tier === 1
        ? 0.22 + rand() * 0.36
        : tier === 2
          ? (0.48 + rand() * 0.48) * Math.max(0.55, towerWave)
          : 0.14 + rand() * 0.62
    const behind = tier === 0
      ? -180 + rand() * 240 // overhanging curled leading nose!
      : tier === 1
        ? 40 + rand() * 420
        : tier === 2
          ? 120 + rand() * 680
          : 520 + rand() * 1400
    const rad = tier === 0
      ? 190 + rand() * 160
      : tier === 1
        ? 250 + rand() * 210
        : tier === 2
          ? 240 + rand() * 260
          : 440 + rand() * 340
    return {
      across,
      yFrac: Math.min(1, yFrac),
      behind,
      rx: rad * (0.95 + rand() * 0.55),
      ry: rad * (0.78 + rand() * 0.52),
      rz: rad * (1.05 + rand() * 0.6),
      rollSpeed: 0.35 + rand() * 0.55,
      phase: rand() * Math.PI * 2,
    }
  })

  // ---- 2. Layered Moody Amber-Ochre Storm Streaks (Engulfed Haboob) ----
  const streakGeo = new PlaneGeometry(1, 1)
  const streakMat = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    side: DoubleSide,
  })
  const sUv = uv()
  const sFlow = vec3(sUv.x.mul(3.2).sub(time.mul(3.8)), sUv.y.mul(6.5), time.mul(0.55))
  const sWisp = smoothstep(0.26, 0.82, mx_noise_float(sFlow).mul(0.5).add(0.5))
  const sFine = mx_noise_float(sFlow.mul(2.8)).mul(0.5).add(0.5)
  const sEdge = smoothstep(0.0, 0.28, sUv.x).mul(float(1).sub(smoothstep(0.72, 1.0, sUv.x)))
    .mul(smoothstep(0.0, 0.36, sUv.y)).mul(float(1).sub(smoothstep(0.64, 1.0, sUv.y)))
  // Warm moody ochre-sand gusts (#b87c4a–#d8a36c in sRGB -> scene-linear ~0.34, 0.16, 0.06)
  const streakCol = mix(uMidColor, uCrestColor, sFine)
  streakMat.colorNode = streakCol.mul(float(0.78).add(sWisp.mul(0.42)))
  streakMat.opacityNode = clamp(sWisp.mul(sEdge).mul(uStorm).mul(0.48), 0, 0.54)
  streakMat.name = 'tatooine_storm_streaks_tsl'

  const streakMesh = new InstancedMesh(streakGeo, streakMat, streakCount)
  streakMesh.name = 'tatooine-storm-streaks'
  streakMesh.frustumCulled = false
  streakMesh.visible = false
  streakMesh.renderOrder = 11
  scene.add(streakMesh)

  const streaks = Array.from({ length: streakCount }, () => ({
    ox: (rand() - 0.5) * 90,
    oy: 0.4 + rand() * 11,
    oz: (rand() - 0.5) * 90,
    len: 7 + rand() * 14,
    height: 0.9 + rand() * 2.2,
    speed: 14 + rand() * 16,
  }))
  const dummy = new THREE.Object3D()

  let churn = 0
  let lastT = null

  function setLight({ suns = [] } = {}) {
    const s0 = suns[0]
    const elevY = s0?.direction ? s0.direction[1] : 0.35
    if (s0?.direction) uSunDir.value.fromArray(s0.direction)
    const nightAmt = THREE.MathUtils.smoothstep(0.08 - elevY, 0, 0.20)
    const sunsetAmt = THREE.MathUtils.smoothstep(0.35 - elevY, 0, 0.30) * (1 - nightAmt)
    uCrestColor.value.setRGB(
      THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.56, 0.62, sunsetAmt), 0.04, nightAmt),
      THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.30, 0.26, sunsetAmt), 0.035, nightAmt),
      THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.13, 0.09, sunsetAmt), 0.04, nightAmt),
    )
    uMidColor.value.setRGB(
      THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.36, 0.38, sunsetAmt), 0.025, nightAmt),
      THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.17, 0.14, sunsetAmt), 0.02, nightAmt),
      THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.068, 0.045, sunsetAmt), 0.025, nightAmt),
    )
    uBaseColor.value.setRGB(
      THREE.MathUtils.lerp(0.14, 0.012, nightAmt),
      THREE.MathUtils.lerp(0.062, 0.010, nightAmt),
      THREE.MathUtils.lerp(0.025, 0.014, nightAmt),
    )
  }

  return {
    mesh,
    streakMesh,
    setLight,
    update(sky, tSeconds, groundY, camPos, wind = null) {
      const dt = lastT !== null ? Math.max(0, Math.min(0.25, tSeconds - lastT)) : 0.016
      churn = wind && lastT !== null ? churn + dt * Math.max(0.6, (wind.u10 ?? 16) / 14) : churn + dt
      lastT = tSeconds
      uTime.value = churn % 7200

      const f = sky?.haboob ?? null
      const storm = sky?.weather?.storm ?? 0
      uStorm.value = storm

      const fade = 1 - Math.min(1, storm * 1.15)
      uFade.value = fade
      mesh.visible = Boolean(f) && fade > 0.01 && tSeconds >= f.tStart && tSeconds <= f.tEnd
      if (mesh.visible && camPos) {
        const s = frontAt(f, tSeconds)
        const dx = f.dir[0]
        const dz = f.dir[1]
        // Across axis perpendicular to front travel
        const ax = -dz
        const az = dx
        // Center wall laterally around camera projection so wall always fills the entire horizon
        const camAcross = camPos.x * ax + camPos.z * az
        const wallHeight = Math.min(1350, f.height ?? 1200)
        const baseGround = groundY - 55

        for (let i = 0; i < lobeCount; i++) {
          const lb = lobes[i]
          const roll = Math.sin(churn * lb.rollSpeed + lb.phase) * 28
          const alongFront = s - lb.behind
          const acrossPos = camAcross + lb.across
          const wx = dx * alongFront + ax * acrossPos
          const wz = dz * alongFront + az * acrossPos
          const wy = baseGround + lb.yFrac * wallHeight + roll
          dummy.position.set(wx, wy, wz)
          dummy.rotation.set(0, -Math.atan2(dz, dx) + lb.phase * 0.2, 0)
          dummy.scale.set(lb.rx, lb.ry, lb.rz)
          dummy.updateMatrix()
          mesh.setMatrixAt(i, dummy.matrix)
          aHeightFrac[i] = lb.yFrac
        }
        mesh.instanceMatrix.needsUpdate = true
        heightAttr.needsUpdate = true
      }

      streakMesh.visible = storm > 0.12
      if (streakMesh.visible && camPos) {
        const wx = f?.dir?.[0] ?? sky?.weather?.wind?.[0] ?? 0.94
        const wz = f?.dir?.[1] ?? sky?.weather?.wind?.[2] ?? -0.34
        // Orient translucent gust sheets roughly perpendicular to view/wind so they stream horizontally across frame
        const yaw = Math.atan2(wx, wz) + Math.PI * 0.5
        for (let i = 0; i < streakCount; i++) {
          const st = streaks[i]
          st.ox += wx * st.speed * (0.6 + storm) * dt
          st.oz += wz * st.speed * (0.6 + storm) * dt
          if (st.ox > 45) st.ox -= 90
          else if (st.ox < -45) st.ox += 90
          if (st.oz > 45) st.oz -= 90
          else if (st.oz < -45) st.oz += 90
          // Keep gust streaks outside a 7 m radius around camera so no plane ever clips the lens!
          const dist2 = st.ox * st.ox + st.oz * st.oz
          const push = dist2 < 49 ? 7.5 / Math.max(0.5, Math.sqrt(dist2)) : 1
          dummy.position.set(camPos.x + st.ox * push, Math.max(groundY + 0.6, camPos.y - 2.5 + st.oy), camPos.z + st.oz * push)
          dummy.rotation.set(0, yaw, 0)
          dummy.scale.set(st.len, st.height, 1)
          dummy.updateMatrix()
          streakMesh.setMatrixAt(i, dummy.matrix)
        }
        streakMesh.instanceMatrix.needsUpdate = true
      }
    },
    dispose() {
      scene.remove(mesh, streakMesh)
      lobeGeo.dispose()
      material.dispose()
      streakGeo.dispose()
      streakMat.dispose()
    },
  }
}
