// Hover-speeder visuals on WebGPU TSL (+0 raw GLSL, zero flatShading):
// 1. Strict 1:1 canon X-34 Landspeeder (3.40 m L x 1.70 m W against 1.8 m human),
//    sculpted multi-material weathered PBR hull (with optional fixed AAA GLB swap)
//    featuring 3 rear turbine nacelles, plasma exhaust cores, engine heat-shimmer
//    cones, repulsor underglow, and dusk/night twin headlamps.
// 2. RTX 5090 Ultra volumetric sand-wake rooster-tail clouds & low ground sand
//    turbulence (640 instanced noisy 3D eroded volumetric dust puffs — ZERO rigid
//    flat stripes — scaled by speed, boost, drift & surfacePhysics.js class).

import * as THREE from 'three'
import {
  AdditiveBlending,
  Color,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  Mesh,
  MeshBasicNodeMaterial,
  MeshStandardNodeMaterial,
  SphereGeometry,
} from 'three/webgpu'
import {
  abs,
  attribute,
  clamp,
  cos,
  dot,
  exp,
  float,
  length,
  mix,
  mx_noise_float,
  normalView,
  positionLocal,
  positionViewDirection,
  positionWorld,
  pow,
  sin,
  smoothstep,
  time,
  uniform,
  uv,
  vec2,
  vec3,
} from 'three/tsl'
import { ORIGIN } from '../world/origin.js'
import { resolveFixedAsset } from '../cast/fixedModels.js'
import { SPEEDER_ULTRA, SURFACE_WAKE_STYLE } from './speederController.js'

const DEG = Math.PI / 180

/** Three rear turbine nozzle offsets in speeder local space (+Z aft, -Z forward; 3.4 m L x 1.7 m W canon). */
const NOZZLES = Object.freeze([
  Object.freeze({ x: -0.78, y: 0.24, z: 1.46, r: 0.20 }),
  Object.freeze({ x: 0.78, y: 0.24, z: 1.46, r: 0.20 }),
  Object.freeze({ x: 0.0, y: 0.60, z: 1.54, r: 0.23 }),
])

