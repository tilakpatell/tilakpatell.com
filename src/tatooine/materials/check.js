// The material check's rules, pure: the measured albedo ranges every
// surface is held to, and texel density against the pixels a camera puts on
// a metre at its nearest. scripts/tatooine/port/surfaces/check.mjs runs them
// on the export, the harness's albedo frames and the models' materials.

import { greyOrWhite } from './modelKinds.js'

// Linear albedo, measured (notes/colour-check.md and notes/pbr-audit.md in the
// Houdini master: the photographs' sunlit terrain, the scans, the bf2017
// textures): dry ground and rock from dark varnish to pale caps, red over green
// and green over blue as every desert photograph has it; salt paler and nearly
// neutral; town plaster, adobe and metal their own. Rock reaches R/G 1.85 for the
// red beds (the recipe's iron-stained shale and marl, 0.34/0.19/0.12).
export const RANGES = Object.freeze({
  ground: { lum: [0.06, 0.62], rg: [1.02, 1.75], rb: [1.15, 3.0] },
  rock: { lum: [0.06, 0.62], rg: [1.02, 1.85], rb: [1.15, 3.2] },
  salt: { lum: [0.35, 0.85], rg: [0.95, 1.25], rb: [0.95, 1.6] },
  adobe: { lum: [0.12, 0.65], rg: [1.0, 1.6], rb: [1.05, 2.6] },
  stucco: { lum: [0.25, 0.8], rg: [0.97, 1.4], rb: [1.0, 2.0] },
  paintedmetal: { lum: [0.04, 0.8], rg: [0.4, 2.5], rb: [0.3, 4.0] },
  baremetal: { lum: [0.25, 0.9], rg: [0.9, 1.3], rb: [0.85, 1.6] },
})

const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]

/** Whether a linear colour is inside a kind's range: { ok, why[] }. */
export function inRange(c, kind) {
  const r = RANGES[kind]
  if (!r) return { ok: false, why: [`no range for ${kind}`] }
  const why = []
  const l = lum(c)
  const rg = c[0] / Math.max(1e-4, c[1])
  const rb = c[0] / Math.max(1e-4, c[2])
  if (l < r.lum[0] || l > r.lum[1]) why.push(`luminance ${l.toFixed(3)} outside ${r.lum.join('-')}`)
  if (rg < r.rg[0] || rg > r.rg[1]) why.push(`R/G ${rg.toFixed(2)} outside ${r.rg.join('-')}`)
  if (rb < r.rb[0] || rb > r.rb[1]) why.push(`R/B ${rb.toFixed(2)} outside ${r.rb.join('-')}`)
  return { ok: why.length === 0, why }
}

/** A flat grey or white colour on a material with no map: the check's first fault. */
export const isFlatGrey = (c) => greyOrWhite(c)

/** Pixels a camera puts on a metre at `distanceM`, square to the view: H / (2 d tan(vfov / 2)). */
export const pixelsPerMetre = (distanceM, vfovDeg, heightPx) => heightPx / (2 * distanceM * Math.tan((vfovDeg * Math.PI) / 360))

/**
 * Texels a metre a tiled set gives at its width: px over metres, the worst
 * case of its hex tiling's scale (a hexagon drawn 1.25 times larger).
 */
export const texelsPerMetre = (px, metres, maxScale = 1.25) => px / (metres * maxScale)

/** The nearest ground a camera sees: its height over the ground over the sine of the frame's lowest ray below the horizon. */
export function nearestGround(heightM, pitchDeg, vfovDeg) {
  const down = -pitchDeg + vfovDeg / 2
  if (down <= 0) return Infinity
  return heightM / Math.sin((Math.min(89, down) * Math.PI) / 180)
}

/**
 * A model's texel density from its geometry: texels a metre = sqrt(texture
 * area x uv area / world area), over every triangle. positions and uvs flat
 * arrays, index optional.
 */
export function modelTexelDensity(positions, uvs, index, texW, texH = texW) {
  let world = 0
  let uvA = 0
  const n = index ? index.length : positions.length / 3
  const at = (k) => (index ? index[k] : k)
  for (let t = 0; t + 2 < n; t += 3) {
    const [a, b, c] = [at(t), at(t + 1), at(t + 2)]
    const ax = positions[b * 3] - positions[a * 3], ay = positions[b * 3 + 1] - positions[a * 3 + 1], az = positions[b * 3 + 2] - positions[a * 3 + 2]
    const bx = positions[c * 3] - positions[a * 3], by = positions[c * 3 + 1] - positions[a * 3 + 1], bz = positions[c * 3 + 2] - positions[a * 3 + 2]
    world += 0.5 * Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx)
    const ux = uvs[b * 2] - uvs[a * 2], uy = uvs[b * 2 + 1] - uvs[a * 2 + 1]
    const vx = uvs[c * 2] - uvs[a * 2], vy = uvs[c * 2 + 1] - uvs[a * 2 + 1]
    uvA += 0.5 * Math.abs(ux * vy - uy * vx)
  }
  return world > 0 ? Math.sqrt((texW * texH * uvA) / world) : 0
}
