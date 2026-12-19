// The light on the node renderer: Houdini's sky v003 (tat-weather, exported
// by web-port) as the scene's suns, sky, air and exposure. The two suns light
// as one directional light casting through cascades; the dome is the
// background and the environment, the suns' discs drawn on it; the air is
// Houdini's aerial tables (aerial.js); the camera's incident meter
// (world/film.js, camera.meter_lux) sets one exposure that every light and the
// sky carry, so the scene pass holds exposed scene-linear values (18% grey at
// 0.18) for the film in the post chain.
//
// A proof's pin (noon; low -> morning; sunset) or a shot holds one setting as
// Houdini lit it. Otherwise the light runs with the world's clock
// (daylight.js): the suns where they stand, and the two settings either side
// of Tatoo I mixed and turned round to it in the dome, the air and the meter.
// The GLSL air effects (dust, devils, plumes, the haboob's wall) stay off
// until they are ported to TSL: applyAir is a no-op.

import * as THREE from 'three'
import { asin, atan, clamp, dot, equirectUV, float, Fn, mix as blend, positionWorldDirection, smoothstep, texture, uniform, uniformArray, vec2, vec3, vec4 } from 'three/tsl'
import { exposureScale, meterLux } from '../world/film.js'
import { CSMShadowNode } from 'three/addons/csm/CSMShadowNode.js'
import { levelOf } from './quality.js'
import { decodeDome, fillHoles, harmonicsDome, repackDome } from './dome.js'
import { createAerial, readTable, tableFor } from './aerial.js'
import { assignSlots, daylightAt, settingLight } from './daylight.js'
import V003 from './v003.json'

const PINNED = { noon: 'noon', low: 'morning', sunset: 'sunset', storm: 'morning', gale: 'morning', night: 'sunset' }
// Houdini's domes' size (v003's sky.json) and the painted environment's
const DOME = [V003.settings.noon.dome.w, V003.settings.noon.dome.h]
const ENV = [128, 64]
// the sun's cascades by quality: how many, how far (m), the margin behind them (m) and each map's size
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
        // A malformed development override falls back to the configured port.
      }
    }
  }
  return (env || CDN).replace(/\/+$/, '')
}

