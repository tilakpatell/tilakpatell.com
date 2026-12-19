// Where the baked land's cliffs get their rock, and how much: the 12 m
// height field draws a mesa's face as a smooth ramp, so where the ground is
// rock and steep the drawing adds what the field is too coarse to hold, the
// stepped beds of the sandstone (thick, thin and, near the eye, thinner
// still), ridged crags down its face, and clefts where its vertical joints
// have opened, running straight down it. Flats, pans
// and dunes are never touched (a dune's slip face is steep but sand). Pure:
// world/standInGround.js builds the same numbers in TSL from these constants.

import { hash2 } from './noise.js'

/** Slope (rise over run) where rock begins to show, and where it is all rock. */
export const ROCK_SLOPE = Object.freeze([0.22, 0.6])
/** Past these slopes rock shows whatever the class says, unless it is sand. */
export const SHEER_SLOPE = Object.freeze([0.85, 1.3])
/** Share of rock classes (sandstone + soft rock) at which a slope counts as rock. */
export const ROCK_SHARE = Object.freeze([0.18, 0.55])
/** Maximum horizontal gradient on lifted cliff normals, preventing inverted or black shadow-terminator teeth. */
export const MAX_CLIFF_GRADIENT = 2.6
/** How far uphill (metres) a cliff looks for the plateau behind its rim. */
export const BRINK_M = 4

/** The major and minor sedimentary beds, metres thick, and how hard each is stepped. */
export const BEDS = Object.freeze([
  Object.freeze({ thick: 4.2, riser: [0.28, 0.72], weight: 0.85 }),
  Object.freeze({ thick: 1.35, riser: [0.2, 0.8], weight: 0.3 }),
  Object.freeze({ thick: 0.45, riser: [0.25, 0.75], weight: 0.25 }),
])
/** A bed thinner than this (metres) is stepped only where the grid can carry it (`bedKeep`). */
export const THIN_BED = 1

/**
 * Joint clefts: vertical joints opened by the weather into recesses down the
 * face. Two systematic sets, the same as the stone's own joints
 * (materials/weathering.js's FRACTURE: their planes' normals at `strikes`
 * degrees, world x toward z), so they keep one strike across the land as a
 * region's joints do, `spacing` metres apart (wandering by `wander` of a
 * spacing), `width` metres either side of the joint, `depth` deep; whether
 * one is open changes over `length` metres down the face. Drawn fully where
 * a cleft spans `keep[1]` vertex spacings, not at all under `keep[0]`. A face
 * that runs along a set's strike is that joint's plane and shows none of it.
 */
export const JOINTS = Object.freeze({ strikes: Object.freeze([28, 116]), spacing: 9, wander: 0.35, width: 1.4, depth: 1.1, length: 30, keep: Object.freeze([1, 2.5]) })
/** The beds dip and undulate: their height warps by this many beds over this many metres. */
export const BED_WARP = Object.freeze({ beds: 0.35, metres: 70 })

/**
 * Ridged crags: octaves (wavelength in metres across the land, and in height down the face), their weights,
 * and the most metres they add. Read in world x, z and height, never along the slope's own contour: the
 * slope's direction jumps at each cell of the height field, and a coordinate turned by it tore the rims into teeth.
 */
export const CRAGS = Object.freeze({
  octaves: Object.freeze([Object.freeze([14, 36]), Object.freeze([6.5, 17]), Object.freeze([3.1, 8]), Object.freeze([1.4, 3.6])]),
  weights: Object.freeze([0.5, 0.27, 0.15, 0.08]),
  metres: 2.6,
})
/** An octave is kept fully when its wavelength spans this many vertices or more, and dropped under the first. */
export const OCTAVE_KEEP = Object.freeze([3, 6])

const clamp01 = (v) => Math.min(1, Math.max(0, v))
export const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/**
 * 0..1: how much of the ground at a slope is bare cliff, from the land's
 * class shares there (0..1 each). Sand never is; rock is once steep; any
 * ground past the sheer slope is, unless it is sand.
 */
