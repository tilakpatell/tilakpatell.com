// What the ground does to what moves on it: the seven physics classes the
// v003 planet carries in each texel's low nibble (land/v003Tile.js,
// `categoricalId & 15`), each with its friction, its give, its bounce, the
// slope it holds before it slides and how readily the wind or a foot lifts
// it. Pure; no three.js.
//
// The numbers are public measurements, rounded, not tuned to a look:
// - angle of repose: dry quartz sand 30–35°, a dune's slip face 32–34°
//   (Bagnold 1941; Carrigy 1970); angular gravel and talus 35–40° (Statham 1974).
// - a boot sole or a rock on rock: static 0.8–1.0 on dry sandstone, kinetic a
//   little under; Byerlee's rock-on-rock 0.85 at low stress (1978).
// - rolling resistance: 0.01–0.02 on hard ground, 0.15–0.3 in loose sand
//   (Wong, Theory of Ground Vehicles, ch. 2).
// - restitution, the normal coefficient used by rockfall codes: bedrock
//   0.35–0.5, talus 0.3, soil and sand 0.1–0.2, wet ground under 0.1 (CRSP,
//   Pfeiffer & Bowen 1989; Giani 1992).
// - roughness length z0: sand sheets 1–3·10⁻⁴ m, gravel reg a few mm, playa
//   and salt flats 10⁻⁴ m and under, rock outcrops centimetres (Marticorena
//   et al. 1997).
// - wind at 10 m that sets grains hopping: about 5 m/s for well-sorted dune
//   sand (a friction speed near 0.2 m/s); crusted, gravel-armoured or salt-
//   cemented ground two to three times that; wet mud and bare rock never
//   (Gillette et al. 1980; Nickling & Gillies 1989).

export const G = 9.81
const DEG = Math.PI / 180

/** The v003 physics ids (land/v003Tile.js's low nibble), by name. */
export const PHYSICS_IDS = Object.freeze({ sand: 1, dune_sand: 2, gravel: 3, hardpan: 4, salt_crust: 5, mud: 6, rock: 7 })

/**
 * Each class: muS, muK (Coulomb, a boot or a rock on it), rolling (rolling
 * resistance coefficient), sink (metres a foot or a small rock settles in),
 * sinkDrag (1/s, how fast loose ground eats a skid), restitution, repose
 * (degrees a loose bed holds; cohesive ground holds to atan μs instead),
 * loose (granular: it flows past repose), grip (0..1 a walker's footing),
 * dust (0..~1.3, how much a foot, a wheel or a gust lifts), z0 (m), and
 * threshold (m/s at 10 m for saltation; Infinity: nothing to lift).
 */
export const SURFACES = Object.freeze([
  null,
  Object.freeze({ id: 1, name: 'sand', muS: 0.62, muK: 0.52, rolling: 0.12, sink: 0.03, sinkDrag: 1.6, restitution: 0.18, repose: 33, loose: true, grip: 0.8, dust: 1.0, z0: 3e-4, threshold: 5.5 }),
  Object.freeze({ id: 2, name: 'dune_sand', muS: 0.6, muK: 0.5, rolling: 0.2, sink: 0.06, sinkDrag: 2.4, restitution: 0.12, repose: 32, loose: true, grip: 0.68, dust: 1.25, z0: 2e-4, threshold: 5 }),
  Object.freeze({ id: 3, name: 'gravel', muS: 0.72, muK: 0.62, rolling: 0.05, sink: 0.01, sinkDrag: 0.6, restitution: 0.3, repose: 35, loose: true, grip: 0.88, dust: 0.25, z0: 3e-3, threshold: 14 }),
  Object.freeze({ id: 4, name: 'hardpan', muS: 0.8, muK: 0.68, rolling: 0.02, sink: 0, sinkDrag: 0.15, restitution: 0.42, repose: 0, loose: false, grip: 0.97, dust: 0.45, z0: 5e-4, threshold: 10 }),
  Object.freeze({ id: 5, name: 'salt_crust', muS: 0.66, muK: 0.55, rolling: 0.03, sink: 0.005, sinkDrag: 0.3, restitution: 0.36, repose: 0, loose: false, grip: 0.9, dust: 0.35, z0: 1e-4, threshold: 9 }),
  Object.freeze({ id: 6, name: 'mud', muS: 0.38, muK: 0.28, rolling: 0.25, sink: 0.08, sinkDrag: 3.5, restitution: 0.05, repose: 20, loose: true, grip: 0.45, dust: 0, z0: 1e-3, threshold: Infinity }),
  Object.freeze({ id: 7, name: 'rock', muS: 0.9, muK: 0.75, rolling: 0.015, sink: 0, sinkDrag: 0.05, restitution: 0.48, repose: 0, loose: false, grip: 1, dust: 0.05, z0: 0.03, threshold: Infinity }),
])

/** A class by id (1–7); anything else reads as plain sand. */
export const surfaceOf = (id) => SURFACES[id] ?? SURFACES[1]

/** The slope, degrees, past which a walker's footing or a resting stone gives: repose on loose ground, atan μs on firm. */
export const slideAngle = (id) => {
  const s = surfaceOf(id)
  return s.loose ? s.repose : Math.atan(s.muS) / DEG
}

/** The slope, degrees, of a surface whose normal's up component is ny. */
export const slopeOf = (ny) => Math.acos(Math.min(1, Math.max(-1, ny))) / DEG

