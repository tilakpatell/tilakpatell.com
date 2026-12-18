// The air between the camera and the land, as Houdini adds it
// (apply_aerial.apply: L = L_land T + L_air), on every node material through
// the scene's fogNode. The tables are tat-weather's (sky v003, exported by
// web-port: inscatter AZ x EL x D and transmit EL x D, RGBA halves, then D
// distances, log-spaced from 10 m to 400 km after a 0). Each pixel's
// direction picks the table's cell and its distance the step along it, both
// by the texture's own filtering. The tables are for a camera height; the
// light swaps in the nearest (in log), as for_frame does.

import * as THREE from 'three'
import { asin, atan, cameraPosition, clamp, float, Fn, log, max, output, positionWorld, select, texture, texture3D, vec2, vec3, vec4 } from 'three/tsl'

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
  // no air until a table comes: nothing added, everything through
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

  const node = Fn(() => {
    const ray = positionWorld.sub(cameraPosition)
    const dist = max(ray.length(), 1e-3)
    const d = ray.div(dist)
    // the table's u round the azimuth from north, clockwise; v down from the zenith
    const u = atan(d.x, d.z.negate()).div(2 * Math.PI).add(1).fract()
    const v = float(0.5).sub(asin(clamp(d.y, -1, 1)).div(Math.PI))
    const k = select(dist.lessThan(FIRST), dist.div(FIRST), float(1).add(log(dist.div(FIRST)).div(RATIO)))
    const x = clamp(k, 0, D - 1).add(0.5).div(D)
    const L = texture3D(ins, vec3(x, v, u)).rgb
    const T = texture(tr, vec2(x, v)).rgb
    return vec4(output.rgb.mul(T).add(L.mul(exposure)), output.a)
  })()

  return {
    node,
    /** Put in a table (readTable's parts). */
    set({ inscatter, transmit }) {
      ins.image.data = inscatter
      tr.image.data = transmit
      ins.needsUpdate = true
      tr.needsUpdate = true
    },
    dispose() {
      ins.dispose()
      tr.dispose()
    },
  }
}