export function cliffMask(slope, { rock = 0, sand = 0 } = {}) {
  const fromRock = smoothstep(ROCK_SHARE[0], ROCK_SHARE[1], rock) * smoothstep(ROCK_SLOPE[0], ROCK_SLOPE[1], slope)
  const sheer = smoothstep(SHEER_SLOPE[0], SHEER_SLOPE[1], slope) * (1 - sand)
  return clamp01(Math.max(fromRock, sheer) * (1 - smoothstep(0.5, 0.9, sand)))
}

/**
 * Metres a stepped bed moves a height `h` (with its warp, in beds): flat
 * benches and steep risers, never more than half a bed either way.
 */
export function bedStep(h, { thick, riser }, warp = 0) {
  const u = h / thick + warp
  const stepped = Math.floor(u) + smoothstep(riser[0], riser[1], u - Math.floor(u))
  return (stepped - u) * thick
}

/** 0..1: how much of an octave of `wavelength` metres a grid `spacing` metres apart can carry without aliasing. */
export const octaveKeep = (wavelength, spacing) => smoothstep(OCTAVE_KEEP[0], OCTAVE_KEEP[1], wavelength / Math.max(1e-6, spacing))

/** 0..1: how much of a bed `thick` metres a grid `spacing` metres apart steps (a thick bed always). */
export const bedKeep = (thick, spacing) => (thick < THIN_BED ? octaveKeep(thick, spacing) : 1)

/** 0..1: how much of a joint cleft a grid `spacing` metres apart can carry. */
export const cleftKeep = (spacing) => smoothstep(JOINTS.keep[0], JOINTS.keep[1], (2 * JOINTS.width) / Math.max(1e-6, spacing))

/** How far a cleft cuts back at `d` metres from its joint (0 beyond its width). */
export const cleftDepth = (d) => smoothstep(JOINTS.width, 0, Math.abs(d)) * JOINTS.depth

/** The most the beds, the crags and the clefts together can move the ground, in metres. */
export const MAX_RELIEF = BEDS.reduce((m, b) => m + (b.thick / 2) * b.weight, 0) + CRAGS.metres * CRAGS.weights.reduce((a, b) => a + b, 0) + JOINTS.depth

/** Smoothly fades coarse-patch vertex displacement past mid-range so far skylines stay sharp without sawtooth teeth. */
export const reliefDistanceFade = (spacing) => smoothstep(14, 3.2, spacing)

const ease = (t) => t * t * (3 - 2 * t)
const lerp = (a, b, t) => a + (b - a) * t
function noise3(x, y, z, seed = 19) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z)
  const u = ease(x - ix), v = ease(y - iy), w = ease(z - iz)
  const h = (dx, dy, dz) => hash2(ix + dx, iz + dz, seed + (iy + dy) * 7919)
  const face = (dy) => lerp(lerp(h(0, dy, 0), h(1, dy, 0), u), lerp(h(0, dy, 1), h(1, dy, 1), u), w)
  return lerp(face(0), face(1), v) * 2 - 1
}

function cliffMaskOf(ground, x, z, s4) {
  if (!ground?.classes) return 0
  const rock = ground.share('sandstone', x, z) + ground.share('softRock', x, z)
  const sand = ground.share('sand', x, z)
  const slope = Math.hypot(s4[1], s4[3]) / Math.max(0.05, s4[2])
  return cliffMask(slope, { rock, sand })
}

