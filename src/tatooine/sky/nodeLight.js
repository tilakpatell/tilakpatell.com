// The light on the node renderer: Houdini's sky v003 (tat-weather, exported
// by web-port) as the scene's suns, sky and exposure. The two suns are
// directional lights at their v003 directions and colours (the brighter casts);
// the dome is the background and the environment, the suns' discs drawn on it;
// the camera's incident meter (world/film.js, camera.meter_lux) sets one
// exposure that every light and the sky carry, so the scene pass holds exposed
// scene-linear values (18% grey at 0.18) for the film in the post chain.
//
// The setting is a proof's pin (noon; low -> morning; sunset) or morning, the
// cameras' default. The air (aerialShader.js, shimmer, dust, devils, plumes,
// the haboob's wall) is GLSL and stays off here until it is ported to TSL
// nodes: applyAir is a no-op.

import * as THREE from 'three'
import { dot, equirectUV, Fn, positionWorldDirection, smoothstep, texture, uniform, uniformArray, vec3, vec4 } from 'three/tsl'
import { exposureScale, meterLux } from '../world/film.js'
import { levelOf } from './quality.js'
import { equirectDirection, repackDome, sh9Radiance } from './dome.js'
import { createAerial, readTable, tableFor } from './aerial.js'
import V003 from './v003.json'

const PINNED = { noon: 'noon', low: 'morning', sunset: 'sunset', storm: 'morning', gale: 'morning', night: 'sunset' }
const DOME = [256, 128]

/** The setting a pin stands for. */
export const settingOf = (pin) => PINNED[pin] ?? 'morning'

/** The port's base: web-port's static server in development, the bucket later. */
export const portBase = () => (import.meta.env?.VITE_TATOOINE_PORT ?? 'http://localhost:5178').replace(/\/$/, '')

// the sky's folder in the port, from its manifest, asked once
let skyPath = null
function skyRoot() {
  if (!skyPath) {
    skyPath = fetch(`${portBase()}/manifest.json`)
      .then((r) => r.json())
      .then((m) => {
        if (!m.parts?.sky?.path) throw new Error('the port has no sky')
        return m.parts.sky.path
      })
    skyPath.catch(() => (skyPath = null))
  }
  return skyPath
}

async function fetchDome(name) {
  const base = portBase()
  const path = await skyRoot()
  const info = await fetch(`${base}/${path}/${name}/sky.json`).then((r) => r.json())
  const bytes = await fetch(`${base}/${path}/${name}/${info.dome.file}`).then((r) => r.arrayBuffer())
  return { info, half: new Uint16Array(bytes) }
}

