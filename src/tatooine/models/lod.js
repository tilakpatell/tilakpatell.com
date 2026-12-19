// Which cut of a model to draw, and how far to stream: by how big its
// simplification error is on screen. Pure.
//
// Each cut of a model carries the largest error its simplification left, in
// metres (build.mjs). A cut is good enough while that error, seen from the
// camera, stays under `pixels` (1 on Ultra). The far end of a cut's range is
// where the next, coarser cut becomes good enough; a model stops being drawn
// when its whole size on screen falls under `cull` pixels.

/**
 * Centralized RTX 5090 Ultra streaming & LOD knobs.
 * Keeping Ultra budgets in one frozen config makes scaling lower tiers later trivial.
 */
export const ULTRA_LOD_CONFIG = Object.freeze({
  pixels: 0.5,
  cull: 0.75,
  scatterNear: 220,
  scatterFar: 1100,
  landmarkLod0MinM: 450,
  landmarkHorizonMaxM: 24000,
  fadeBand: 0.14,
})

/** Pixels a length of `metres` covers at `distance` (vertical field of view `fovY` radians, `height` pixels tall). */
export const pixelsAt = (metres, distance, fovY, height) => (metres * height) / (2 * Math.max(distance, 1e-3) * Math.tan(fovY / 2))

/** The distance at which `metres` covers `pixels`. */
export const distanceFor = (metres, pixels, fovY, height) => (metres * height) / (2 * pixels * Math.tan(fovY / 2))

/**
 * The switch distances of a model's cuts: `[d0, d1, ..., dLast]`, cut i drawn
 * from d(i-1) to d(i) (d(-1) = 0). `errors` are the cuts' errors in metres,
 * finest first; `radius` is the model's bounding radius; `scale` its instance's.
 */
export function lodRanges({ errors, radius, scale = 1, fovY, height, pixels = 1, cull = 2 }) {
  const out = []
  for (let i = 1; i < errors.length; i++) out.push(distanceFor(errors[i] * scale, pixels, fovY, height))
  out.push(distanceFor(radius * 2 * scale, cull, fovY, height))
  // a range never shrinks: a coarse cut good enough nearer than a finer one starts where the finer one ends
  for (let i = 1; i < out.length; i++) out[i] = Math.max(out[i], out[i - 1])
  return out
}

/**
 * Iconic landmark / horizon "weanie" LOD ranges (Jabba's Palace, Sandcrawler, Lars Homestead,
 * Bay 94, Krayt bones, Sail Barge, AT-ST, Lambda Shuttle): guarantees full LOD0 close/mid
 * fidelity (`>= landmarkLod0MinM`) and horizon silhouette persistence up to `landmarkHorizonMaxM`.
 */
export function landmarkLodRanges({
  errors, radius, scale = 1, fovY, height, config = ULTRA_LOD_CONFIG,
}) {
  const ranges = lodRanges({
    errors, radius, scale, fovY, height, pixels: config.pixels, cull: config.cull,
  })
  if (!ranges.length) return ranges
  ranges[0] = Math.max(ranges[0], config.landmarkLod0MinM)
  for (let i = 1; i < ranges.length; i++) ranges[i] = Math.max(ranges[i], ranges[i - 1])
  const last = ranges.length - 1
  ranges[last] = Math.min(config.landmarkHorizonMaxM, Math.max(ranges[last], config.landmarkLod0MinM * 4))
  return ranges
}

/** The cut to draw at `distance`, or -1 past the last range. */
export function pickLod(ranges, distance) {
  for (let i = 0; i < ranges.length; i++) if (distance < ranges[i]) return i
  return -1
}

/**
 * The cross-fade between cut i and i+1: 0 well inside a range, rising to 1 at
 * its far end over the last `band` of it (a fraction).
 */
export function fadeAt(ranges, i, distance, band = 0.1) {
  if (i < 0) return 1
  const end = ranges[i]
  const start = end * (1 - band)
  if (distance <= start) return 0
  return Math.min(1, (distance - start) / (end - start))
}

/** Density falloff for scatter (stones, shrubs): the fraction of instances kept at `distance`. */
export function keepFraction(distance, { near, far }) {
  if (distance <= near) return 1
  if (distance >= far) return 0
  // keep the big ones: the count falls with the square of the distance past `near`
  const t = (distance - near) / (far - near)
  return Math.max(0, 1 - t) ** 2
}