function reliefOffset(x, z, h, spacing) {
  const warp = noise3(x / BED_WARP.metres, 0.37, z / BED_WARP.metres, 31) * BED_WARP.beds
  let d = 0
  for (const bed of BEDS) {
    const keep = bed.thick < THIN_BED ? octaveKeep(bed.thick, spacing) : octaveKeep(bed.thick * 3, spacing)
    if (keep > 0) d += bedStep(h, bed, warp) * bed.weight * keep
  }
  const cKeep = cleftKeep(spacing)
  if (cKeep > 0) {
    let cleft = 0
    for (let j = 0; j < JOINTS.strikes.length; j++) {
      const a = (JOINTS.strikes[j] * Math.PI) / 180
      const ax = Math.cos(a), az = Math.sin(a)
      const js = (x * ax + z * az) / JOINTS.spacing + noise3(x / 41, 2.9 + j, z / 41, 47) * JOINTS.wander
      const cell = Math.floor(js + 0.5)
      const jd = Math.abs(js + 0.5 - cell - 0.5) * JOINTS.spacing
      const jOpen = smoothstep(0.25, 0.45, noise3(cell * 1.7, h / JOINTS.length, 6.1 + 3 * j, 59) + 0.5)
      cleft = Math.max(cleft, smoothstep(JOINTS.width, 0, jd) * jOpen)
    }
    d -= cleft * JOINTS.depth * cKeep
  }
  let crag = 0
  for (let i = 0; i < CRAGS.octaves.length; i++) {
    const [along, down] = CRAGS.octaves[i]
    const keep = octaveKeep(along, spacing)
    if (keep <= 0) continue
    const r = 1 - Math.abs(noise3(x / along, h / down + 13.7 * (i + 1), z / along, 73))
    crag += (r * r - 0.45) * CRAGS.weights[i] * keep
  }
  return (d + crag * CRAGS.metres) * reliefDistanceFade(spacing)
}

const _s = [0, 0, 0, 0]
const _up = [0, 0, 0, 0]

/** Final post-cliff-lift height in metres at (x, z), matching standInGround's stepped beds, joints, crags and brink clamp. */
export function cliffLiftAt(ground, x, z, spacing = 0.25) {
  ground.sample(x, z, _s)
  const ny = _s[2]
  if (ny > 0.976 || !ground.classes) return _s[0]
  const mask = cliffMaskOf(ground, x, z, _s)
  if (mask <= 0.001) return _s[0]
  const r = reliefOffset(x, z, _s[0], spacing)
  const gx = -_s[1] / Math.max(0.05, ny), gz = -_s[3] / Math.max(0.05, ny)
  const gl = Math.hypot(gx, gz) || 1
  const ux = x + (gx / gl) * BRINK_M, uz = z + (gz / gl) * BRINK_M
  ground.sample(ux, uz, _up)
  const rise = smoothstep(0.15, 0.7, cliffMaskOf(ground, ux, uz, _up))
  return _s[0] + (Math.min(r, 0) + Math.max(r, 0) * rise) * mask
}

/** Wraps a baked ground so height(x, z) and sample(x, z, out) match the rendered cliff lift 1:1 (for Rapier & rock seating). */
export function createLiftedGround(ground, spacing = 0.25) {
  const tmp = [0, 0, 0, 0]
  const height = (x, z) => cliffLiftAt(ground, x, z, spacing)
  const sample = (x, z, out = [0, 0, 0, 0]) => {
    ground.sample(x, z, out)
    if (out[2] > 0.976 || !ground.classes) return out
    const mask = cliffMaskOf(ground, x, z, out)
    if (mask <= 0.001) return out
    const h = height(x, z)
    const e = Math.max(spacing, 0.5)
    let nx = (height(x - e, z) - height(x + e, z)) / (2 * e)
    let nz = (height(x, z - e) - height(x, z + e)) / (2 * e)
    const gl = Math.hypot(nx, nz)
    if (gl > MAX_CLIFF_GRADIENT) {
      const k = MAX_CLIFF_GRADIENT / gl
      nx *= k
      nz *= k
    }
    const inv = 1 / Math.hypot(nx, 1, nz)
    out[0] = h
    out[1] = nx * inv
    out[2] = inv
    out[3] = nz * inv
    return out
  }
  return { height, sample, raw: (x, z) => ground.sample(x, z, tmp)[0] }
}