/** Build a sculpted PBR X-34 desert landspeeder hull (strict 3.40 m L x 1.70 m W canon). */
function buildProceduralX34() {
  const hull = new THREE.Group()
  hull.name = 'tatooine-x34-procedural'

  const p = positionLocal
  const grit = mx_noise_float(p.mul(5.5)).mul(0.5).add(0.5)
  const streak = mx_noise_float(vec3(p.x.mul(7.0), p.y.mul(4.0), p.z.mul(1.8))).mul(0.5).add(0.5)
  const sandDust = smoothstep(0.35, -0.15, p.y).mul(0.45)

  const paintMat = new MeshStandardNodeMaterial({ metalness: 0.28, roughness: 0.56 })
  const baseCoral = vec3(0.54, 0.27, 0.16)
  const sunBleach = vec3(0.68, 0.44, 0.28)
  const dustCol = vec3(0.64, 0.52, 0.36)
  paintMat.colorNode = mix(mix(baseCoral, sunBleach, grit.mul(0.55).add(streak.mul(0.25))), dustCol, sandDust)
  paintMat.roughnessNode = clamp(float(0.46).add(grit.mul(0.28)).add(sandDust.mul(0.35)), 0.28, 0.94)

  const trimMat = new MeshStandardNodeMaterial({ metalness: 0.68, roughness: 0.38 })
  trimMat.colorNode = mix(vec3(0.46, 0.44, 0.42), dustCol, sandDust.mul(0.7))
  trimMat.roughnessNode = clamp(float(0.34).add(grit.mul(0.25)), 0.22, 0.85)

  const chromeMat = new MeshStandardNodeMaterial({ color: 0xb8b2a6, metalness: 0.88, roughness: 0.24 })
  const darkAlloyMat = new MeshStandardNodeMaterial({ color: 0x2a2623, metalness: 0.72, roughness: 0.52 })
  const leatherMat = new MeshStandardNodeMaterial({ color: 0x4e3522, metalness: 0.05, roughness: 0.76 })
  const canopyMat = new MeshStandardNodeMaterial({
    color: 0x1b242c,
    metalness: 0.12,
    roughness: 0.12,
    transparent: true,
    opacity: 0.62,
  })

  const addMesh = (geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) => {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(pos[0], pos[1], pos[2])
    m.rotation.set(rot[0], rot[1], rot[2])
    m.scale.set(scale[0], scale[1], scale[2])
    m.castShadow = true
    m.receiveShadow = true
    hull.add(m)
    return m
  }

  // Strict 1:1 canon X-34: 3.40 m L x 1.70 m W
  addMesh(new THREE.SphereGeometry(1, 28, 18), paintMat, [0, 0.14, -0.02], [0, 0, 0], [0.85, 0.29, 1.70])
  addMesh(new THREE.CylinderGeometry(0.79, 0.85, 0.16, 24), darkAlloyMat, [0, -0.05, -0.02], [0, 0, 0], [0.94, 1.0, 1.66])
  addMesh(new THREE.TorusGeometry(0.82, 0.042, 12, 36, Math.PI), chromeMat, [0, 0.12, -0.82], [Math.PI / 2, 0, 0], [0.96, 0.98, 1.0])
  addMesh(new THREE.BoxGeometry(0.84, 0.15, 0.22), darkAlloyMat, [0, 0.13, -1.64])
  for (let i = -3; i <= 3; i++) {
    addMesh(new THREE.BoxGeometry(0.032, 0.14, 0.24), chromeMat, [i * 0.105, 0.13, -1.64])
  }
  addMesh(new THREE.BoxGeometry(0.26, 0.14, 0.64), darkAlloyMat, [-0.52, 0.27, -0.76])
  addMesh(new THREE.CylinderGeometry(0.052, 0.052, 0.50, 12), trimMat, [-0.50, 0.30, -0.76], [Math.PI / 2, 0, 0])
  addMesh(new THREE.CylinderGeometry(0.038, 0.038, 0.46, 10), chromeMat, [-0.59, 0.28, -0.74], [Math.PI / 2, 0, 0])

  // Open dual-seat cockpit & windscreen
  addMesh(new THREE.BoxGeometry(1.10, 0.22, 1.02), darkAlloyMat, [0, 0.24, 0.24])
  for (const sx of [-0.29, 0.29]) {
    addMesh(new THREE.BoxGeometry(0.40, 0.36, 0.12), leatherMat, [sx, 0.44, 0.60], [-0.22, 0, 0])
    addMesh(new THREE.BoxGeometry(0.40, 0.11, 0.40), leatherMat, [sx, 0.28, 0.40])
  }
  addMesh(new THREE.BoxGeometry(0.90, 0.16, 0.24), trimMat, [0, 0.38, -0.22], [0.28, 0, 0])
  addMesh(new THREE.TorusGeometry(0.13, 0.02, 8, 18), darkAlloyMat, [0.29, 0.47, -0.08], [0.55, 0, 0])
  addMesh(new THREE.CylinderGeometry(0.55, 0.64, 0.34, 24, 1, true, Math.PI * 0.68, Math.PI * 0.64), canopyMat, [0, 0.46, -0.05], [0.18, 0, 0])

  // Aft deck cowl & three rear turbine nacelles
  addMesh(new THREE.BoxGeometry(1.12, 0.26, 0.70), paintMat, [0, 0.26, 1.02])
  for (const [idx, nz] of NOZZLES.entries()) {
    const pylonX = nz.x * 0.65
    if (idx < 2) {
      addMesh(new THREE.BoxGeometry(0.42, 0.08, 0.42), trimMat, [pylonX, nz.y - 0.03, 1.06], [0, 0, idx === 0 ? 0.12 : -0.12])
    } else {
      addMesh(new THREE.BoxGeometry(0.14, 0.34, 0.46), trimMat, [0, 0.46, 1.10], [-0.18, 0, 0])
    }
    addMesh(new THREE.CylinderGeometry(nz.r * 1.06, nz.r * 0.94, 0.98, 20), trimMat, [nz.x, nz.y, 1.02], [Math.PI / 2, 0, 0])
    addMesh(new THREE.TorusGeometry(nz.r * 0.96, 0.032, 10, 22), chromeMat, [nz.x, nz.y, 0.54])
    addMesh(new THREE.CylinderGeometry(nz.r * 0.88, nz.r * 0.76, 0.22, 18), darkAlloyMat, [nz.x, nz.y, 1.48], [Math.PI / 2, 0, 0])
  }

  return hull
}

/**
 * Create all live hover-speeder visuals: chassis, TSL thruster plasma, heat-shimmer
 * cones, and RTX 5090 Ultra volumetric noisy rooster-tail & low-ground dust wake.
 */