/**
 * What a slope does to something resting on a class: whether it holds, and
 * if not, the downhill acceleration (m/s²). Loose ground flows as a bed at its
 * dynamic angle, about two degrees under repose (an avalanche on a slip face
 * stops just below where it started); firm ground lets go as a Coulomb slide,
 * a = g (sin θ − μk cos θ).
 */
export function reposeSlide(id, slopeDeg) {
  const s = surfaceOf(id)
  const limit = slideAngle(id)
  if (!(slopeDeg > limit)) return { holds: true, accel: 0, limit }
  const t = slopeDeg * DEG
  const mu = s.loose ? Math.tan((s.repose - 2) * DEG) : s.muK
  return { holds: false, accel: Math.max(0, G * (Math.sin(t) - mu * Math.cos(t))), limit }
}

/**
 * A walker's pace on a class, as a share of their flat-ground pace, going
 * `rise` (the slope's tangent along the step, + uphill). Tobler's hiking
 * function, v ∝ exp(−3.5 |s + 0.05|), steeper still on ground that gives
 * underfoot (each step sinks and slips back), times the footing's grip.
 */
export function walkerPace(id, rise) {
  const s = surfaceOf(id)
  const k = 3.5 * (1 + s.sink / 0.03 * 0.45)
  const tobler = Math.exp(-k * Math.abs(rise + 0.05)) / Math.exp(-k * 0.05)
  return s.grip * Math.min(1.12, Math.max(0.12, tobler))
}

/**
 * How fast a body's skid along a class dies, per second: rolling resistance
 * as a deceleration (Crr g cos θ, m/s²) and the loose bed's drag, which bites
 * hardest on small bodies (a pebble ploughs, a boulder rides over).
 */
export function groundDrag(id, { radius = 0.5, ny = 1 } = {}) {
  const s = surfaceOf(id)
  return { rolling: s.rolling * G * Math.max(0, ny), sinkDrag: s.sinkDrag * (s.sink / (s.sink + Math.max(0.01, radius))) }
}

/**
 * The 10 m wind's saltation flux on a class, 0..1: Owen's form of Bagnold's
 * law, q ∝ U³ (1 − (Uₜ/U)²), zero below the class's threshold, scaled to 1
 * at 20 m/s on dune sand (as air/dust.js does for the whole land).
 */
export function saltationFlux(id, u10) {
  const t = surfaceOf(id).threshold
  if (!(u10 > t)) return 0
  const q = (u, th) => u * u * u * (1 - (th / u) ** 2)
  return Math.min(1.5, q(u10, t) / q(20, SURFACES[2].threshold))
}

/**
 * Dust and sand a moving foot, wheel or repulsor throws up, plus what the wind
 * already lifts there: a rate in [0, ~2] for a particle system to scale.
 */
export function kickUp(id, speed, u10 = 0) {
  const s = surfaceOf(id)
  return s.dust * Math.max(0, speed - 0.4) ** 1.5 * 0.12 + saltationFlux(id, u10)
}

/**
 * The physics class a baked land texel reads as: its biggest share of the
 * land's own classes (land.json: pan, hardpan, reg, sand, softRock,
 * sandstone, damp, town), then the slope. Sand on a dune's flank, or any sand
 * past 14°, is dune sand; sand steeper than it can hold has slid off to rock.
 * Used where the v003 categorical ids have not streamed in.
 */
export const LAND_CLASS_PHYSICS = Object.freeze({ pan: 5, hardpan: 4, reg: 3, sand: 1, softRock: 7, sandstone: 7, damp: 6, town: 4 })

export function physicsFromLand(shares, slopeDeg = 0) {
  let best = null, top = -1
  for (const [name, share] of Object.entries(shares ?? {})) if (share > top && LAND_CLASS_PHYSICS[name]) [best, top] = [name, share]
  const id = best ? LAND_CLASS_PHYSICS[best] : PHYSICS_IDS.sand
  return physicsFromSlope(id, slopeDeg)
}

/** A class with the slope's say: sand steepened to a dune face, loose beds past their repose shed to rock or talus. */
export function physicsFromSlope(id, slopeDeg) {
  if (id === PHYSICS_IDS.sand && slopeDeg > 14) id = PHYSICS_IDS.dune_sand
  if ((id === PHYSICS_IDS.sand || id === PHYSICS_IDS.dune_sand) && slopeDeg > 38) return PHYSICS_IDS.rock
  if (id === PHYSICS_IDS.gravel && slopeDeg > 42) return PHYSICS_IDS.rock
  return id
}

/**
 * A ground reader for the physics: `(x, z) → physics id`. From a v003
 * categorical sampler when there is one (`categoricalAt(x, z)` → the packed
 * byte), else from the baked land's class shares (`share(name, x, z)`), else
 * from the slope alone (rock on cliffs, gravel on talus, sand between).
 */
export function createSurfaceReader({ categoricalAt = null, share = null, names = null, sample = null } = {}) {
  const at = [0, 0, 0, 0]
  const slope = (x, z) => (sample ? slopeOf(sample(x, z, at)[2]) : 0)
  return (x, z) => {
    if (categoricalAt) {
      const v = categoricalAt(x, z)
      if (v && (v & 15) >= 1 && (v & 15) <= 7) return v & 15
    }
    const deg = slope(x, z)
    if (share && names) {
      const shares = {}
      for (const n of names) shares[n] = share(n, x, z)
      return physicsFromLand(shares, deg)
    }
    if (deg > 40) return PHYSICS_IDS.rock
    if (deg > 26) return PHYSICS_IDS.gravel
    return physicsFromSlope(PHYSICS_IDS.sand, deg)
  }
}