export function createTatooineLight({ scene, root = scene, quality = 'high', pinName = null }) {
  const level = levelOf(quality)
  const name = settingOf(pinName)
  const setting = V003.settings[name]
  const info = { levelLux: setting.levelLux, skyOnLevelLux: setting.skyOnLevelLux, sunsOnLevelLux: setting.sunsOnLevelLux, meterEvComp: setting.meterEvComp }
  // the camera in the sun: the land's shade at the camera (lit 0) comes with site-terrain's shade map
  const exposure = uniform(exposureScale(meterLux(info, 1)))

  // the sky: the dome when the port serves it, its harmonics till then
  const [w, h] = DOME
  const fill = new Float32Array(w * h * 4)
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const l = sh9Radiance(setting.sh9, equirectDirection((i + 0.5) / w, (j + 0.5) / h))
    fill.set([l[0], l[1], l[2], 1], (j * w + i) * 4)
  }
  const sky = new THREE.DataTexture(fill, w, h, THREE.RGBAFormat, THREE.FloatType)
  sky.mapping = THREE.EquirectangularReflectionMapping
  sky.colorSpace = THREE.LinearSRGBColorSpace
  sky.minFilter = sky.magFilter = THREE.LinearFilter
  sky.needsUpdate = true
  let dome = 'harmonics'
  fetchDome(name)
    .then(({ info: got, half }) => {
      sky.image.data.set(repackDome(half, got.dome.w, got.dome.h, w, h))
      sky.needsUpdate = true
      sky.needsPMREMUpdate = true
      dome = 'v003'
    })
    .catch((e) => console.warn(`tatooine sky: ${e.message}; the sky from its harmonics`))

  // the suns' discs on the dome: each its radiance over its solid angle, limb-darkened a little
  const sunDir = uniformArray(setting.suns.map((s) => new THREE.Vector3(...s.direction)), 'vec3')
  const sunL = uniformArray(setting.suns.map((s) => {
    const r = (s.angularRadiusDeg * Math.PI) / 180
    return new THREE.Vector3(...s.rgbLux).multiplyScalar(1 / (Math.PI * r * r))
  }), 'vec3')
  const sunCos = Math.cos((setting.suns[0].angularRadiusDeg * Math.PI) / 180)
  const view = positionWorldDirection
  const discs = Fn(() => {
    const sum = vec3(0).toVar()
    for (let i = 0; i < setting.suns.length; i++) {
      const c = dot(view, sunDir.element(i))
      const edge = smoothstep(sunCos - 2e-6, sunCos + 2e-6, c)
      sum.addAssign(sunL.element(i).mul(edge))
    }
    return sum
  })
  scene.backgroundNode = vec4(texture(sky, equirectUV(view)).rgb.add(discs()).mul(exposure), 1)
  scene.environment = sky

  // the air between the camera and the land: the setting's table for the camera's height, as it comes
  const aerial = createAerial(exposure)
  scene.fogNode = aerial.node
  const tables = new Map()
  let table = null, groundHeight = () => 0
  const want = (height) => {
    const t = tableFor(height)
    if (t === table) return
    table = t
    if (!tables.has(t)) {
      tables.set(t, skyRoot()
        .then((path) => fetch(`${portBase()}/${path}/${name}/air-${t}m.f16`))
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`air-${t}m: ${r.status}`))))
        .then(readTable))
    }
    tables.get(t).then((parts) => table === t && aerial.set(parts)).catch((e) => console.warn(`tatooine air: ${e.message}`))
  }
  scene.environmentIntensity = exposure.value

  // the two suns: the brighter casts
  const order = setting.suns.map((s, i) => [s.normalLux, i]).sort((a, b) => b[0] - a[0]).map(([, i]) => i)
  const suns = setting.suns.map((s, i) => {
    const l = new THREE.DirectionalLight()
    const lux = s.normalLux
    l.color.setRGB(s.rgbLux[0] / lux, s.rgbLux[1] / lux, s.rgbLux[2] / lux, THREE.LinearSRGBColorSpace)
    l.intensity = lux * exposure.value
    l.castShadow = i === order[0]
    if (l.castShadow) {
      l.shadow.mapSize.set(level.shadowMap, level.shadowMap)
      const e = level.shadowExtent
      Object.assign(l.shadow.camera, { left: -e, right: e, top: e, bottom: -e, near: 1, far: 8 * e })
      l.shadow.bias = -0.0002
      l.shadow.normalBias = 0.05
    }
    l.userData.direction = new THREE.Vector3(...s.direction)
    root.add(l, l.target)
    return l
  })

  const centre = new THREE.Vector3()
  function update(_tSeconds, _dt, camera) {
    if (!camera) return state
    centre.copy(camera.position)
    want(camera.position.y - groundHeight(camera.position.x, camera.position.z))
    for (const l of suns) {
      const texel = (2 * level.shadowExtent) / level.shadowMap
      const snap = (x) => Math.round(x / texel) * texel
      l.target.position.set(snap(centre.x), snap(centre.y), snap(centre.z))
      l.position.copy(l.target.position).addScaledVector(l.userData.direction, 4 * level.shadowExtent)
      l.target.updateMatrixWorld()
    }
    return state
  }

  const state = {
    setting: name,
    time: { hour: { morning: 8, noon: 11.5, sunset: 19.5 }[name] },
    suns: setting.suns.map((s) => ({ direction: s.direction, color: s.rgbLux.map((c) => c / s.normalLux), illuminance: s.normalLux })),
    weather: { wind: [0, 0, 0], windSpeed: 0, storm: 0 },
  }

  return {
    update,
    applyAir() {},
    setGround(fn) {
      groundHeight = fn
    },
    get air() {
      return table
    },
    exposure,
    get dome() {
      return dome
    },
    get state() {
      return state
    },
    get heat() {
      return null
    },
    get ev100() {
      return Math.log2((meterLux(info, 1) * 100) / 250)
    },
    dispose() {
      for (const l of suns) {
        root.remove(l, l.target)
        l.shadow.map?.dispose()
      }
      sky.dispose()
      aerial.dispose()
      scene.fogNode = null
      scene.backgroundNode = null
      scene.environment = null
    },
  }
}
