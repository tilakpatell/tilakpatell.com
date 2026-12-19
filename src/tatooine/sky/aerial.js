// The air between the camera and the land, as Houdini adds it
// (apply_aerial.apply: L = L_land T + L_air), on every node material through
// the scene's fogNode. The tables are tat-weather's (sky v003, exported by
// web-port: inscatter AZ x EL x D and transmit EL x D, RGBA halves, then D
// distances, log-spaced from 10 m to 400 km after a 0). Each pixel's
// direction picks the table's cell and its distance the step along it, both
// by the texture's own filtering. The tables are for a camera height; the
// light swaps in the nearest (in log), as for_frame does. Two tables at once:
// the day mixes the two settings either side of the suns, each turned round to
// where they stand.

import * as THREE from 'three'
import { asin, atan, cameraPosition, clamp, float, Fn, log, max, mix, output, positionWorld, select, texture, texture3D, uniform, vec2, vec3, vec4 } from 'three/tsl'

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
  // two tables (the two settings the day mixes), each turned to the suns;
  // no air until a table comes: nothing added, everything through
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
  // the second table's share of the mix, and high-altitude boundary-layer attenuation
  const share = uniform(0)
  const scale = uniform(1)

  const node = Fn(() => {
    const ray = positionWorld.sub(cameraPosition)
    const dist = max(ray.length(), 1e-3)
    const d = ray.div(dist)
    // the table's u round the azimuth from north, clockwise, less the table's turn; v down from the zenith
    const az = atan(d.x, d.z.negate()).div(2 * Math.PI)
    const v = float(0.5).sub(asin(clamp(d.y, -1, 1)).div(Math.PI))
    const k = select(dist.lessThan(FIRST), dist.div(FIRST), float(1).add(log(dist.div(FIRST)).div(RATIO)))
    const x = clamp(k, 0, D - 1).add(0.5).div(D)
    const inscatter = (s) => texture3D(s.ins, vec3(x, v, az.sub(s.turn.div(2 * Math.PI)).add(2).fract())).rgb
    const L = mix(inscatter(slots[0]), inscatter(slots[1]), share).mul(scale)
    const rawT = mix(texture(slots[0].tr, vec2(x, v)).rgb, texture(slots[1].tr, vec2(x, v)).rgb, share)
    const T = mix(vec3(1), rawT, scale)
    return vec4(output.rgb.mul(T).add(L.mul(exposure)), output.a)
  })()

  return {
    node,
    /** Put a table (readTable's parts) in slot i (0 or 1). */
    set({ inscatter, transmit }, i = 0) {
      const s = slots[i]
      s.ins.image.data = inscatter
      s.tr.image.data = transmit
      s.ins.needsUpdate = true
      s.tr.needsUpdate = true
    },
    /** The two slots' shares of the air, their turns (radians, clockwise from north), and optional camera altitude (m). */
    mix(shares, turns, height = null) {
      share.value = shares[1] / Math.max(shares[0] + shares[1], 1e-9)
      slots.forEach((s, i) => (s.turn.value = turns[i] ?? 0))
      if (height !== null) scale.value = altitudeScale(height)
    },
    dispose() {
      for (const s of slots) {
        s.ins.dispose()
        s.tr.dispose()
      }
    },
  }
}
