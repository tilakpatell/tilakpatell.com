// Tatooine's light and air in three.js: the sky table and dome, the two suns
// as shadowed directional lights, the scene's environment baked from the
// same sky, and the camera's exposure applied to all of it. The numbers come
// from state.js; this file only draws them.
//
//   const light = createTatooineLight({ renderer, scene, camera, quality: 'ultra', seed })
//   each frame: light.update(nowSeconds, dt)   // nowSeconds: the shared clock
//   for each ground or prop material: light.applyAir(material)   // aerial perspective
//   light.heat.shimmer: the heat shimmer's strength for the composer's pass (air/shimmer.js)
import * as THREE from 'three'
import { meterView, tatooineSky } from './state.js'
import { MEASURED } from '../land/albedo.js'
/** Sentinel-2 calibrated sand albedo (land/albedo.js MEASURED.sand: 0.493, 0.302, 0.179) so far horizon sand matches foreground sand seamlessly. */
export const SAND_ALBEDO = MEASURED.sand
import { frontFromPin } from './haboob.js'
import { coefficientsRGB, secondDust } from './air.js'
import { blackbodyColor } from './spectrum.js'
import { adaptEV, cameraEV, nightVision, preExposure } from './exposure.js'
import { levelOf } from './quality.js'
import { DOME_FRAGMENT, DOME_VERTEX, LUT_FRAGMENT, LUT_UNIT, LUT_VERTEX, SOURCES, STARS_FRAGMENT, STARS_VERTEX } from './skyShader.js'
import { skyRotation, starCatalogue, starLux } from './stars.js'
import { aerialUniforms, applyAir } from '../air/aerialShader.js'
import { heatAt } from '../air/heat.js'
import { dustDevils, saltation } from '../air/dust.js'
import { createDevils } from '../air/devils.js'
import { createHaboobWall } from '../air/haboobWall.js'
import { createPlumes } from '../air/plumes.js'
import { crestMask, crestMaskFromTexture } from '../air/crests.js'

/** The camera's white balance: set for daylight near 5,600 K, as a film camera in the desert. */
export const DAYLIGHT_WHITE = Object.freeze(blackbodyColor(5600).map((v) => 1 / v))

/** The white balance in use: daylight's, shifted toward blue at night (nightVision). */
const WHITE = [...DAYLIGHT_WHITE]


const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2])

/**
 * @param {{ renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera,
 *   quality?: string, seed?: number|string, compensation?: number (stops over the camera's
 *   exposure, exposure.js's cameraEV; 0 by default),
 *   pin?: { hour?: number, storm?: number } }} o
 */
