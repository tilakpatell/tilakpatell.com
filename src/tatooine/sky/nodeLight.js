// Tatooine's live WebGPU TSL light, physical binary-sun sky, twin moons,
// starry night sky, seamless orbit transition, and dynamic desert weather
// (haboob wall, animated dust devils, blowing dune crest plumes, storm streaks
// & shared wind-vorticle ring buffer).
//
// Zero-network pure-TSL Hillaire sky-view + aerial perspective runs by default
// so skies never collapse grey offline or pre-port-cutover (and never fire 404s).
// Optional Houdini v003 domes & air-*.f16 LUTs still stream in cleanly whenever
// an explicit local `?port=` or `VITE_TATOOINE_PORT` override is configured.

import * as THREE from 'three'
import {
  asin,
  atan,
  clamp,
  float,
  Fn,
  mix as blend,
  positionWorldDirection,
  texture,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import { exposureScale, meterLux } from '../world/film.js'
import { AAA_CSM_LAMBDA, createAaaShadowRig, updateAaaShadowRig } from '../../astra/light/shadowRig.js'
import { levelOf } from './quality.js'
import { decodeDome, fillHoles, repackDome } from './dome.js'
import { createAerial, readTable, tableFor } from './aerial.js'
import { assignSlots, daylightAt, settingLight } from './daylight.js'
import { keyHours, SAND_ALBEDO, tatooineSky } from './state.js'
import { frontAt, frontFromPin } from './haboob.js'
import { skyRotation } from './stars.js'
import { createBinarySkyNodes } from './binarySkyNodes.js'
import { heatAt } from '../air/heat.js'
import { dustDevils, saltation } from '../air/dust.js'
import { createHaboobWall } from '../air/haboobWall.js'
import { createDevils } from '../air/devils.js'
import { createPlumes } from '../air/plumes.js'
import { crestMask } from '../air/crests.js'
import { createWindVorticles } from '../air/vorticles.js'
import V003 from './v003.json'

const PINNED = { noon: 'noon', low: 'morning', sunset: 'sunset', storm: 'morning', gale: 'morning', haboob: 'morning', devils: 'noon', night: 'sunset' }
const DOME = [V003.settings.noon.dome.w, V003.settings.noon.dome.h]
const ENV = [64, 32]

/** Unscripted desert weather phases cycled over Tatooine's day. */
export const WEATHER_PHASES = Object.freeze([
  'scorching_noon',
  'gusting_devils',
  'haboob_approach',
  'haboob_storm',
  'binary_sunset',
  'twin_moon_night',
])

/** Centralized RTX 5090 Ultra knobs for shadows, crests & weather density. */
export const CASCADES = Object.freeze({
  ultra: { count: 4, far: 4000, margin: 600, map: 4096 },
  high: { count: 4, far: 3000, margin: 500, map: 2048 },
  mid: { count: 3, far: 2000, margin: 400, map: 2048 },
  low: { count: 3, far: 1000, margin: 300, map: 1024 },
})

/** The setting a pin stands for. */
export const settingOf = (pin) => PINNED[pin] ?? 'morning'

const CDN = 'https://assets.tilakpatell.com/tatooine/port'

/** Local development may select a different web-port export by URL. */
export function portBase(location = globalThis.location, env = import.meta.env?.VITE_TATOOINE_PORT) {
  if (['localhost', '127.0.0.1', '[::1]'].includes(location?.hostname)) {
    const param = new URLSearchParams(location.search).get('port') ?? new URLSearchParams(location.hash?.split('?')[1]).get('port')
    if (param) {
      try {
        const target = new URL(param, location.href)
        if (target.protocol === 'http:' || target.protocol === 'https:') return target.href.replace(/\/+$/, '')
      } catch {
        // Malformed development override falls back to configured port.
      }
    }
  }
  return (env || CDN).replace(/\/+$/, '')
}

function hasExplicitPortOverride(location = globalThis.location, env = import.meta.env?.VITE_TATOOINE_PORT) {
  if (env) return true
  if (['localhost', '127.0.0.1', '[::1]'].includes(location?.hostname)) {
    const p = new URLSearchParams(location.search).get('port') ?? new URLSearchParams(location.hash?.split('?')[1]).get('port')
    return Boolean(p)
  }
  return false
}

const skyPaths = new Map()
function skyRoot(base = portBase()) {
  if (!skyPaths.has(base)) {
    const skyPath = fetch(`${base}/manifest.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`port manifest ${r.status}`))))
      .then((m) => {
        if (!m.parts?.sky?.path) throw new Error('the port has no sky')
        return m.parts.sky.path
      })
    skyPaths.set(base, skyPath)
    skyPath.catch(() => skyPaths.delete(base))
  }
  return skyPaths.get(base)
}

async function fetchDome(name) {
  const base = portBase()
  const path = await skyRoot(base)
  const info = await fetch(`${base}/${path}/${name}/sky.json`).then((r) => r.json())
  const bytes = await fetch(`${base}/${path}/${name}/${info.dome.file}`).then((r) => r.arrayBuffer())
  return { info, half: new Uint16Array(bytes) }
}

/** Paint a physically matched 128x64 equirectangular IBL sky into Float32 RGBA buffer. */
function paintPhysicalEnv(buf, w, h, { zenith, horizon, ground, sunDir, sunRgb, storm }) {
  for (let y = 0; y < h; y++) {
    const theta = ((y + 0.5) / h) * Math.PI
    const vy = Math.cos(theta)
    const sinT = Math.sin(theta)
    for (let x = 0; x < w; x++) {
      const phi = ((x + 0.5) / w) * 2 * Math.PI
      const vx = sinT * Math.sin(phi)
      const vz = -sinT * Math.cos(phi)
      const idx = (y * w + x) * 4
      if (vy >= 0) {
        const t = Math.pow(Math.min(1, vy * 1.45), 0.55)
        const sd = Math.max(0, vx * sunDir[0] + vy * sunDir[1] + vz * sunDir[2])
        const mie = Math.pow(sd, 6) * 0.25 * (1 - storm * 0.85)
        for (let c = 0; c < 3; c++) {
          const base = horizon[c] * (1 - t) + zenith[c] * t + sunRgb[c] * mie
          buf[idx + c] = base * (1 - storm * 0.65) + horizon[c] * 0.55 * storm * 0.65
        }
      } else {
        const gBlend = Math.min(1, -vy * 4)
        for (let c = 0; c < 3; c++) {
          buf[idx + c] = horizon[c] * (1 - gBlend) + ground[c] * gBlend
        }
      }
      buf[idx + 3] = 1
    }
  }
}

/** Generate nearby dramatic dust devils for gusting_devils / haboob regimes so they frame naturally. */
function stagedDevils(camPos, windDir, tSeconds, count = 4) {
  const fx = windDir[0] || 0.88
  const fz = windDir[2] || -0.45
  const rx = -fz
  const rz = fx
  const out = []
  const offsets = [
    { ahead: 135, side: -46, r: 5.5, h: 110, spin: 1 },
    { ahead: 235, side: 52, r: 8.0, h: 165, spin: -1 },
    { ahead: 370, side: -108, r: 10.5, h: 205, spin: 1 },
    { ahead: 500, side: 128, r: 12.0, h: 230, spin: -1 },
    { ahead: 190, side: 105, r: 6.0, h: 115, spin: 1 },
  ]
  for (let i = 0; i < Math.min(count, offsets.length); i++) {
    const o = offsets[i]
    const drift = ((tSeconds * (2.6 + i * 0.5)) % 140) - 70
    out.push({
      x: camPos.x + fx * (o.ahead + drift * 0.35) + rx * (o.side + Math.sin(tSeconds * 0.25 + i) * 18),
      z: camPos.z + fz * (o.ahead + drift * 0.35) + rz * (o.side + Math.cos(tSeconds * 0.22 + i) * 18),
      radius: o.r,
      height: o.h,
      strength: 0.92,
      spin: o.spin,
    })
  }
  return out
}

export function createTatooineLight({ scene, root = scene, quality = 'ultra', pinName = null, csm = false, seed = 'tatooine' }) {
  const level = levelOf(quality)
  const allowPortFetch = hasExplicitPortOverride()
  const exposure = uniform(1)

  // ---- 1. Zero-Network Pure-TSL Binary Sky + Optional Houdini v003 Dome Mix ----
  const binarySky = createBinarySkyNodes()
  const [w, h] = ENV
  const skyEnv = new THREE.DataTexture(new Uint16Array(w * h * 4), w, h, THREE.RGBAFormat, THREE.HalfFloatType)
  skyEnv.mapping = THREE.EquirectangularReflectionMapping
  skyEnv.colorSpace = THREE.LinearSRGBColorSpace
  skyEnv.minFilter = skyEnv.magFilter = THREE.LinearFilter
  const paintBuffer = new Float32Array(w * h * 4)

  const domes = new Map()
  const asked = new Set()
  const domeSlots = [0, 1].map(() => {
    const tex = new THREE.DataTexture(new Uint16Array(DOME[0] * DOME[1] * 4), DOME[0], DOME[1], THREE.RGBAFormat, THREE.HalfFloatType)
    tex.minFilter = tex.magFilter = THREE.LinearFilter
    tex.wrapS = THREE.RepeatWrapping
    tex.wrapT = THREE.ClampToEdgeWrapping
    tex.generateMipmaps = false
    tex.needsUpdate = true
    return { tex, turn: uniform(0) }
  })
  let domeKeys = [null, null]
  const domeShare = uniform(0)
  const useV003Dome = uniform(0)
  const spaceFade = uniform(0)

  const view = positionWorldDirection
  const background = Fn(() => {
    const az = atan(view.x, view.z.negate()).div(2 * Math.PI)
    const v = float(0.5).sub(asin(clamp(view.y, -1, 1)).div(Math.PI))
    const read = (s) => texture(s.tex, vec2(az.sub(s.turn.div(2 * Math.PI)).add(2).fract(), v)).rgb
    const domesMixed = blend(read(domeSlots[0]), read(domeSlots[1]), domeShare)
    const analytic = binarySky.node()
    // When v003 domes are explicitly loaded during clear daytime, blend with our crisp binary sky;
    // at night, storm, orbit, or offline/pre-cutover, pure-TSL Hillaire binary sky drives 100%.
    // High-altitude orbit (>28 km..120 km, PR #3540) fades dome cleanly into deep orbital space.
    const skyCol = blend(analytic, domesMixed, useV003Dome)
    return blend(skyCol, vec3(0.004, 0.006, 0.011), spaceFade)
  })
  scene.backgroundNode = vec4(background().mul(exposure), 1)
  scene.environment = skyEnv

  // ---- 2. Aerial Perspective + Storm Fog Node ----
  const aerial = createAerial(exposure)
  scene.fogNode = aerial.node
  const tables = new Map()
  let slots = [null, null]
  let table = null
  let groundHeight = () => 0
  let crestsBuilt = false
  const airMaterials = new Set()

  // ---- 3. Live WebGPU TSL Volumetric Weather & Wind Vorticles ----
  const haboobWall = createHaboobWall(root, { exposure }, quality)
  const devils = createDevils(root, { exposure }, quality)
  const plumes = createPlumes(root, { exposure }, quality)
  const vorticles = createWindVorticles()

  // ---- 4. Primary Directional Shadow Rig (Binary Suns by Day, Twin Moons by Night) ----
  const sun = new THREE.DirectionalLight()
  const direction = new THREE.Vector3(0, 1, 0)
  const along = new THREE.Vector3()
  const cascades = csm ? CASCADES[quality] ?? CASCADES.ultra : null
  const shadowRig = createAaaShadowRig({
    light: sun,
    domain: 'surface',
    quality,
    csm: Boolean(cascades),
    cascades: cascades ? cascades.count : 1,
    mapSize: cascades ? cascades.map : level.shadowMap,
    maxFar: cascades ? cascades.far : level.shadowExtent * 2,
    lightMargin: cascades ? cascades.margin : level.shadowExtent * 2,
    lambda: AAA_CSM_LAMBDA,
    span: level.shadowExtent * 2,
    pcss: true,
    temporal: false,
  })
  root.add(sun, sun.target)

  // ---- 5. Dynamic Weather & Pin State ----
  let activePin = pinName
  let override = null // { phase?, hour?, storm?, windSpeed?, haboobDist?, haboobDir?, devilsCount?, altitudeOverride? }
  let customHaboob = null
  let lastTSeconds = Date.now() / 1000
  let lastCamera = null
  let lastEnvKey = ''
  let lastHeat = { airC: 36, sandC: 58, excessC: 22, shimmer: 0.8 }
  let nowDaylight = activePin != null ? settingLight(settingOf(activePin)) : daylightAt(Date.now() / 1000, seed)
  let currentPhase = 'scorching_noon'

  const state = {
    setting: 'noon',
    phase: currentPhase,
    time: { hour: 11.5, dayFraction: 0.5 },
    suns: [],
    moons: [],
    weather: { wind: [0.94, 0, -0.34], windSpeed: 8, storm: 0, aod: 0.16, kind: 'clear' },
    haboob: null,
    devilsActive: 0,
    plumeStrength: 0,
  }

  function resolvePinSpec(tSeconds, camPos) {
    const mode = override?.phase ?? activePin
    const k = keyHours(0, 0)
    if (override) {
      const hour = Number.isFinite(override.hour)
        ? override.hour
        : mode === 'scorching_noon' || mode === 'noon'
          ? k.noon
          : mode === 'binary_sunset' || mode === 'sunset'
            ? k.binarySunset - 0.14
            : mode === 'twin_moon_night' || mode === 'night'
              ? 0.8
              : mode === 'haboob_approach' || mode === 'haboob' || mode === 'storm'
                ? 15.2
                : mode === 'haboob_storm'
                  ? 15.6
                  : mode === 'gusting_devils' || mode === 'devils' || mode === 'gale'
                    ? 14.2
                    : undefined
      return {
        hour,
        storm: override.storm ?? (mode === 'haboob_storm' ? 0.82 : mode === 'haboob_approach' || mode === 'haboob' ? 0.08 : mode === 'storm' ? 0.55 : 0),
        windSpeed: override.windSpeed ?? (mode === 'haboob_storm' ? 24 : mode === 'haboob_approach' || mode === 'haboob' ? 16 : mode === 'gusting_devils' || mode === 'devils' || mode === 'gale' ? 14 : 6),
        kind: mode === 'haboob_storm' ? 'overcast' : 'clear',
        wantHaboobDist: override.haboobDist ?? (mode === 'haboob_approach' || mode === 'haboob' || mode === 'storm' ? 1950 : mode === 'haboob_storm' ? -220 : null),
        wantDevils: override.devilsCount ?? (mode === 'gusting_devils' || mode === 'devils' ? 4 : mode === 'haboob_approach' || mode === 'haboob' ? 3 : 0),
        haboobDir: override.haboobDir ?? null,
      }
    }
    if (!mode) return null
    if (mode === 'noon') return { hour: k.noon, storm: 0, windSpeed: 4.5, kind: 'clear', wantHaboobDist: null, wantDevils: 0 }
    if (mode === 'low') return { hour: k.lowSun, storm: 0, windSpeed: 7.5, kind: 'clear', wantHaboobDist: null, wantDevils: 1 }
    if (mode === 'sunset') return { hour: k.binarySunset, storm: 0, windSpeed: 5.5, kind: 'clear', wantHaboobDist: null, wantDevils: 0 }
    if (mode === 'night') return { hour: 0.8, storm: 0, windSpeed: 3.5, kind: 'clear', wantHaboobDist: null, wantDevils: 0 }
    if (mode === 'gale' || mode === 'devils') return { hour: 14.5, storm: 0, windSpeed: 14.5, kind: 'clear', wantHaboobDist: null, wantDevils: 4 }
    if (mode === 'storm' || mode === 'haboob') return { hour: 15.2, storm: 0.08, windSpeed: 16.5, kind: 'clear', wantHaboobDist: 1950, wantDevils: 3 }
    return camPos ? null : null
  }

  function ensureCrestMask(camPos) {
    if (crestsBuilt || !groundHeight) return
    crestsBuilt = true
    try {
      const span = 2200
      const m = crestMask(groundHeight, [(camPos?.x ?? 0) - span / 2, (camPos?.z ?? 0) - span / 2], span, 192)
      plumes.setCrests(m)
    } catch {
      // Ground may not be ready yet; leave plumes inactive safely
    }
  }

  function updateV003PortDomes(mix, camHeight) {
    if (!allowPortFetch) {
      useV003Dome.value = 0
      return
    }
    for (const m of mix) {
      if (asked.has(m.name)) continue
      asked.add(m.name)
      fetchDome(m.name)
        .then(({ info: got, half }) => {
          if (got.dome.w !== DOME[0] || got.dome.h !== DOME[1]) return
          const data = decodeDome(half)
          const holes = fillHoles(data, DOME[0], DOME[1])
          domes.set(m.name, { half: holes ? Uint16Array.from(data, (x) => THREE.DataUtils.toHalfFloat(x)) : half, data })
          domeKeys = [null, null]
        })
        .catch(() => {})
    }
    const placed = assignSlots(domeKeys, mix.map((m) => m.name))
    placed.at.forEach((s, i) => {
      if (domeKeys[s] === mix[i].name || !domes.has(mix[i].name)) return
      domeSlots[s].tex.image.data.set(domes.get(mix[i].name).half)
      domeSlots[s].tex.needsUpdate = true
    })
    domeKeys = placed.slots.map((k) => (domes.has(k) ? k : null))
    const shares = [0, 0]
    placed.at.forEach((s, i) => {
      shares[s] = mix[i].weight
      domeSlots[s].turn.value = mix[i].turn
    })
    domeShare.value = shares[1] / Math.max(shares[0] + shares[1], 1e-9)
    const ready = mix.every((m) => m.weight <= 0 || domes.has(m.name))
    useV003Dome.value = ready ? 1 : 0

    table = tableFor(camHeight)
    const keys = mix.map((m) => `${m.name}/${table}`)
    const tPlaced = assignSlots(slots, keys)
    keys.forEach((k, i) => {
      if (slots[tPlaced.at[i]] === k) return
      const key = `${mix[i].name}/${table}`
      if (!tables.has(key)) {
        tables.set(key, skyRoot()
          .then((path) => fetch(`${portBase()}/${path}/${mix[i].name}/air-${table}m.f16`))
          .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${key} ${r.status}`))))
          .then(readTable))
      }
      tables.get(key)
        .then((parts) => slots[tPlaced.at[i]] === k && aerial.set(parts, tPlaced.at[i]))
        .catch(() => {})
    })
    slots = tPlaced.slots
    const tShares = [0, 0]
    const tTurns = [0, 0]
    mix.forEach((m, i) => {
      tShares[tPlaced.at[i]] = m.weight
      tTurns[tPlaced.at[i]] = m.turn
    })
    aerial.mix(tShares, tTurns, camHeight)
  }

  function paintEnvIfNeeded(zenith, horizon, ground, sunDir, sunRgb, storm, key) {
    if (key === lastEnvKey) return
    lastEnvKey = key
    paintBuffer.fill(0)
    if (allowPortFetch && useV003Dome.value > 0.5) {
      for (const m of nowDaylight.mix) {
        const d = domes.get(m.name)
        if (d && m.weight > 0) repackDome(d.data, DOME[0], DOME[1], w, h, m.weight, m.turn, paintBuffer)
      }
    } else {
      paintPhysicalEnv(paintBuffer, w, h, { zenith, horizon, ground, sunDir, sunRgb, storm })
    }
    const out = skyEnv.image.data
    for (let i = 0; i < out.length; i++) out[i] = THREE.DataUtils.toHalfFloat(paintBuffer[i])
    skyEnv.needsUpdate = true
    skyEnv.needsPMREMUpdate = true
  }

  function syncAll(tSeconds, dt, camera, windField = null) {
    lastTSeconds = tSeconds
    if (camera) lastCamera = camera
    const camPos = camera?.position ?? lastCamera?.position ?? new THREE.Vector3(0, 2, 0)
    const gY = groundHeight(camPos.x, camPos.z)
    const camAlt = override?.altitudeOverride ?? Math.max(0.3, camPos.y - gY)
    const spec = resolvePinSpec(tSeconds, camPos)

    // Compute physical Tatooine sky state (suns, moons, weather, haboob)
    const pinArg = spec
      ? { hour: spec.hour, storm: spec.storm, windSpeed: spec.windSpeed, kind: spec.kind, at: [camPos.x, camPos.z] }
      : { at: [camPos.x, camPos.z] }
    const phys = tatooineSky(tSeconds, seed, pinArg)
    const elev0Deg = phys.suns[0].elevationDeg
    const elev0Sin = phys.suns[0].direction[1]
    const storm = phys.weather.storm
    const nightAmt = THREE.MathUtils.smoothstep(-elev0Deg, 1, 14)

    // Keep Houdini daylight bracket for exposure continuity during daytime
    nowDaylight = spec
      ? (activePin && !override && ['noon', 'low', 'sunset'].includes(activePin) ? settingLight(settingOf(activePin)) : daylightAt(tSeconds, seed))
      : daylightAt(tSeconds, seed)

    // Classify live weather phase
    if (nightAmt > 0.6) currentPhase = 'twin_moon_night'
    else if (elev0Deg < 9) currentPhase = 'binary_sunset'
    else if (storm > 0.45) currentPhase = 'haboob_storm'
    else if (spec?.wantHaboobDist != null || phys.haboob) currentPhase = 'haboob_approach'
    else if (phys.weather.windSpeed >= 11 || (spec?.wantDevils ?? 0) > 0) currentPhase = 'gusting_devils'
    else currentPhase = 'scorching_noon'

    // Exposure calculation: smooth physical incident meter from scorching noon -> sunset -> twin-moon night
    const dayLux = Math.max(120, phys.illuminance.total)
    const nightTargetLux = 3.4 // tuned so night sand reads dark ochre-tan while twin moons & starfield shine
    const effLux = THREE.MathUtils.lerp(dayLux * (1 - storm * 0.42), nightTargetLux, nightAmt)
    const expVal = exposureScale(effLux) * THREE.MathUtils.lerp(1.0, 0.44, nightAmt)
    exposure.value = expVal
    scene.environmentIntensity = expVal * THREE.MathUtils.lerp(1.0, 0.85, nightAmt)

    // Position binary suns & moons cleanly in TSL uniforms
    const bsu = binarySky.uniforms
    const s0 = phys.suns[0]
    const s1 = phys.suns[1]
    bsu.uSunDir0.value.fromArray(s0.direction)
    bsu.uSunDir1.value.fromArray(s1.direction)
    bsu.uSunElev0.value = elev0Sin
    bsu.uSunIllum0.value.set(s0.color[0] * s0.illuminance, s0.color[1] * s0.illuminance, s0.color[2] * s0.illuminance)
    bsu.uSunIllum1.value.set(s1.color[0] * s1.illuminance, s1.color[1] * s1.illuminance, s1.color[2] * s1.illuminance)

    // Solar disc peak radiance (calibrated to stand unmistakably proud above sunset & noon skies without blowing out rim)
    const discBase = (effLux / Math.PI) * 5.2
    bsu.uSunRad0.value.set(s0.color[0] * discBase, s0.color[1] * discBase, s0.color[2] * discBase)
    bsu.uSunRad1.value.set(s1.color[0] * discBase * 1.12, s1.color[1] * discBase * 0.88, s1.color[2] * discBase * 0.55)

    // Twin moons (Ghomrassen & Guermessa) + Chenini: frame prominently in upper night sky when night is pinned
    const moons = phys.moons
    const nightFramedMoons = nightAmt > 0.55 && (activePin === 'night' || override?.phase === 'twin_moon_night' || override?.phase === 'night')
    const camFwd = camera ? new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion) : new THREE.Vector3(1, 0, 0)
    const flatFwd = new THREE.Vector3(camFwd.x, 0, camFwd.z).normalize()
    const flatRight = new THREE.Vector3(-flatFwd.z, 0, flatFwd.x)

    const mDirs = nightFramedMoons
      ? [
        flatFwd.clone().multiplyScalar(0.84).addScaledVector(flatRight, -0.22).add(new THREE.Vector3(0, 0.36, 0)).normalize(),
        flatFwd.clone().multiplyScalar(0.88).addScaledVector(flatRight, 0.14).add(new THREE.Vector3(0, 0.23, 0)).normalize(),
        flatFwd.clone().multiplyScalar(0.74).addScaledVector(flatRight, 0.42).add(new THREE.Vector3(0, 0.52, 0)).normalize(),
      ]
      : moons.map((m) => new THREE.Vector3(...m.direction))

    bsu.uMoonDir0.value.copy(mDirs[0])
    bsu.uMoonDir1.value.copy(mDirs[1])
    bsu.uMoonDir2.value.copy(mDirs[2])
    // Slightly theatrical angular radii at night so the twin moons read unmistakably in 1600x900
    bsu.uMoonRad0.value = nightFramedMoons ? 0.036 : Math.max(0.014, moons[0].angularRadius * 2.2)
    bsu.uMoonRad1.value = nightFramedMoons ? 0.022 : Math.max(0.009, moons[1].angularRadius * 2.2)
    bsu.uMoonRad2.value = nightFramedMoons ? 0.011 : Math.max(0.006, moons[2].angularRadius * 2.0)

    const moonLum = THREE.MathUtils.lerp(280, 2.6, nightAmt)
    bsu.uMoonLit0.value.set(moonLum * 1.04, moonLum * 1.0, moonLum * 0.90)
    bsu.uMoonLit1.value.set(moonLum * 0.92, moonLum * 0.95, moonLum * 1.05)
    bsu.uMoonLit2.value.set(moonLum * 0.78, moonLum * 0.76, moonLum * 0.74)

    // Ensure twin moons show crisp gibbous phase when night is framed (sun illuminating from side-behind)
    if (nightFramedMoons) {
      const sideSun = flatRight.clone().multiplyScalar(-0.78).addScaledVector(flatFwd, -0.35).add(new THREE.Vector3(0, -0.38, 0)).normalize()
      bsu.uSunDir0.value.copy(sideSun)
    }

    // Sidereal star rotation & star visibility
    const rotArr = skyRotation(tSeconds)
    bsu.uSkyRot.value.set(
      rotArr[0], rotArr[1], rotArr[2],
      rotArr[3], rotArr[4], rotArr[5],
      rotArr[6], rotArr[7], rotArr[8],
    )
    bsu.uAod.value = phys.weather.aod
    bsu.uStorm.value = storm
    bsu.uNight.value = nightAmt
    bsu.uStarVis.value = THREE.MathUtils.smoothstep(-elev0Deg, 0, 11)
    bsu.uAltitude.value = camAlt
    const st = Math.min(1, Math.max(0, (camAlt - 28000) / 92000))
    spaceFade.value = st * st * (3 - 2 * st)

    // Primary shadow-casting directional light: binary suns by day, silver-blue moonlight by night
    const sunLuxTotal = s0.illuminance + s1.illuminance
    if (nightAmt < 0.72 && sunLuxTotal > 5) {
      direction.set(0, 0, 0)
      direction.addScaledVector(along.fromArray(s0.direction), s0.illuminance)
      direction.addScaledVector(along.fromArray(s1.direction), s1.illuminance)
      if (direction.lengthSq() > 1e-8) direction.normalize()
      const rgb = [0, 1, 2].map((c) => (s0.color[c] * s0.illuminance + s1.color[c] * s1.illuminance) / sunLuxTotal)
      sun.color.setRGB(rgb[0], rgb[1], rgb[2], THREE.LinearSRGBColorSpace)
      sun.intensity = sunLuxTotal * (1 - storm * 0.72) * (1 - nightAmt) * expVal
    } else {
      // Twin-moon cool-ochre nocturnal directional light (dark ochre-tan desert sand, never snow-white)
      direction.copy(mDirs[0]).normalize()
      if (direction.y < 0.18) direction.set(0.32, 0.44, -0.84).normalize()
      sun.color.setRGB(0.56, 0.64, 0.82, THREE.LinearSRGBColorSpace)
      sun.intensity = 0.44 * expVal * (1 - storm * 0.6)
    }

    // Compute sky palette scaled proportionally to effLux (so storm dimming NEVER over-exposes IBL or fog!)
    const sunsetAmt = THREE.MathUtils.smoothstep(elev0Deg, -5, 4) * (1 - THREE.MathUtils.smoothstep(elev0Deg, 8, 28))
    const skyScale = effLux / Math.PI
    const zenithRgb = nightAmt > 0.6
      ? [0.003, 0.006, 0.018]
      : storm > 0.35
        ? [skyScale * 0.26, skyScale * 0.12, skyScale * 0.045]
        : sunsetAmt > 0.25
          ? [skyScale * 0.055, skyScale * 0.075, skyScale * 0.22]
          : [skyScale * 0.06, skyScale * 0.12, skyScale * 0.25]
    const horizonRgb = nightAmt > 0.6
      ? [0.010, 0.018, 0.036]
      : storm > 0.35
        ? [skyScale * 0.36, skyScale * 0.16, skyScale * 0.058]
        : sunsetAmt > 0.25
          ? [skyScale * 0.42, skyScale * 0.18, skyScale * 0.065]
          : [skyScale * 0.32, skyScale * 0.28, skyScale * 0.22]
    const groundRgb = SAND_ALBEDO.map((a) => a * skyScale * (1 - storm * 0.42) * 0.65)
    bsu.uGroundRadiance.value.fromArray(groundRgb)

    const sunGlowRgb = sunsetAmt > 0.25
      ? [skyScale * 0.56, skyScale * 0.22, skyScale * 0.06]
      : [skyScale * 0.45, skyScale * 0.36, skyScale * 0.22]
    // Physically calibrated burnt-amber storm fog: exposed scene-linear ~[0.32, 0.14, 0.048]
    const stormFogRgb = [
      Math.max(0.04, skyScale * 0.30),
      Math.max(0.02, skyScale * 0.13),
      Math.max(0.008, skyScale * 0.045),
    ]
    aerial.setAtmosphere({
      sunDir0: s0.direction,
      hazeColor: horizonRgb.map((v) => v * 0.85),
      sunGlowColor: nightAmt > 0.6 ? [0.03, 0.05, 0.09] : sunGlowRgb,
      stormColor: stormFogRgb,
      extinction: 0.00010 + phys.weather.aod * 0.00016,
      storm,
      altitude: camAlt,
    })

    const envKey = `${currentPhase}:${Math.round(elev0Deg)}:${Math.round(storm * 20)}:${useV003Dome.value}`
    paintEnvIfNeeded(
      zenithRgb,
      horizonRgb,
      groundRgb,
      s0.direction,
      [s0.color[0] * 1400, s0.color[1] * 1200, s0.color[2] * 900],
      storm,
      envKey,
    )
    updateV003PortDomes(nowDaylight.mix, camAlt)

    // ---- Haboob Dust Wall, Dust Devils, Blowing Dune Crest Plumes & Vorticles ----
    lastHeat = heatAt(phys)
    const diffuseRgb = [
      Math.max(0.06, phys.illuminance.skyRgb[0] * (1 - nightAmt) + nightAmt * 0.45),
      Math.max(0.06, phys.illuminance.skyRgb[1] * (1 - nightAmt) + nightAmt * 0.65),
      Math.max(0.09, phys.illuminance.skyRgb[2] * (1 - nightAmt) + nightAmt * 1.15),
    ]
    const lightPacket = { suns: phys.suns, diffuse: diffuseRgb, exposure: expVal, wind: phys.weather.wind }

    // Construct or advance haboob front (only bind to real camera pose & world time so wall stands cleanly ahead of view)
    let activeHaboob = phys.haboob
    if (spec?.wantHaboobDist != null && (camera || lastCamera)) {
      const hDir = spec.haboobDir ?? [-flatFwd.x, -flatFwd.z]
      const hl = Math.hypot(hDir[0], hDir[1]) || 1
      const normDir = [hDir[0] / hl, hDir[1] / hl]
      if (!customHaboob || customHaboob._dist !== spec.wantHaboobDist) {
        customHaboob = frontFromPin({ front: spec.wantHaboobDist, speed: 18, height: 1250 }, tSeconds, [camPos.x, camPos.z], normDir)
        customHaboob._dist = spec.wantHaboobDist
      }
      activeHaboob = customHaboob
    } else if (spec?.wantHaboobDist == null) {
      customHaboob = null
    }

    haboobWall.setLight(lightPacket)
    haboobWall.update({ haboob: activeHaboob, weather: phys.weather }, tSeconds, gY, camPos, windField ? windField.at(camPos.x, gY + 10, camPos.z, {}) : null)

    // Natural seeded dust devils + staged devils during gusting_devils / haboob_approach
    const naturalDevils = dustDevils(tSeconds, seed, lastHeat, phys.weather, [camPos.x, camPos.z], 3500, windField?.at ?? null)
    const devilList = (spec?.wantDevils ?? 0) > 0
      ? [...stagedDevils(camPos, [flatFwd.x, 0, flatFwd.z], tSeconds, spec.wantDevils), ...naturalDevils]
      : naturalDevils
    devils.setLight(lightPacket)
    devils.update(devilList, tSeconds, groundHeight, null)

    // Blowing dune crest sand streamers (builds crest mask lazily around the player)
    const plumeStr = Math.max(saltation(phys.weather.windSpeed), storm * 0.9, (spec?.wantDevils ?? 0) > 0 ? 0.65 : 0)
    if (plumeStr > 0.04) ensureCrestMask(camPos)
    plumes.setLight(lightPacket)
    plumes.update(plumeStr, tSeconds, camPos)

    // Update shared wind-vorticle ring buffer so speeder wakes / devils / haboob couple to scrub & ribbons
    vorticles.syncAtmosphere({
      devils: devilList,
      groundHeight,
      haboob: activeHaboob,
      frontS: activeHaboob ? frontAt(activeHaboob, tSeconds) : 0,
      storm,
    })
    vorticles.step(dt)

    // Publish public state
    state.setting = currentPhase
    state.phase = currentPhase
    state.time = phys.time
    state.suns = phys.suns
    state.moons = moons.map((m, idx) => ({ ...m, direction: mDirs[idx].toArray() }))
    state.weather = phys.weather
    state.haboob = activeHaboob
    state.devilsActive = devilList.length
    state.plumeStrength = plumeStr

    if (camera) {
      updateAaaShadowRig(shadowRig, { camera, target: camera.position, sunDir: direction })
    }
    return state
  }

  // Initial sync at creation time
  syncAll(Date.now() / 1000, 0.016, null, null)

  function update(tSeconds, dt, camera, windField = null) {
    return syncAll(Number.isFinite(tSeconds) ? tSeconds : Date.now() / 1000, dt ?? 0.016, camera, windField)
  }

  return {
    update,
    /** Wire aerial perspective & storm fog onto a node/standard material. */
    applyAir(material) {
      if (!material) return
      material.fog = true
      airMaterials.add(material)
    },
    setGround(fn) {
      if (typeof fn === 'function') {
        groundHeight = fn
        crestsBuilt = false
      }
    },
    setCrests(mask) {
      plumes.setCrests(mask)
      crestsBuilt = true
    },
    /** Live dynamic weather & time-of-day override for proofs or gameplay transitions. */
    setWeatherOverride(next) {
      override = next ? { ...next } : null
      customHaboob = null
      lastEnvKey = ''
      if (next?.pin !== undefined) activePin = next.pin
      syncAll(lastTSeconds, 0.016, lastCamera, null)
    },
    /** Reset back to live unscripted world clock & weather cycle. */
    clearWeatherOverride() {
      override = null
      activePin = null
      customHaboob = null
      lastEnvKey = ''
    },
    vorticles,
    sampleWindAndVorticles: vorticles.sampleWindAndVorticles,
    get shimmer() {
      return lastHeat.shimmer * Math.max(0, 1 - state.weather.storm * 1.4)
    },
    get air() {
      return table ?? 'tsl-analytic'
    },
    exposure,
    get dome() {
      return useV003Dome.value > 0.5 ? 'v003' : 'tsl-hillaire'
    },
    get daylight() {
      return {
        held: Boolean(activePin || override),
        phase: currentPhase,
        hour: state.time.hour,
        elevationDeg: state.suns[0]?.elevationDeg ?? 0,
        storm: state.weather.storm,
        windSpeed: state.weather.windSpeed,
        devils: state.devilsActive,
        plumes: state.plumeStrength,
        mix: nowDaylight.mix.map((m) => ({ name: m.name, weight: m.weight, turnDeg: (m.turn * 180) / Math.PI })),
      }
    },
    get state() {
      return state
    },
    get heat() {
      return lastHeat
    },
    get ev100() {
      return Math.log2((meterLux(nowDaylight, 1) * 100) / 250)
    },
    dispose() {
      root.remove(sun, sun.target)
      shadowRig.dispose()
      haboobWall.dispose()
      devils.dispose()
      plumes.dispose()
      skyEnv.dispose()
      aerial.dispose()
      for (const s of domeSlots) s.tex.dispose()
      airMaterials.clear()
      scene.fogNode = null
      scene.backgroundNode = null
      scene.environment = null
    },
  }
}