export function createSpeederVisuals({
  root,
  heightFn,
  windAt = null,
  loader = null,
  fixedAssetBase = null,
  quality = 'ultra',
  exposure = null,
} = {}) {
  const cfg = SPEEDER_ULTRA
  const puffCount = quality === 'low' ? 180 : quality === 'mid' ? 320 : cfg.roosterCount + 128

  const rig = new THREE.Group()
  rig.name = 'tatooine-hover-speeder'
  root.add(rig)

  const chassis = buildProceduralX34()
  rig.add(chassis)

  const uBoost = uniform(0)
  const uHeat = uniform(0.3)
  const uExposure = exposure ?? uniform(1)
  const uWakeTint = uniform(new Color(...SURFACE_WAKE_STYLE[1].tint))
  const uWakeLit = uniform(new Color(0.56, 0.44, 0.30))

  // Thruster plasma cores (warm desert ion-amber shifting cyan under full boost)
  const plasmaMat = new MeshBasicNodeMaterial({ transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false })
  const plasmaPulse = float(0.88).add(sin(time.mul(28.0)).mul(0.12))
  const coreCol = mix(vec3(0.95, 0.46, 0.14), vec3(0.38, 0.78, 1.18), uBoost)
  plasmaMat.colorNode = coreCol.mul(float(0.9).add(uBoost.mul(1.6))).mul(plasmaPulse)
  plasmaMat.opacityNode = float(0.84).add(uBoost.mul(0.16))

  // Engine heat-shimmer exhaust cones (subtle tight thermal refraction right behind nozzles — never bright white stripes!)
  const shimmerMat = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    side: DoubleSide,
    blending: AdditiveBlending,
  })
  const coneUv = uv()
  const along = coneUv.y
  const wave1 = sin(along.mul(28.0).sub(time.mul(26.0)).add(coneUv.x.mul(12.56)))
  const wave2 = cos(along.mul(44.0).sub(time.mul(36.0)).sub(coneUv.x.mul(18.84)))
  const heatRipple = wave1.mul(0.55).add(wave2.mul(0.45)).mul(0.5).add(0.5)
  const fresnel = pow(float(1).sub(abs(dot(normalView, positionViewDirection))), 2.2)
  const tailFade = smoothstep(0.0, 0.22, along).mul(float(1).sub(smoothstep(0.28, 1.0, along)))
  const shimmerCol = mix(vec3(0.85, 0.44, 0.16), vec3(0.42, 0.68, 0.88), uBoost.mul(0.45))
  shimmerMat.colorNode = shimmerCol.mul(float(0.14).add(heatRipple.mul(0.22)))
  shimmerMat.opacityNode = clamp(tailFade.mul(fresnel.mul(0.5).add(0.25)).mul(uHeat).mul(float(0.06).add(heatRipple.mul(0.08))), 0, 0.13)

  const shimmerCones = []
  const nozzleGeo = new THREE.SphereGeometry(1, 14, 10)
  const coneGeo = new THREE.CylinderGeometry(0.13, 0.23, 0.95, 16, 10, true)
  coneGeo.translate(0, 0.48, 0)
  coneGeo.rotateX(Math.PI / 2)

  for (const nz of NOZZLES) {
    const core = new Mesh(nozzleGeo, plasmaMat)
    core.position.set(nz.x, nz.y, nz.z + 0.04)
    core.scale.set(nz.r * 0.58, nz.r * 0.58, nz.r * 0.92)
    rig.add(core)

    const cone = new Mesh(coneGeo, shimmerMat)
    cone.position.set(nz.x, nz.y, nz.z + 0.06)
    cone.renderOrder = 6
    rig.add(cone)
    shimmerCones.push(cone)
  }

  // Subtle under-hull repulsor glow disc
  const repulsorGeo = new THREE.PlaneGeometry(1.9, 3.0)
  repulsorGeo.rotateX(-Math.PI / 2)
  const repulsorMat = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  })
  const rUv = uv().sub(vec2(0.5, 0.5)).mul(2.0)
  const rDist = length(rUv)
  const rRing = exp(rDist.mul(rDist).negate().mul(2.8))
  repulsorMat.colorNode = mix(vec3(0.38, 0.68, 0.92), vec3(0.90, 0.66, 0.30), float(0.28))
  repulsorMat.opacityNode = rRing.mul(float(0.14).add(uBoost.mul(0.14))).mul(float(0.9).add(sin(time.mul(16.0)).mul(0.1)))
  const repulsorGlow = new Mesh(repulsorGeo, repulsorMat)
  repulsorGlow.position.set(0, -0.14, 0)
  repulsorGlow.renderOrder = 2
  rig.add(repulsorGlow)

  // Twin desert headlamps (auto-activated at dusk/night)
  const lampMat = new MeshBasicNodeMaterial({ color: 0xffe4b5, fog: false })
  const lampGeo = new THREE.SphereGeometry(0.06, 10, 8)
  for (const lx of [-0.48, 0.48]) {
    const bulb = new Mesh(lampGeo, lampMat)
    bulb.position.set(lx, 0.14, -1.64)
    rig.add(bulb)
  }
  const spotLight = new THREE.SpotLight(0xffdfaa, 0, 75, Math.PI * 0.28, 0.65, 1.5)
  spotLight.position.set(0, 0.25, -1.65)
  spotLight.target.position.set(0, -1.2, -26)
  rig.add(spotLight, spotLight.target)

  let fixedModel = null
  let disposed = false
  if (loader && fixedAssetBase) {
    const { url } = resolveFixedAsset('x34_landspeeder', { base: fixedAssetBase })
    loader.loadAsync(url)
      .then((gltf) => {
        if (disposed || !gltf?.scene) return
        const m = gltf.scene
        m.updateMatrixWorld(true)
        const box = new THREE.Box3().setFromObject(m)
        const sz = box.getSize(new THREE.Vector3())
        const span = Math.max(sz.x, sz.z, 0.001)
        const scale = 3.4 / span
        m.scale.multiplyScalar(scale)
        m.position.y -= box.min.y * scale + 0.12
        m.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = true
            o.receiveShadow = true
          }
        })
        fixedModel = m
        rig.add(m)
        chassis.visible = false
      })
      .catch(() => {})
  }

  // ---- 2. Volumetric Turbulent Sand-Wake Rooster-Tail & Ground Clouds ----
  // Uses proven 3D eroded volumetric spheres (`attribute('aAlpha')` + `normalView.z.abs()` +
  // multi-octave world-space `mx_noise_float`) — ZERO flat paper stripes!
  const puffGeo = new SphereGeometry(1, 10, 8)
  const aAlpha = new Float32Array(puffCount)
  const alphaAttr = new InstancedBufferAttribute(aAlpha, 1)
  puffGeo.setAttribute('aAlpha', alphaAttr)

  const puffMat = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
  })
  const P = positionWorld.add(ORIGIN)
  const driftP = vec3(P.x.mul(0.85), P.y.sub(time.mul(0.95)), P.z.mul(0.85))
  const coarse = mx_noise_float(driftP.mul(0.75)).mul(0.5).add(0.5)
  const detail = mx_noise_float(driftP.mul(2.35)).mul(0.5).add(0.5)
  const fine = mx_noise_float(driftP.mul(5.8)).mul(0.5).add(0.5)
  // Sharp view-normal edge falloff + multi-octave turbulent erosion so wake reads as continuous wispy dust, NEVER spheres
  const coreVol = pow(abs(normalView.z), 3.35)
  const wisp = smoothstep(0.28, 0.84, coarse.mul(0.48).add(detail.mul(0.34)).add(fine.mul(0.18)))
  // Sunlit top vs warm dusty ochre underbelly inside each billowing sand cloud
  const topLit = clamp(positionLocal.y.mul(0.42).add(0.66), 0.38, 1.12)
  const sandTone = mix(uWakeTint.mul(0.78), uWakeTint.mul(1.10), coarse.mul(0.5).add(detail.mul(0.5)))
  puffMat.colorNode = sandTone.mul(uWakeLit).mul(topLit)
  puffMat.opacityNode = clamp(attribute('aAlpha', 'float').mul(coreVol).mul(wisp), 0, 0.54)
  puffMat.name = 'tatooine_speeder_volumetric_wake_tsl'

  const roosterMesh = new InstancedMesh(puffGeo, puffMat, puffCount)
  roosterMesh.name = 'tatooine-speeder-rooster-wake'
  roosterMesh.frustumCulled = false
  roosterMesh.renderOrder = 6
  root.add(roosterMesh)

  const puffs = Array.from({ length: puffCount }, () => ({
    active: false,
    x: 0,
    y: -9999,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    age: 0,
    life: 1,
    sx0: 0.6,
    sy0: 0.4,
    sz0: 0.7,
    grow: 3.6,
    peakAlpha: 0.5,
  }))

  let puffCursor = 0
  let emitAcc = 0
  let prng = 19770525
  const rand = () => {
    prng = (Math.imul(prng, 1664525) + 1013904223) >>> 0
    return prng / 4294967296
  }

  const dummy = new THREE.Object3D()
  const wOut = {}
  let totalEmitted = 0

  function spawnPuff(st, fx, fz, rx, rz, windVec, isGroundSkim) {
    const slot = puffs[puffCursor]
    puffCursor = (puffCursor + 1) % puffCount
    const side = (rand() - 0.5) * (isGroundSkim ? 2.6 : 1.7)
    const back = (isGroundSkim ? 0.6 : 1.65) + rand() * 1.1
    const sx = st.x - fx * back + rx * side
    const sz = st.z - fz * back + rz * side
    const gy = heightFn ? heightFn(sx, sz) : st.y - st.hoverClearance
    const style = SURFACE_WAKE_STYLE[st.surface] ?? SURFACE_WAKE_STYLE[1]
    const sc = (0.75 + st.wakeIntensity * 0.52) * Math.max(0.55, style.plumeScale)
    const outPush = (side >= 0 ? 1 : -1) * (1.8 + st.speed * 0.12 + st.driftSlip * 4.2)

    slot.active = true
    slot.x = sx
    slot.y = gy + (isGroundSkim ? 0.22 + rand() * 0.28 : 0.45 + rand() * 0.55)
    slot.z = sz
    slot.vx = -fx * (2.4 + st.speed * (isGroundSkim ? 0.16 : 0.30)) + rx * outPush + windVec[0] * 0.55
    slot.vy = isGroundSkim
      ? 0.45 + rand() * 0.85
      : 1.55 + rand() * (1.8 + st.speed * 0.08 + st.boost * 1.9)
    slot.vz = -fz * (2.4 + st.speed * (isGroundSkim ? 0.16 : 0.30)) + rz * outPush + windVec[2] * 0.55
    slot.age = 0
    slot.life = (isGroundSkim ? 1.55 : 1.85) + rand() * 1.45 + st.boost * 0.55
    // Ground-skimming & rooster-tail dust stretched wider/flatter along the wake for a seamless turbulent trail
    slot.sx0 = (isGroundSkim ? 1.55 : 1.18) * sc * (0.82 + rand() * 0.42)
    slot.sy0 = (isGroundSkim ? 0.38 : 0.58) * sc * (0.80 + rand() * 0.40)
    slot.sz0 = (isGroundSkim ? 1.85 : 1.48) * sc * (0.82 + rand() * 0.42)
    slot.grow = (isGroundSkim ? 4.4 : 5.4) + rand() * 1.8
    slot.peakAlpha = Math.min(0.56, (isGroundSkim ? 0.40 : 0.48) * Math.min(1.25, 0.56 + st.wakeIntensity * 0.54))
    totalEmitted++
  }

  function update(st, dt, _tSeconds, _camera, lightState = null) {
    const h = Math.min(0.05, Math.max(0, dt || 0))
    const yawRad = st.yaw * DEG
    const fx = Math.sin(yawRad)
    const fz = -Math.cos(yawRad)
    const rx = Math.cos(yawRad)
    const rz = Math.sin(yawRad)

    rig.position.set(st.x, st.y, st.z)
    rig.rotation.order = 'YXZ'
    rig.rotation.set(st.terrainPitchRad + st.pitchRad, -yawRad, st.terrainRollRad + st.bankRad)

    uBoost.value = st.boost
    uHeat.value = st.heatShimmer
    uWakeTint.value.setRGB(st.wakeTint[0], st.wakeTint[1], st.wakeTint[2])

    const sun0 = lightState?.suns?.[0]
    const sunElevY = sun0?.direction ? sun0.direction[1] : 0.5
    const storm = lightState?.weather?.storm ?? 0
    const nightAmt = THREE.MathUtils.smoothstep(0.14 - sunElevY, 0, 0.22)
    const sunsetAmt = THREE.MathUtils.smoothstep(0.35 - sunElevY, 0, 0.30) * (1 - nightAmt)

    // Scene-linear exposed desert sand illumination (matches terrain at noon, sunset, storm & night)
    const litR = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.50, 0.56, sunsetAmt), 0.055, nightAmt) * (1 - storm * 0.32)
    const litG = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.41, 0.29, sunsetAmt), 0.065, nightAmt) * (1 - storm * 0.42)
    const litB = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.30, 0.14, sunsetAmt), 0.095, nightAmt) * (1 - storm * 0.52)
    uWakeLit.value.setRGB(litR, litG, litB)

    const lampStrength = nightAmt * (st.mounted ? 1 : 0.45)
    spotLight.intensity = lampStrength * 950 * Math.max(0.001, uExposure.value)
    lampMat.color.setRGB(
      THREE.MathUtils.lerp(0.32, 1.55, lampStrength),
      THREE.MathUtils.lerp(0.28, 1.30, lampStrength),
      THREE.MathUtils.lerp(0.22, 0.85, lampStrength),
    )

    const coneLen = 0.55 + 0.35 * Math.min(1.2, st.speed / 24) + 0.45 * st.boost
    for (const c of shimmerCones) c.scale.set(1 + st.boost * 0.12, 1 + st.boost * 0.12, coneLen)

    const windVec = windAt ? (windAt(st.x, st.y, st.z, wOut).vector ?? [0, 0, 0]) : [0, 0, 0]

    // Continuous dual-layer emission: rising rooster-tail plumes + low ground-skimming sand turbulence
    const rate = st.wakeIntensity > 0.05 ? (55 + st.wakeIntensity * 220) * (quality === 'low' ? 0.45 : 1) : 0
    emitAcc += rate * h
    const toSpawn = Math.min(28, Math.floor(emitAcc))
    emitAcc -= toSpawn
    for (let i = 0; i < toSpawn; i++) {
      spawnPuff(st, fx, fz, rx, rz, windVec, i % 2 === 0)
    }

    let activePuffs = 0
    for (let i = 0; i < puffCount; i++) {
      const pf = puffs[i]
      if (!pf.active) {
        aAlpha[i] = 0
        dummy.position.set(st.x, st.y - 500, st.z)
        dummy.scale.set(0.0001, 0.0001, 0.0001)
        dummy.updateMatrix()
        roosterMesh.setMatrixAt(i, dummy.matrix)
        continue
      }
      pf.age += h
      if (pf.age >= pf.life) {
        pf.active = false
        aAlpha[i] = 0
        dummy.scale.set(0.0001, 0.0001, 0.0001)
        dummy.updateMatrix()
        roosterMesh.setMatrixAt(i, dummy.matrix)
        continue
      }
      activePuffs++
      const drag = Math.exp(-1.55 * h)
      pf.vx = pf.vx * drag + windVec[0] * (1 - drag) * 0.72
      pf.vz = pf.vz * drag + windVec[2] * (1 - drag) * 0.72
      pf.vy = pf.vy * Math.exp(-1.05 * h) - 0.65 * h
      pf.x += pf.vx * h
      pf.y += pf.vy * h
      pf.z += pf.vz * h
      const gy = heightFn ? heightFn(pf.x, pf.z) : st.y - st.hoverClearance
      if (pf.y < gy + 0.20) pf.y = gy + 0.20

      const u = pf.age / pf.life
      const growth = 1 + (pf.grow - 1) * Math.pow(u, 0.62)
      const fadeIn = Math.min(1, u / 0.12)
      const fadeOut = Math.pow(1 - u, 1.35)
      aAlpha[i] = pf.peakAlpha * fadeIn * fadeOut

      dummy.position.set(pf.x, pf.y, pf.z)
      dummy.rotation.set(0, -yawRad, 0)
      dummy.scale.set(pf.sx0 * growth, pf.sy0 * growth, pf.sz0 * growth)
      dummy.updateMatrix()
      roosterMesh.setMatrixAt(i, dummy.matrix)
    }
    roosterMesh.instanceMatrix.needsUpdate = true
    alphaAttr.needsUpdate = true

    return { activePuffs, totalEmitted, hasFixedModel: Boolean(fixedModel) }
  }

  function dispose() {
    disposed = true
    root.remove(rig, roosterMesh)
    rig.traverse((o) => {
      if (o.isMesh) {
        o.geometry?.dispose()
        for (const m of [o.material].flat()) m?.dispose()
      }
    })
    puffGeo.dispose()
    puffMat.dispose()
  }

  return {
    rig,
    roosterMesh,
    update,
    dispose,
  }
}
