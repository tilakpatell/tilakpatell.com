// Where the baked land's cliffs get their rock, and how much: the 12 m
// height field draws a mesa's face as a smooth ramp, so where the ground is
// rock and steep the drawing adds what the field is too coarse to hold, the
// stepped beds of the sandstone (thick, thin and, near the eye, thinner
// still), ridged crags down its face, and clefts where its vertical joints
// have opened, running straight down it. Flats, pans
// and dunes are never touched (a dune's slip face is steep but sand). Pure:
// world/standInGround.js builds the same numbers in TSL from these constants.

/** Slope (rise over run) where rock begins to show, and where it is all rock. */
export const ROCK_SLOPE = Object.freeze([0.22, 0.6])
/** Past these slopes rock shows whatever the class says, unless it is sand. */
export const SHEER_SLOPE = Object.freeze([0.85, 1.3])
/** Share of rock classes (sandstone + soft rock) at which a slope counts as rock. */
export const ROCK_SHARE = Object.freeze([0.18, 0.55])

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