// the sky's folder in the port, from its manifest, asked once
const skyPaths = new Map()
function skyRoot(base = portBase()) {
  if (!skyPaths.has(base)) {
    const skyPath = fetch(`${base}/manifest.json`)
      .then((r) => r.json())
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

export function createTatooineLight({ scene, root = scene, quality = 'high', pinName = null, csm = false, seed = 'tatooine' }) {
  const level = levelOf(quality)
  // a pin or a shot holds its setting; else the day runs
  const held = pinName != null ? settingLight(settingOf(pinName)) : null
  let now = held ?? daylightAt(Date.now() / 1000, seed)
  const exposure = uniform(1)

  // The sky. The background reads the mixed settings' domes on the GPU at their own size, in
  // Houdini's layout, each turned to the suns; the environment is the same mix painted small
  // on the CPU (a setting's harmonics until its dome comes), and the background shows that
  // painted sky until both domes are in. Halves throughout, so the samplers filter.
  const [w, h] = ENV
  const sky = new THREE.DataTexture(new Uint16Array(w * h * 4), w, h, THREE.RGBAFormat, THREE.HalfFloatType)
  sky.mapping = THREE.EquirectangularReflectionMapping
  sky.colorSpace = THREE.LinearSRGBColorSpace
  sky.minFilter = sky.magFilter = THREE.LinearFilter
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
  const native = uniform(0)
  let painted = null
  const paint = (mix) => {
    for (const m of mix) {
      if (asked.has(m.name)) continue
      asked.add(m.name)
      fetchDome(m.name)
        .then(({ info: got, half }) => {
          if (got.dome.w !== DOME[0] || got.dome.h !== DOME[1]) throw new Error(`the ${m.name} dome is ${got.dome.w} x ${got.dome.h}, not ${DOME.join(' x ')}`)
          // the export loses the texels round a sun that overflow its halves: filled along their rows
          const data = decodeDome(half)
          const holes = fillHoles(data, DOME[0], DOME[1])
          if (holes) console.warn(`tatooine sky: the ${m.name} dome had ${holes} black texels round its suns; filled`)
          domes.set(m.name, { half: holes ? Uint16Array.from(data, (x) => THREE.DataUtils.toHalfFloat(x)) : half, data })
          domeKeys = [null, null]
          painted = null
        })
        .catch((e) => console.warn(`tatooine sky: ${e.message}; the ${m.name} sky from its harmonics`))
    }
    // the background's two domes, each in its slot while it stays in the mix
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
    native.value = mix.every((m) => m.weight <= 0 || domes.has(m.name)) ? 1 : 0
    // the environment painted again when the mix moves a fifth of a per cent or the suns a quarter of a degree
    const key = mix.map((m) => `${m.name} ${(m.weight * 500).toFixed(0)} ${((m.turn * 720) / Math.PI).toFixed(0)} ${domes.has(m.name)}`).join('|')
    if (key === painted) return
    painted = key
    paintBuffer.fill(0)
    for (const m of mix) {
      if (m.weight <= 0) continue
      const d = domes.get(m.name)
      if (d) repackDome(d.data, DOME[0], DOME[1], w, h, m.weight, m.turn, paintBuffer)
      else harmonicsDome(V003.settings[m.name].sh9, w, h, m.weight, m.turn, paintBuffer)
    }
    const out = sky.image.data
    for (let i = 0; i < out.length; i++) out[i] = THREE.DataUtils.toHalfFloat(paintBuffer[i])
    sky.needsUpdate = true
    sky.needsPMREMUpdate = true
  }

  // the suns' discs on the dome: each its illuminance over its solid angle
  const sunDir = uniformArray(now.suns.map(() => new THREE.Vector3(0, 1, 0)), 'vec3')
  const sunL = uniformArray(now.suns.map(() => new THREE.Vector3()), 'vec3')
  const sunCos = Math.cos((now.suns[0].angularRadiusDeg * Math.PI) / 180)
  const view = positionWorldDirection
  const discs = Fn(() => {
    const sum = vec3(0).toVar()
    for (let i = 0; i < now.suns.length; i++) {
      const c = dot(view, sunDir.element(i))
      const edge = smoothstep(sunCos - 2e-6, sunCos + 2e-6, c)
      sum.addAssign(sunL.element(i).mul(edge))
    }
    return sum
  })
  const background = Fn(() => {
    // Houdini's dome: u round the azimuth from north, clockwise, less the slot's turn; v down from the zenith
    const az = atan(view.x, view.z.negate()).div(2 * Math.PI)
    const v = float(0.5).sub(asin(clamp(view.y, -1, 1)).div(Math.PI))
    const read = (s) => texture(s.tex, vec2(az.sub(s.turn.div(2 * Math.PI)).add(2).fract(), v)).rgb
    const domesMixed = blend(read(domeSlots[0]), read(domeSlots[1]), domeShare)
    return blend(texture(sky, equirectUV(view)).rgb, domesMixed, native)
  })
  scene.backgroundNode = vec4(background().add(discs()).mul(exposure), 1)
  scene.environment = sky

  // the air between the camera and the land: the mixed settings' tables for the camera's height,
  // as they come, each turned to the suns; a setting keeps its slot while it stays in the mix
  const aerial = createAerial(exposure)
  scene.fogNode = aerial.node
  const tables = new Map()
  let slots = [null, null]
  let table = null, groundHeight = () => 0
  const load = (name, t) => {
    const key = `${name}/${t}`
    if (!tables.has(key)) {
      tables.set(key, skyRoot()
        .then((path) => fetch(`${portBase()}/${path}/${name}/air-${t}m.f16`))
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${name} air-${t}m: ${r.status}`))))
        .then(readTable))
    }
    return tables.get(key)
  }
  const air = (height, mix) => {
    table = tableFor(height)
    const keys = mix.map((m) => `${m.name}/${table}`)
    const placed = assignSlots(slots, keys)
    const { at } = placed
    keys.forEach((k, i) => {
      if (slots[at[i]] === k) return
      load(mix[i].name, table)
        .then((parts) => slots[at[i]] === k && aerial.set(parts, at[i]))
        .catch((e) => console.warn(`tatooine air: ${e.message}`))
    })
    slots = placed.slots
    const shares = [0, 0], turns = [0, 0]
    mix.forEach((m, i) => {
      shares[at[i]] = m.weight
      turns[at[i]] = m.turn
    })
    aerial.mix(shares, turns)
  }

  // The two suns, 2 degrees or so apart, as one light: their light summed, their direction
  // weighted by it, casting through the cascades, so nothing in the key sun's shadow is lit by
  // the other at full strength. (Two shadows a few centimetres apart are left for where they pay.)
  const sun = new THREE.DirectionalLight()
  const direction = new THREE.Vector3(0, 1, 0)
  const along = new THREE.Vector3()
  sun.castShadow = true
  const cascades = csm ? CASCADES[quality] ?? CASCADES.high : null
  sun.shadow.mapSize.setScalar(cascades ? cascades.map : level.shadowMap)
  sun.shadow.bias = -0.0003
  sun.shadow.normalBias = 0.08
  if (cascades) {
    sun.shadow.camera.near = 1
    sun.shadow.camera.far = 2 * cascades.margin + cascades.far
    sun.shadow.shadowNode = new CSMShadowNode(sun, { cascades: cascades.count, maxFar: cascades.far, mode: 'practical', lightMargin: cascades.margin })
    sun.shadow.shadowNode.fade = true
  } else {
    const e = level.shadowExtent
    Object.assign(sun.shadow.camera, { left: -e, right: e, top: e, bottom: -e, near: 1, far: 8 * e })
  }
  root.add(sun, sun.target)

  const state = { setting: null, time: { hour: 0 }, suns: [], weather: { wind: [0, 0, 0], windSpeed: 0, storm: 0 } }

  // the light now into the scene: the meter's exposure, the suns as one light and as discs, the sky
  const apply = (l) => {
    exposure.value = exposureScale(meterLux(l, 1))
    scene.environmentIntensity = exposure.value
    const lux = l.suns.reduce((e, s) => e + s.normalLux, 0)
    if (lux > 0) {
      direction.set(0, 0, 0)
      for (const s of l.suns) direction.addScaledVector(along.fromArray(s.direction), s.normalLux)
      direction.normalize()
      const rgb = [0, 1, 2].map((c) => l.suns.reduce((e, s) => e + s.rgbLux[c], 0) / lux)
      sun.color.setRGB(rgb[0], rgb[1], rgb[2], THREE.LinearSRGBColorSpace)
    } else direction.fromArray(l.suns[0].direction)
    sun.intensity = lux * exposure.value
    l.suns.forEach((s, i) => {
      sunDir.array[i].fromArray(s.direction)
      const r = (s.angularRadiusDeg * Math.PI) / 180
      sunL.array[i].fromArray(s.rgbLux).multiplyScalar(1 / (Math.PI * r * r))
    })
    paint(l.mix)
    state.setting = l.mix.reduce((a, m) => (m.weight > a.weight ? m : a)).name
    state.time.hour = l.hour
    state.suns = l.suns.map((s) => ({ direction: s.direction, color: s.normalLux > 0 ? s.rgbLux.map((c) => c / s.normalLux) : [1, 1, 1], illuminance: s.normalLux }))
  }
  apply(now)

  function update(tSeconds, _dt, camera) {
    if (!held && Number.isFinite(tSeconds)) apply((now = daylightAt(tSeconds, seed)))
    if (!camera) return state
    air(camera.position.y - groundHeight(camera.position.x, camera.position.z), now.mix)
    // the light's direction is what counts; without cascades its one map follows the camera, snapped to its texels
    const texel = (2 * level.shadowExtent) / level.shadowMap
    const snap = (x) => (cascades ? x : Math.round(x / texel) * texel)
    sun.target.position.set(snap(camera.position.x), snap(camera.position.y), snap(camera.position.z))
    sun.position.copy(sun.target.position).addScaledVector(direction, cascades ? cascades.margin : 4 * level.shadowExtent)
    sun.target.updateMatrixWorld()
    return state
  }

  return {
    update,
    applyAir() {},
    /** The heat shimmer over the ground, by how hot the light's ground is. */
    get shimmer() {
      return now.shimmer
    },
    setGround(fn) {
      groundHeight = fn
    },
    get air() {
      return table
    },
    exposure,
    get dome() {
      return now.mix.every((m) => m.weight <= 0 || domes.has(m.name)) ? 'v003' : 'harmonics'
    },
    /** For a proof: the hour, Tatoo I's elevation and the settings mixed. */
    get daylight() {
      return { held: Boolean(held), hour: now.hour, elevationDeg: now.elevationDeg, mix: now.mix.map((m) => ({ name: m.name, weight: m.weight, turnDeg: (m.turn * 180) / Math.PI })) }
    },
    get state() {
      return state
    },
    get heat() {
      return null
    },
    get ev100() {
      return Math.log2((meterLux(now, 1) * 100) / 250)
    },
    dispose() {
      root.remove(sun, sun.target)
      sun.shadow.shadowNode?.dispose?.()
      sun.shadow.map?.dispose()
      sky.dispose()
      aerial.dispose()
      scene.fogNode = null
      scene.backgroundNode = null
      scene.environment = null
    },
  }
}