export function createTatooineLight({ renderer, scene, camera, quality = 'high', seed = 'tatooine', compensation = 0, pin = {} }) {
  const level = levelOf(quality)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap

  // the sky table
  const lut = new THREE.WebGLRenderTarget(level.lut[0], level.lut[1], {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    depthBuffer: false,
  })
  const airUniforms = {
    uRayleigh: { value: new THREE.Vector3() },
    uDustScatter: { value: new THREE.Vector3() },
    uDustAbsorb: { value: new THREE.Vector3() },
    uOzone: { value: new THREE.Vector3() },
    uG: { value: 0.76 },
    uSunDir: { value: Array.from({ length: SOURCES }, () => new THREE.Vector3(0, -1, 0)) },
    uSunRGB: { value: Array.from({ length: SOURCES }, () => new THREE.Vector3()) },
    uSecond: { value: new THREE.Vector3() },
    uSecondDust: { value: 0.3 },
    uSteps: { value: level.steps },
    uHeight: { value: 2 },
  }
  const lutMaterial = new THREE.ShaderMaterial({ vertexShader: LUT_VERTEX, fragmentShader: LUT_FRAGMENT, uniforms: airUniforms, depthTest: false, depthWrite: false })
  const lutScene = new THREE.Scene()
  lutScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), lutMaterial))
  const lutCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

  // the dome
  const domeUniforms = {
    uLut: { value: lut.texture },
    uExposure: { value: 1 },
    uSunDir: airUniforms.uSunDir,
    uSunDisc: { value: [new THREE.Vector3(), new THREE.Vector3()] },
    uSunRadius: { value: Array.from({ length: SOURCES }, () => 0.004) },
    uMoonLit: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] },
    uGround: { value: new THREE.Vector3() },
    uAerialGround: { value: 1 },
    uCamAbove: { value: 1.7 },
    uDiscs: { value: 1 },
  }
  const domeMaterial = new THREE.ShaderMaterial({
    vertexShader: DOME_VERTEX,
    fragmentShader: DOME_FRAGMENT,
    uniforms: domeUniforms,
    side: THREE.BackSide,
    depthWrite: false,
  })
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 48), domeMaterial)
  dome.name = 'tatooine-sky'
  dome.frustumCulled = false
  dome.renderOrder = -1000
  dome.onBeforeRender = (_r, _s, cam) => dome.position.copy(cam.position)
  scene.add(dome)

  // the stars: the seed's catalogue, at their own brightness through the same exposure and air
  const catalogue = starCatalogue(seed)
  const starGeo = new THREE.BufferGeometry()
  // the stars' own colours under daylight's balance: the night's tint reaches them through the exposure alone
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(catalogue.flatMap((c) => c.dir), 3))
  starGeo.setAttribute('lux', new THREE.Float32BufferAttribute(catalogue.map((c) => starLux(c.magnitude)), 1))
  starGeo.setAttribute('tint', new THREE.Float32BufferAttribute(catalogue.flatMap((c) => blackbodyColor(c.temperatureK).map((v, j) => v * DAYLIGHT_WHITE[j])), 3))
  const starUniforms = {
    uSky: { value: new THREE.Matrix3() },
    uLut: { value: lut.texture },
    uExposure: domeUniforms.uExposure,
    uPixelSolidAngle: { value: 1e-7 },
    uSigma: { value: 0.65 * renderer.getPixelRatio() },
  }
  const starMaterial = new THREE.ShaderMaterial({
    vertexShader: STARS_VERTEX,
    fragmentShader: STARS_FRAGMENT,
    uniforms: starUniforms,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  })
  const stars = new THREE.Points(starGeo, starMaterial)
  stars.name = 'tatooine-stars'
  stars.frustumCulled = false
  stars.renderOrder = -999
  scene.add(stars)
  const drawSize = new THREE.Vector2()

  // the environment: the same dome and far sand, no discs, no exposure (scaled by environmentIntensity)
  const envUniforms = { ...domeUniforms, uExposure: { value: 1 / LUT_UNIT }, uDiscs: { value: 0 }, uAerialGround: { value: 0 } }
  const envMaterial = new THREE.ShaderMaterial({ vertexShader: DOME_VERTEX, fragmentShader: DOME_FRAGMENT, uniforms: envUniforms, side: THREE.BackSide, depthWrite: false, toneMapped: false })
  const envScene = new THREE.Scene()
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 64, 32), envMaterial))
  const pmrem = new THREE.PMREMGenerator(renderer)
  let envTarget = null
  let envAge = Infinity

  // the suns
  const suns = [0, 1].map((i) => {
    const l = new THREE.DirectionalLight(0xffffff, 0)
    l.name = i === 0 ? 'Tatoo I' : 'Tatoo II'
    l.castShadow = true
    l.shadow.mapSize.set(level.shadowMap, level.shadowMap)
    const e = level.shadowExtent
    Object.assign(l.shadow.camera, { left: -e, right: e, top: e, bottom: -e, near: 1, far: 4 * e })
    l.shadow.bias = -0.0002
    l.shadow.normalBias = 0.02
    scene.add(l, l.target)
    return l
  })

  // moonlight: the brightest moon in the sky, with its own shadow when the suns are down
  const moonlight = new THREE.DirectionalLight(0xffffff, 0)
  moonlight.name = 'moonlight'
  moonlight.shadow.mapSize.set(level.shadowMap / 2, level.shadowMap / 2)
  Object.assign(moonlight.shadow.camera, { left: -level.shadowExtent, right: level.shadowExtent, top: level.shadowExtent, bottom: -level.shadowExtent, near: 1, far: 4 * level.shadowExtent })
  moonlight.shadow.bias = -0.0002
  moonlight.shadow.normalBias = 0.02
  scene.add(moonlight, moonlight.target)

  let ev = NaN
  let state = null
  const centre = new THREE.Vector3()

  // the air in the ground's and the props' materials
  const aerial = aerialUniforms(THREE)
  // the dome's far ground and the environment's share the air with the land's materials
  Object.assign(domeUniforms, aerial)
  Object.assign(envUniforms, aerial)
  const devils = createDevils(scene, aerial)
  const wall = createHaboobWall(scene, aerial, quality)
  const plumes = createPlumes(scene, aerial, quality)
  let groundHeight = () => 0

  function setAir(s, exposure) {
    const k = coefficientsRGB(s.air)
    airUniforms.uRayleigh.value.fromArray(k.rayleigh)
    airUniforms.uDustScatter.value.fromArray(k.dustScatter)
    airUniforms.uDustAbsorb.value.fromArray(k.dustAbsorb)
    airUniforms.uOzone.value.fromArray(k.ozone)
    airUniforms.uG.value = s.air.g
    aerial.tAirRayleigh.value.fromArray(k.rayleigh)
    aerial.tAirDustScatter.value.fromArray(k.dustScatter)
    aerial.tAirDustAbsorb.value.fromArray(k.dustAbsorb)
    aerial.tAirG.value = s.air.g
    airUniforms.uSecondDust.value = secondDust(s.air)
    aerial.tAirSecondDust.value = airUniforms.uSecondDust.value
    const second = s.second.map((c, j) => c * WHITE[j])
    // the far sand below the horizon: lit by the suns and the sky
    const sand = [0, 1, 2].map((j) => ((s.illuminance.directRgb[j] + s.illuminance.skyRgb[j]) * SAND_ALBEDO[j] * WHITE[j]) / Math.PI)
    s.suns.forEach((sun, i) => {
      airUniforms.uSunDir.value[i].fromArray(sun.direction)
      airUniforms.uSunRGB.value[i].fromArray(sun.rgb.map((c, j) => c * WHITE[j]))
      const solid = Math.PI * sun.angularRadius * sun.angularRadius
      domeUniforms.uSunDisc.value[i].fromArray(sun.color.map((c, j) => (c * WHITE[j] * sun.illuminance) / solid))
      domeUniforms.uSunRadius.value[i] = sun.angularRadius
      aerial.tAirSunDir.value[i].fromArray(sun.direction)
      aerial.tAirSunLight.value[i].fromArray(sun.color.map((c, j) => c * WHITE[j] * sun.illuminance * exposure))
    })
    s.moons.forEach((moon, m) => {
      const i = 2 + m
      airUniforms.uSunDir.value[i].fromArray(moon.direction)
      airUniforms.uSunRGB.value[i].fromArray(moon.rgb.map((c, j) => c * WHITE[j]))
      domeUniforms.uSunRadius.value[i] = moon.angularRadius
      aerial.tAirSunDir.value[i].fromArray(moon.direction)
      aerial.tAirSunLight.value[i].fromArray(moon.color.map((c, j) => c * WHITE[j] * moon.illuminance * exposure))
      // a Lambert sphere of geometric albedo A has a surface albedo of 1.5·A
      const sunLux = s.suns.reduce((e, x) => e + x.illuminanceLux, 0)
      const through = moon.illuminanceLux > 0 ? moon.illuminance / moon.illuminanceLux : 0
      const lit = (1.5 * moon.albedo * sunLux * through) / Math.PI
      domeUniforms.uMoonLit.value[m].fromArray(moon.color.map((c, j) => c * WHITE[j] * lit))
    })
    airUniforms.uSecond.value.fromArray(second)
    aerial.tAirSecond.value.fromArray(second.map((c) => c * exposure))
    domeUniforms.uGround.value.fromArray(sand)
    domeUniforms.uExposure.value = exposure
  }

  let stateAge = Infinity
  let pinnedFront = null
  let targetEV = NaN
  const forward = new THREE.Vector3()
  function update(tSeconds, dt = 1 / 60) {
    // the suns move a degree in about four minutes: the sky's numbers are redone four times a second
    stateAge += dt
    if (stateAge >= 0.25 || !state) {
      const at = [camera.position.x, camera.position.z]
      // a proof's storm: a front stood `pin.front` metres upwind of the camera when the proof starts
      if (Number.isFinite(pin.front) && !pinnedFront) {
        const w = tatooineSky(tSeconds, seed, { ...pin, storm: 0 }).weather.wind
        const l = Math.hypot(w[0], w[2]) || 1
        // stood at the proof's start (pin.t0 when the caller gives one), then it comes on at its own speed
        pinnedFront = frontFromPin(pin, pin.t0 ?? tSeconds, at, [w[0] / l, w[2] / l])
      }
      state = tatooineSky(tSeconds, seed, { ...pin, at, ...(pinnedFront ? { haboob: pinnedFront } : {}) })
      // the camera meters what it looks at, as a real one does
      camera.getWorldDirection(forward)
      targetEV = cameraEV(state.ev100, meterView(state, forward.toArray(), SAND_ALBEDO))
      stateAge = 0
    }
    ev = adaptEV(ev, targetEV, dt)
    const night = nightVision(ev, state.suns.some((x) => x.direction[1] > 0))
    for (let j = 0; j < 3; j++) WHITE[j] = DAYLIGHT_WHITE[j] * night.tint[j]
    const exposure = preExposure(ev, compensation - night.stops)
    setAir(state, exposure)

    domeUniforms.uCamAbove.value = camera.position.y - groundHeight(camera.position.x, camera.position.z)
    // the sky table is seen from the camera's own height, so from a kilometre up the horizon dips as it should
    airUniforms.uHeight.value = Math.max(2, domeUniforms.uCamAbove.value)
    const prev = renderer.getRenderTarget()
    renderer.setRenderTarget(lut)
    renderer.render(lutScene, lutCamera)
    renderer.setRenderTarget(prev)

    // the stars turn with the shared clock; a pixel's solid angle sets their radiance
    const m = skyRotation(tSeconds)
    starUniforms.uSky.value.set(m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8])
    renderer.getDrawingBufferSize(drawSize)
    const fovY = camera.isPerspectiveCamera ? (camera.fov * Math.PI) / 180 : 1
    starUniforms.uPixelSolidAngle.value = ((2 * Math.tan(fovY / 2)) / Math.max(1, drawSize.y)) ** 2

    envAge += dt
    if (envAge >= level.envEverySec || !envTarget) {
      const next = pmrem.fromScene(envScene, 0, 0.1, 100, { size: level.envSize })
      if (envTarget) envTarget.dispose()
      envTarget = next
      scene.environment = envTarget.texture
      envAge = 0
    }
    // the environment holds radiance / LUT_UNIT: bring it to the scene's units
    scene.environmentIntensity = exposure * LUT_UNIT

    // each sun follows the camera, its shadow snapped to its texels so it does not crawl
    centre.copy(camera.position)
    state.suns.forEach((sun, i) => {
      const l = suns[i]
      const up = sun.direction[1]
      const lit = up > -0.02 && sun.illuminance > 0
      l.visible = lit
      l.castShadow = lit
      l.color.setRGB(sun.color[0] * WHITE[0], sun.color[1] * WHITE[1], sun.color[2] * WHITE[2], THREE.LinearSRGBColorSpace)
      l.intensity = lit ? sun.illuminance * exposure : 0
      const texel = (2 * level.shadowExtent) / level.shadowMap
      const snap = (x) => Math.round(x / texel) * texel
      l.target.position.set(snap(centre.x), snap(centre.y), snap(centre.z))
      l.position.copy(l.target.position).addScaledVector(v3(sun.direction), 2 * level.shadowExtent)
      l.target.updateMatrixWorld()
    })
    // the wind's sand and the devils, from the same clock and weather
    const heat = heatAt(state)
    aerial.tSalt.value = saltation(state.weather.windSpeed)
    // inside a storm, its dust: 0.08 per metre at the ground at full strength, about 50 m of sight
    aerial.tAirStorm.value = 0.08 * state.weather.storm
    aerial.tAirGroundY.value = groundHeight(camera.position.x, camera.position.z)
    aerial.tWind.value.set(state.weather.wind[0], state.weather.wind[2])
    aerial.tTime.value = tSeconds % 3600
    const near = dustDevils(tSeconds, seed, heat, state.weather, [camera.position.x, camera.position.z])
      .sort((a, b) => Math.hypot(a.x - camera.position.x, a.z - camera.position.z) - Math.hypot(b.x - camera.position.x, b.z - camera.position.z))
    devils.update(near, tSeconds % 3600, groundHeight)
    wall.update(state, tSeconds, aerial.tAirGroundY.value, camera.position)
    // sand off the crests: from a fresh wind upward (Owen's flux), more in a storm
    plumes.update(Math.min(1, 1.6 * Math.sqrt(aerial.tSalt.value) + state.weather.storm), tSeconds, camera.position)

    // the brightest moon up
    const up = state.moons.filter((m) => m.direction[1] > 0).sort((a, b) => b.illuminance * b.direction[1] - a.illuminance * a.direction[1])[0]
    const sunsUp = state.suns.some((x) => x.direction[1] > 0)
    moonlight.visible = Boolean(up)
    if (up) {
      moonlight.color.setRGB(up.color[0] * WHITE[0], up.color[1] * WHITE[1], up.color[2] * WHITE[2], THREE.LinearSRGBColorSpace)
      moonlight.intensity = up.illuminance * exposure
      moonlight.castShadow = !sunsUp
      moonlight.target.position.copy(suns[0].target.position)
      moonlight.position.copy(moonlight.target.position).addScaledVector(v3(up.direction), 2 * level.shadowExtent)
      moonlight.target.updateMatrixWorld()
    }
    return state
  }

  function dispose() {
    devils.dispose()
    wall.dispose()
    plumes.dispose()
    scene.remove(dome, stars, moonlight, moonlight.target, ...suns, ...suns.map((l) => l.target))
    moonlight.shadow.map?.dispose()
    starGeo.dispose()
    starMaterial.dispose()
    for (const l of suns) l.shadow.map?.dispose()
    lut.dispose()
    envTarget?.dispose()
    pmrem.dispose()
    lutMaterial.dispose()
    domeMaterial.dispose()
    envMaterial.dispose()
    dome.geometry.dispose()
    if (scene.environment === envTarget?.texture) scene.environment = null
  }

  return {
    update,
    dispose,
    suns,
    dome,
    /** Aerial perspective for a ground or prop material (keeps its own onBeforeCompile); { ground: true } streams sand over it. */
    applyAir: (material, o) => applyAir(material, aerial, o),
    /** The ground's height, metres, where the devils and life stand: the land lane's tatooineGround. */
    setGround: (fn) => {
      groundHeight = fn
    },
    /**
     * Where sand blows off the dunes, once: either the land's own brink texture (`texture`: RG8,
     * R the brink share, G the slip face's facing; uv (0, 0) at `origin`, +x right, +z down), or,
     * with none, the mask found from the land's height (crests.js). The ground's height under the
     * plumes comes from `height`, setGround's by default.
     * @param {{ texture?: import('three').DataTexture, height?: (x: number, z: number) => number, origin: number[], size: number, res?: number }} o
     */
    setCrests: (o) => {
      const h = o.height ?? groundHeight
      const img = o.texture?.image
      plumes.setCrests(img?.data ? crestMaskFromTexture(img.data, img.width, o.origin, o.size, h, o.res ?? 1024) : crestMask(h, o.origin, o.size, o.res ?? 512))
    },
    aerialUniforms: aerial,
    /** The sand's heat and the shimmer's strength now (air/heat.js). */
    get heat() {
      return state ? heatAt(state) : null
    },
    get state() {
      return state
    },
    get ev100() {
      return ev
    },
    /** The sky table, for checks (its texels hold radiance / LUT_UNIT, the path's transmittance in alpha). */
    get table() {
      return lut
    },
  }
}
