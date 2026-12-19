// The air between the camera and the land on three's node renderer
// (L = L_land * T + L_air) through scene.fogNode.
// Supports Houdini sky v003 aerial tables (with PR #3540 boundary-layer
// altitudeScale 5..45 km falloff) AND a zero-network pure-TSL Hillaire
// analytic aerial perspective + desert dust + haboob storm veil fallback so
// scenes never collapse grey offline or pre-port-cutover.

import * as THREE from 'three'
import {
  asin,
  atan,
  cameraPosition,
  clamp,
  dot,
  exp,
  float,
  Fn,
  log,
  max,
  mix,
  output,
  positionWorld,
  pow,
  select,
  texture,
  texture3D,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import { ORIGIN } from '../world/origin.js'

export const AZ = 128
export const EL = 128
export const D = 72
/** The tables' camera heights, metres (web/sky/<v>/index.json's `tables`). */
export const HEIGHTS = Object.freeze([0.3, 1.7, 30, 120, 2000])
const FIRST = 10
const LAST = 400000
const RATIO = Math.log(LAST / FIRST) / (D - 2)

/** The fractional step for a distance in metres: 0 at the camera, 1 at 10 m, then log-spaced. Pure. */
export function stepOf(dist) {
  if (dist <= FIRST) return Math.max(0, dist / FIRST)
  return Math.min(D - 1, 1 + Math.log(dist / FIRST) / RATIO)
}

/** The table for a camera's height above the land: the nearest in log. Pure. */
export function tableFor(height) {
  const h = Math.log(Math.max(height, 0.01))
  return HEIGHTS.reduce((best, x) => (Math.abs(Math.log(x) - h) < Math.abs(Math.log(best) - h) ? x : best))
}

/**
 * Boundary-layer aerial LUT attenuation for altitudes above the exported
 * 0.3..2000 m table envelope: 1.0 up to 5 km, smooth cubic falloff to 0 by
 * 45 km so stratosphere/orbit views are not occluded by ground dust tables.
 */
export function altitudeScale(height) {
  if (!Number.isFinite(height) || height <= 5000) return 1
  if (height >= 45000) return 0
  const t = (height - 5000) / 40000
  return 1 - t * t * (3 - 2 * t)
}

/** Split an exported table into its parts. */
export function readTable(buffer) {
  const half = new Uint16Array(buffer, 0, (AZ * EL * D + EL * D) * 4)
  return {
    inscatter: half.slice(0, AZ * EL * D * 4),
    transmit: half.slice(AZ * EL * D * 4),
    distances: new Float32Array(buffer.slice(buffer.byteLength - D * 4)),
  }
}

const ONE = 0x3c00

export function createAerial(exposure) {
  const slot = () => {
    const ins = new THREE.Data3DTexture(new Uint16Array(AZ * EL * D * 4), D, EL, AZ)
    const tr = new THREE.DataTexture(new Uint16Array(EL * D * 4).fill(ONE), D, EL, THREE.RGBAFormat, THREE.HalfFloatType)
    for (const t of [ins, tr]) {
      t.format = THREE.RGBAFormat
      t.type = THREE.HalfFloatType
      t.minFilter = t.magFilter = THREE.LinearFilter
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
      t.generateMipmaps = false
      t.needsUpdate = true
    }
    ins.wrapR = THREE.RepeatWrapping
    return { ins, tr, turn: uniform(0) }
  }
  const slots = [slot(), slot()]
  const share = uniform(0)
  const scale = uniform(1)
  const hasTable = uniform(0)

  // Analytic Hillaire aerial + haboob storm veil uniforms (zero-network TSL)
  const uSunDir0 = uniform(new THREE.Vector3(0.4, 0.7, 0.3).normalize())
  const uHazeColor = uniform(new THREE.Vector3(11500, 9600, 7400))
  const uSunGlowColor = uniform(new THREE.Vector3(16000, 10800, 5200))
  const uStormColor = uniform(new THREE.Vector3(8200, 4400, 1950))
  const uExtinction = uniform(0.00014)
  const uStorm = uniform(0)
  const uAltitude = uniform(1.7)

  const node = Fn(() => {
    const ray = positionWorld.sub(cameraPosition)
    const dist = max(ray.length(), 1e-3)
    const d = ray.div(dist)

    // 1. Houdini v003 LUT path (active when port tables are explicitly loaded)
    const az = atan(d.x, d.z.negate()).div(2 * Math.PI)
    const v = float(0.5).sub(asin(clamp(d.y, -1, 1)).div(Math.PI))
    const k = select(dist.lessThan(FIRST), dist.div(FIRST), float(1).add(log(dist.div(FIRST)).div(RATIO)))
    const x = clamp(k, 0, D - 1).add(0.5).div(D)
    const inscatter = (s) => texture3D(s.ins, vec3(x, v, az.sub(s.turn.div(2 * Math.PI)).add(2).fract())).rgb
    const lutL = mix(inscatter(slots[0]), inscatter(slots[1]), share).mul(scale)
    const rawLutT = mix(texture(slots[0].tr, vec2(x, v)).rgb, texture(slots[1].tr, vec2(x, v)).rgb, share)
    const lutT = mix(vec3(1), rawLutT, scale)

    // 2. Zero-network analytic Hillaire aerial perspective + desert dust haze
    const atmoAlt = exp(max(uAltitude, 0).negate().div(8500)).mul(scale)
    const stageP = positionWorld.add(ORIGIN)
    const heightScale = exp(max(stageP.y.mul(0.5), 0).negate().div(1400))
    const tau = uExtinction.mul(dist).mul(atmoAlt).mul(float(0.45).add(heightScale.mul(0.55)))
    const anaT = exp(vec3(tau.mul(0.88), tau.mul(1.0), tau.mul(1.24)).negate())
    const sunDot = max(dot(d, uSunDir0), 0)
    const mieForward = pow(sunDot, 5.0).mul(0.55)
    const anaInscatter = mix(uHazeColor, uSunGlowColor, clamp(mieForward, 0, 0.72)).mul(vec3(1).sub(anaT))

    const baseT = mix(anaT, lutT, hasTable)
    const baseL = mix(anaInscatter, lutL, hasTable)
    const afterBase = output.rgb.mul(baseT).add(baseL.mul(exposure))

    // 3. Dense low-altitude haboob storm veil (cuts sight to ~50-65 m at full storm)
    const stormLayer = exp(max(stageP.y, 0).negate().div(320))
    const stormTau = uStorm.mul(uStorm).mul(0.026).mul(dist).mul(float(0.35).add(stormLayer.mul(0.65))).mul(scale)
    const stormT = exp(stormTau.negate())
    const stormGlow = uStormColor.mul(float(1).add(pow(sunDot, 3.0).mul(0.32))).mul(exposure)
    const finalRgb = mix(stormGlow, afterBase, stormT)

    return vec4(finalRgb, output.a)
  })()

  return {
    node,
    exposure,
    /** Put a table (readTable's parts) in slot i (0 or 1). */
    set({ inscatter, transmit }, i = 0) {
      const s = slots[i]
      s.ins.image.data = inscatter
      s.tr.image.data = transmit
      s.ins.needsUpdate = true
      s.tr.needsUpdate = true
      hasTable.value = 1
    },
    /** The two slots' shares of the air, their turns (radians, clockwise from north), and optional camera altitude (m). */
    mix(shares, turns, height = null) {
      share.value = shares[1] / Math.max(shares[0] + shares[1], 1e-9)
      slots.forEach((s, i) => (s.turn.value = turns[i] ?? 0))
      if (height !== null) scale.value = altitudeScale(height)
    },
    /** Update zero-network analytic aerial & haboob storm parameters each frame. */
    setAtmosphere({ sunDir0, hazeColor, sunGlowColor, stormColor, extinction, storm, altitude } = {}) {
      if (sunDir0) uSunDir0.value.fromArray(sunDir0)
      if (hazeColor) uHazeColor.value.fromArray(hazeColor)
      if (sunGlowColor) uSunGlowColor.value.fromArray(sunGlowColor)
      if (stormColor) uStormColor.value.fromArray(stormColor)
      if (Number.isFinite(extinction)) uExtinction.value = extinction
      if (Number.isFinite(storm)) uStorm.value = storm
      if (Number.isFinite(altitude)) {
        uAltitude.value = altitude
        scale.value = altitudeScale(altitude)
      }
    },
    dispose() {
      for (const s of slots) {
        s.ins.dispose()
        s.tr.dispose()
      }
    },
  }
}
