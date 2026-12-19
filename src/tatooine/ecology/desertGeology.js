// The desert's geomorphology and where things lie on it: outcrops and slabs
// of the face standing out of cliffs, caprock overhanging their brinks, talus
// below them with aprons of fractured blocks, angular crags on ridges,
// yardangs carved along the wind on the open flats, sand tails in the lee of
// the rocks, cobbles in the washes, scrub in the lee, and the settlements'
// and roads' dressing. Pure and deterministic from the height function and a
// seed: no three.js, no data files.
//
// Curvature here is -(h_xx + h_zz): positive on convex ridges, negative in
// concave troughs. Sizes are metres: a rock's `scale` is its width.

import { WIND_TOWARD } from '../air/wind.js'
import { fbm, hash2 } from '../land/noise.js'

const DEG = 180 / Math.PI
const TAU = Math.PI * 2

/**
 * The prevailing wind (x, z), blowing toward: the region's, from 250° toward
 * 70° (air/wind.js, planet/wind.json), east-north-east in the stage frame.
 * Scrub shelters and sand tails lie downwind of rock; yardangs run along it.
 */
export const WIND_DIR = WIND_TOWARD

/** Height over width (a yardang's or a sand tail's: over its length) of each rock archetype; rockGeometry.js builds to these. */
export const ROCK_ASPECT = Object.freeze({
  boulder: 0.72, scree: 0.42, block: 0.5, crag: 1.35, outcrop: 0.8, cobble: 0.48,
  slab: 0.85, caprock: 0.45, yardang: 0.3, sandtail: 0.08,
})

/** How many shapes rockGeometry.js makes of each archetype; a rock wears one, by its own hash. */
export const ROCK_VARIANTS = Object.freeze({ boulder: 2, scree: 2, block: 2, crag: 3, outcrop: 2, cobble: 1, slab: 3, caprock: 2, yardang: 2, sandtail: 2 })

/** A rock's width across over its length along local x (a yardang is long and narrow). */
const WIDTH_OF = Object.freeze({ yardang: 0.28 })

/** The yaw that turns a rock's local +x (a yardang's tail, a sand tail's thin end) downwind. */
export const DOWNWIND_YAW = Math.atan2(-WIND_DIR[1], WIND_DIR[0])

export const ROAD_CLEARANCE = 4.5
export const PAD_CLEARANCE = 3

const road = (id, points) => Object.freeze({ id, points: Object.freeze(points.map((p) => Object.freeze(p))) })

export const DEFAULT_ROADS = Object.freeze([
  road('mos_eisley_thoroughfare', [[-170, 92], [-132, 82], [-96, 66], [-62, 46], [-34, 26]]),
  road('canyon_pass', [[-34, 26], [-8, 8], [14, -14], [44, -30], [62, -54]]),
  road('lars_track', [[62, -54], [76, -74], [112, -92], [150, -104]]),
  road('jabba_approach', [[44, -30], [66, 2], [78, 40], [94, 72], [112, 90]]),
  road('espa_spur', [[-34, 26], [-44, -12], [-52, -52], [-62, -74]]),
])

const pad = (id, x, z, r) => Object.freeze({ id, x, z, r })
const settlement = (s) => Object.freeze({ ...s, pads: Object.freeze(s.pads) })

export const DEFAULT_SETTLEMENTS = Object.freeze([
  settlement({
    id: 'mos_eisley', kind: 'town', x: -98, z: 90, radius: 48,
    pads: [pad('bay_94', -126, 118, 27), pad('cantina', -84, 87, 15), pad('mos_eisley_street', -108, 50, 13)],
    awnings: 10, crates: 8, braziers: 6, droids: 8, jawas: 3, vaporators: true,
  }),
  settlement({
    id: 'mos_espa', kind: 'market', x: -84, z: -96, radius: 30,
    pads: [pad('espa_market', -84, -96, 18)],
    awnings: 9, crates: 6, braziers: 4, droids: 5, jawas: 2, vaporators: true,
  }),
  settlement({
    id: 'lars_homestead', kind: 'homestead', x: 96, z: -64, radius: 22,
    pads: [pad('lars_courtyard', 96, -64, 13), pad('bantha_grazing', 54, -28, 17)],
    awnings: 0, crates: 3, braziers: 2, droids: 2, vaporators: true, banthas: 5,
  }),
  settlement({
    id: 'jabbas_palace', kind: 'palace', x: 136, z: 112, radius: 36,
    pads: [pad('palace_tower', 136, 112, 26)],
    awnings: 0, crates: 5, braziers: 6, droids: 0, vaporators: false,
  }),
])

/** Distance from (x, z) to a polyline of [x, z] points. */
export function distanceToPolyline2D(x, z, points) {
  if (!points?.length) return Infinity
  if (points.length === 1) return Math.hypot(x - points[0][0], z - points[0][1])
  let best = Infinity
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1]
    const bx = points[i][0] - ax, bz = points[i][1] - az
    const len2 = bx * bx + bz * bz
    const t = len2 > 0 ? Math.min(1, Math.max(0, ((x - ax) * bx + (z - az) * bz) / len2)) : 0
    best = Math.min(best, Math.hypot(x - ax - bx * t, z - az - bz * t))
  }
  return best
}

/** Distance to the nearest road's centreline. */
export function roadSdf(x, z, roads = DEFAULT_ROADS) {
  let best = Infinity
  for (const r of roads) best = Math.min(best, distanceToPolyline2D(x, z, r.points ?? r))
  return best
}

/** Signed distance to the nearest building pad's edge (negative inside). */
export function settlementSdf(x, z, settlements = DEFAULT_SETTLEMENTS) {
  let best = Infinity
  for (const s of settlements) {
    for (const p of s.pads ?? [{ x: s.x, z: s.z, r: s.radius }]) best = Math.min(best, Math.hypot(x - p.x, z - p.z) - p.r)
  }
  return best
}

/** Height, normal, slope, curvature and downhill bearing by central differences. */
export function sampleTerrainFeatures(heightFn, x, z, step = 1.5) {
  const y = heightFn(x, z)
  const e = heightFn(x + step, z), w = heightFn(x - step, z)
  const s = heightFn(x, z + step), n = heightFn(x, z - step)
  const gx = (e - w) / (2 * step), gz = (s - n) / (2 * step)
  const len = Math.hypot(gx, 1, gz)
  const slopeRad = Math.atan(Math.hypot(gx, gz))
  return {
    y,
    nx: -gx / len,
    ny: 1 / len,
    nz: -gz / len,
    slopeRad,
    slopeDeg: slopeRad * DEG,
    curvature: -(e + w + s + n - 4 * y) / (step * step),
    aspectRad: Math.atan2(-gz, -gx),
  }
}

export function classifyGeologyBand({ slopeDeg, curvature, roadDist = Infinity, settlementDist = Infinity }) {
  if (roadDist < ROAD_CLEARANCE) return 'road_clear'
  if (settlementDist < PAD_CLEARANCE) return 'settlement_clear'
  if (curvature < -0.006 && slopeDeg < 12) return 'wadi_wash'
  if (curvature > 0.004 && slopeDeg >= 10 && slopeDeg <= 48) return 'ridge_outcrop'
  if (slopeDeg >= 14 && slopeDeg <= 36) return slopeDeg < 23 ? 'talus_lower' : 'talus_upper'
  if (slopeDeg > 36) return 'cliff_face'
  return 'desert_flat'
}

// What each band grows: archetype, how many tries a cell gets, width range,
// and how far the rock leans with the ground (0 upright, 1 along the normal).
const BAND_ROCKS = Object.freeze({
  talus_lower: { type: 'boulder', tries: 3, chance: 0.72, min: 1.8, max: 4.2, lean: 0.4 },
  talus_upper: { type: 'scree', tries: 6, chance: 0.8, min: 0.55, max: 1.65, lean: 0.4 },
  ridge_outcrop: { type: 'crag', tries: 2, chance: 0.5, min: 1.8, max: 5.5, lean: 0.12 },
  // pressed into the face, leaning most of the way with it, so it stands out of the cliff, not on it
  cliff_face: { type: 'outcrop', tries: 2, chance: 0.6, min: 3, max: 8, lean: 0.62 },
  wadi_wash: { type: 'cobble', tries: 6, chance: 0.7, min: 0.22, max: 0.9, lean: 0.8 },
})
// A band's second kind, drawn from its own hashes: slabs of the face itself, larger than its outcrops, pressed into the cliff
const BAND_EXTRA = Object.freeze({
  cliff_face: { type: 'slab', tries: 2, chance: 0.45, min: 4, max: 10, lean: 0.7 },
})

// Caprock along a cliff's brink: where the face meets the flat top within BRINK.reach metres uphill
const CAPROCK = Object.freeze({ type: 'caprock', chance: 0.65, min: 6, max: 16, lean: 0.15 })
const BRINK = Object.freeze({ faceDeg: 34, topDeg: 12, reach: 14 })

// Yardang fields on the open flats, where broad noise says the soft beds come to the surface
const YARDANG = Object.freeze({ type: 'yardang', chance: 0.18, min: 6, max: 25, lean: 0.2, flatDeg: 6, field: 0.62, roadMargin: 14, padMargin: 40 })

// Sand tails in the lee of the bigger rocks on gentle ground: [shortest, longest] times the rock's width
const TAIL = Object.freeze({ type: 'sandtail', lean: 1, share: 0.78, maxDeg: 25, length: [2, 3.5] })
const TAILED = new Set(['boulder', 'slab', 'outcrop', 'crag', 'yardang'])

// The fractured blocks split off a fallen boulder or shed at a cliff's foot,
// lying where they rolled to: on the apron or the flat below it.
const APRON_BLOCK = Object.freeze({ type: 'block', min: 0.4, max: 1.6, lean: 0.55 })
const APRON_BANDS = new Set(['talus_lower', 'talus_upper', 'desert_flat'])

// The scree a cliff sheds with its blocks, on the talus below it only
const APRON_SCREE = Object.freeze({ type: 'scree', min: 0.4, max: 1.2, lean: 0.4 })
const SCREE_BANDS = new Set(['talus_lower', 'talus_upper'])

// which rocks a cap keeps first: the land's bones, then its talus, then the small change, then the sand
const THIN_RANK = Object.freeze({ outcrop: 0, crag: 0, slab: 0, caprock: 0, boulder: 1, block: 1, scree: 1, yardang: 1, sandtail: 1.5, cobble: 2 })

export function planDesertEcology({
  heightFn, bounds = 180, cellSize = 10, seed = 42,
  roads = DEFAULT_ROADS, settlements = DEFAULT_SETTLEMENTS, maxRocks = 4000,
} = {}) {
  if (typeof heightFn !== 'function') throw new TypeError('planDesertEcology needs a heightFn(x, z)')
  const inside = (x, z) => Math.abs(x) <= bounds && Math.abs(z) <= bounds
  const at = (x, z) => {
    const f = sampleTerrainFeatures(heightFn, x, z)
    f.roadDist = roadSdf(x, z, roads)
    f.settlementDist = settlementSdf(x, z, settlements)
    f.band = classifyGeologyBand(f)
    return f
  }
  const clear = (f, radius = 0) => f.roadDist >= ROAD_CLEARANCE + radius && f.settlementDist >= PAD_CLEARANCE + radius

  const rocks = [], scrub = [], ribcages = []
  // `count` blocks round (x, z), biased downhill of it, each a fraction of `size` and where it may lie
  const apron = (x, z, f0, size, count, r, order = null, spec = APRON_BLOCK, bands = APRON_BANDS) => {
    for (let k = 0; k < count; k++) {
      const a = f0.aspectRad + (r(k * 6) - 0.5) * 2.4
      const d = size * (0.55 + 1.1 * r(k * 6 + 1))
      const bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d
      if (!inside(bx, bz)) continue
      const f = at(bx, bz)
      if (!bands.has(f.band)) continue
      const scale = Math.min(spec.max, Math.max(spec.min, size * (0.16 + 0.24 * r(k * 6 + 2))))
      if (!clear(f, scale * 0.5)) continue
      rocks.push(seatRock(heightFn, { x: bx, z: bz, scale, spec, f, yaw: r(k * 6 + 3) * TAU, embed: 0.18 + 0.14 * r(k * 6 + 4), tint: r(k * 6 + 5), order: order ?? r(k * 6 + 5), variant: r(k * 6 + 2) }))
    }
  }
  const caprocks = []
  // caprock on the brink above a cliff cell: walk uphill to where the face meets the top, and seat the
  // cap a little back from the edge so its hard lip overhangs the face
  const brink = (cx, cz, f0, r) => {
    if (f0.slopeDeg < BRINK.faceDeg || r(0) > CAPROCK.chance) return
    const ux = -Math.cos(f0.aspectRad), uz = -Math.sin(f0.aspectRad)
    let d = 1
    while (d <= BRINK.reach && sampleTerrainFeatures(heightFn, cx + ux * d, cz + uz * d).slopeDeg > BRINK.topDeg + 8) d += 1
    if (d > BRINK.reach) return
    const scale = CAPROCK.min + (CAPROCK.max - CAPROCK.min) * r(1) ** 1.4
    const back = scale * 0.3
    const x = cx + ux * (d + back), z = cz + uz * (d + back)
    if (!inside(x, z) || caprocks.some((c) => Math.hypot(c.x - x, c.z - z) < (c.scale + scale) * 0.3)) return
    const f = at(x, z)
    const top = sampleTerrainFeatures(heightFn, x + ux * scale * 0.3, z + uz * scale * 0.3)
    if (f.slopeDeg > BRINK.topDeg || top.slopeDeg > BRINK.topDeg + 3 || !clear(f, scale * 0.5)) return
    rocks.push(seatRock(heightFn, { x, z, scale, spec: CAPROCK, f, yaw: r(2) * TAU, embed: 0.18 + 0.08 * r(3), tint: r(4), order: r(5), variant: r(6) }))
    caprocks.push(rocks.at(-1))
  }
  // yardangs: in fields where broad noise brings the soft beds up, on open flats clear of the roads and towns,
  // each turned along the wind (a little either way) with its blunt head into it
  const yardang = (x0, z0, r) => {
    if (r(0) > YARDANG.chance) return
    const x = x0 + r(1) * cellSize, z = z0 + r(2) * cellSize
    if (!inside(x, z) || fbm(x, z, seed + 77, 260, 1, 2, 0.5)[0] < YARDANG.field) return
    const f = at(x, z)
    const scale = YARDANG.min + (YARDANG.max - YARDANG.min) * r(3) ** 1.5
    if (f.band !== 'desert_flat' || f.slopeDeg > YARDANG.flatDeg) return
    if (f.roadDist < ROAD_CLEARANCE + YARDANG.roadMargin + scale * 0.5 || f.settlementDist < YARDANG.padMargin + scale * 0.5) return
    rocks.push(seatRock(heightFn, { x, z, scale, spec: YARDANG, f, yaw: DOWNWIND_YAW + (r(4) - 0.5) * 0.28, embed: 0.18 + 0.1 * r(5), tint: r(6), order: r(7), variant: r(8) }))
  }
  const cells = Math.ceil((2 * bounds) / cellSize)
  for (let i = 0; i < cells; i++) {
    for (let j = 0; j < cells; j++) {
      const x0 = -bounds + i * cellSize, z0 = -bounds + j * cellSize
      const rnd = (k) => hash2(i, j, seed * 131 + k)
      const cx = x0 + rnd(1) * cellSize, cz = z0 + rnd(2) * cellSize
      const centre = at(cx, cz)
      // the band's rocks, then its second kind from hashes of its own (so the first kind lies as it always has)
      for (const [spec, key] of [[BAND_ROCKS[centre.band], 100], [BAND_EXTRA[centre.band], 1100]]) for (let t = 0; spec && t < spec.tries; t++) {
        const r = (k) => rnd(key + t * 16 + k)
        if (r(0) > spec.chance) continue
        const x = x0 + r(1) * cellSize, z = z0 + r(2) * cellSize
        if (!inside(x, z)) continue
        const f = at(x, z)
        // each rock must earn its band where it lies, not where the cell does
        if (f.band !== centre.band) continue
        const scale = spec.min + (spec.max - spec.min) * r(3) ** 1.6
        if (!clear(f, scale * 0.5)) continue
        rocks.push(seatRock(heightFn, { x, z, scale, spec, f, yaw: r(4) * TAU, embed: 0.18 + 0.14 * r(5), tint: r(6), order: r(7), variant: r(8) }))
        // a boulder lies among its own fragments, most of them below it
        // (thinned with it: a cap that drops the boulder drops its fragments)
        if (spec.type === 'boulder') apron(x, z, f, scale, 2 + Math.floor(r(9) * 3), (k) => r(40 + k), rocks.at(-1).order)
      }
      // a cliff sheds its blocks to its foot, a cell or two downhill: a dense skirt of two to five,
      // a few more close under the face, and scree among them where the foot is talus
      if (centre.band === 'cliff_face') {
        const down = 1 + rnd(500) * 1.5
        const fx = cx + Math.cos(centre.aspectRad) * cellSize * down, fz = cz + Math.sin(centre.aspectRad) * cellSize * down
        if (inside(fx, fz)) {
          const f = at(fx, fz)
          if (APRON_BANDS.has(f.band)) {
            apron(fx, fz, f, 3 + rnd(501) * 3, 2 + Math.floor(rnd(502) * 4), (k) => rnd(510 + k))
            apron(fx, fz, f, 2 + rnd(503) * 2, 2 + Math.floor(rnd(504) * 4), (k) => rnd(540 + k), null, APRON_SCREE, SCREE_BANDS)
          }
        }
        const nx = cx + Math.cos(centre.aspectRad) * cellSize * 0.6, nz = cz + Math.sin(centre.aspectRad) * cellSize * 0.6
        if (inside(nx, nz)) {
          const f = at(nx, nz)
          if (APRON_BANDS.has(f.band)) apron(nx, nz, f, 2 + rnd(505) * 2, Math.floor(rnd(506) * 3), (k) => rnd(570 + k))
        }
        brink(cx, cz, centre, (k) => rnd(600 + k))
      }
      if (centre.band === 'desert_flat') yardang(x0, z0, (k) => rnd(700 + k))
      // wadi margins: faintly to strongly concave, gentle ground
      if (centre.curvature < -0.002 && centre.slopeDeg < 16) {
        for (let t = 0; t < 2; t++) {
          if (rnd(300 + t) > 0.4) continue
          const x = x0 + rnd(310 + t) * cellSize, z = z0 + rnd(320 + t) * cellSize
          if (!inside(x, z)) continue
          const f = at(x, z)
          if (f.curvature >= -0.002 || f.slopeDeg >= 16 || !clear(f, 0.6)) continue
          scrub.push({ x, y: f.y, z, yaw: rnd(330 + t) * TAU, scale: 0.6 + rnd(340 + t) * 0.8, habitat: 'wadi', anchor: -1 })
        }
      }
      if (ribcages.length < 6 && rnd(400) < 0.035 && centre.slopeDeg < 9 && centre.settlementDist > 42) {
        const scale = rnd(401) < 0.3 ? 9 + rnd(402) * 4 : 3.5 + rnd(402) * 1.5
        const spaced = ribcages.every((c) => Math.hypot(c.x - cx, c.z - cz) > 55)
        if (spaced && inside(cx, cz) && clear(centre, scale * 0.5)) ribcages.push({ x: cx, y: centre.y, z: cz, yaw: rnd(403) * TAU, scale })
      }
    }
  }

  // the sand each bigger rock holds in its lee, on gentle ground downwind of it, its head against the rock
  const tails = []
  rocks.forEach((rock, n) => {
    if (!TAILED.has(rock.type) || hash2(n, 11, seed) > TAIL.share) return
    const length = rock.scale * (WIDTH_OF[rock.type] ?? 1) * (TAIL.length[0] + (TAIL.length[1] - TAIL.length[0]) * hash2(n, 12, seed))
    const reach = rock.scale * 0.35 + length * 0.5
    const x = rock.x + WIND_DIR[0] * reach, z = rock.z + WIND_DIR[1] * reach
    if (!inside(x, z)) return
    const f = at(x, z)
    const head = sampleTerrainFeatures(heightFn, x - WIND_DIR[0] * length * 0.4, z - WIND_DIR[1] * length * 0.4)
    const tip = sampleTerrainFeatures(heightFn, x + WIND_DIR[0] * length * 0.45, z + WIND_DIR[1] * length * 0.45)
    // Reject sand tails whose tip overhangs a steep cliff brink or sharp ridge crest (no floating pancakes on canyon rims)
    const drop = f.y - tip.y
    if (f.slopeDeg > TAIL.maxDeg || head.slopeDeg > TAIL.maxDeg || tip.slopeDeg > TAIL.maxDeg || drop > length * 0.32 || f.curvature > 0.025 || !clear(f, length * 0.25)) return
    const tail = seatRock(heightFn, { x, z, scale: length, spec: TAIL, f, yaw: DOWNWIND_YAW + (hash2(n, 13, seed) - 0.5) * 0.16, embed: 0.18 + 0.04 * hash2(n, 14, seed), tint: 1, order: hash2(n, 15, seed), variant: hash2(n, 16, seed) })
    tail.of = rock
    tails.push(tail)
  })

  // a cap drops the small things first (a cliff keeps its outcrops and talus, then the sand in their lee,
  // before a wash keeps every cobble), and within a kind thins by each rock's own
  // hash, so it never strips one side of the map; a tail goes with its rock
  const rank = (r) => THIN_RANK[r.type] ?? 2
  let kept = [...rocks, ...tails]
  if (kept.length > maxRocks) {
    const chosen = new Set()
    for (const r of [...kept].sort((a, b) => rank(a) - rank(b) || a.order - b.order)) {
      if (chosen.size >= maxRocks) break
      if (!r.of || chosen.has(r.of)) chosen.add(r)
    }
    kept = kept.filter((r) => chosen.has(r))
  }
  const index = new Map(kept.map((r, i) => [r, i]))
  for (const r of kept) {
    if (!r.of) continue
    r.anchor = index.get(r.of)
    delete r.of
  }

  kept.forEach((rock, anchor) => {
    if (rock.type !== 'boulder' || hash2(anchor, 7, seed) > 0.55) return
    const reach = rock.scale * 0.5 + 0.5
    const x = rock.x + WIND_DIR[0] * reach, z = rock.z + WIND_DIR[1] * reach
    if (!inside(x, z)) return
    const f = at(x, z)
    if (f.slopeDeg > 30 || !clear(f, 0.4)) return
    scrub.push({ x, y: f.y, z, yaw: hash2(anchor, 8, seed) * TAU, scale: 0.45 + hash2(anchor, 9, seed) * 0.7, habitat: 'lee', anchor })
  })

  const plan = {
    rocks: kept,
    scrub,
    ribcages,
    vaporators: planVaporators({ at, inside, settlements, seed }),
    ...planDressing({ heightFn, roads, settlements, seed, bounds }),
  }
  const byType = {}
  for (const r of kept) byType[r.type] = (byType[r.type] ?? 0) + 1
  plan.stats = {
    rocks: kept.length, rocksConsidered: rocks.length + tails.length, byType,
    scrub: scrub.length, ribcages: ribcages.length, vaporators: plan.vaporators.length,
  }
  return plan
}

// Seat a rock so its base is deeply rooted in the final (post-cliff-lift) ground:
// lean it partway toward the surface normal, embed proportionally to footprint radius
// and local slope (and extra convexity drop for canyon-rim crags so zero crags perch
// or hover), and verify both inner and outer footing rings stay below the terrain.
function seatRock(heightFn, { x, z, scale, spec, f, yaw, embed, tint, order, variant = 0 }) {
  const height = scale * ROCK_ASPECT[spec.type]
  const ux = f.nx * spec.lean, uz = f.nz * spec.lean, uy = 1 - spec.lean + f.ny * spec.lean
  const len = Math.hypot(ux, uy, uz)
  const up = [ux / len, uy / len, uz / len]
  const radius = scale * 0.5
  const slopeTan = Math.min(1.3, Math.tan(f.slopeRad))
  const isCrag = spec.type === 'crag'
  const isTail = spec.type === 'sandtail'
  // Embed -0.30 to -0.45 * radius (deeper on slopes and convex canyon rims), keeping embed in [0.18, 0.32].
  const radiusSink = isTail ? 0 : radius * (isCrag ? 0.45 + 0.1 * Math.min(1, slopeTan) : 0.3 + 0.12 * Math.min(1, slopeTan))
  const rimSink = isCrag ? height * 0.34 + Math.max(0, f.curvature) * scale * 0.8 + radius * 0.22 * slopeTan : 0
  let baseY = f.y - Math.max(embed * height, radiusSink + rimSink)
  const rings = isTail ? [0.35] : isCrag ? [0.35, 0.55] : [0.35, 0.5]
  const margin = isTail ? 0 : isCrag ? radius * 0.24 : radius * 0.08
  const convex = !isTail && f.curvature > 0.008
  for (const ring of rings) {
    for (let k = 0; k < 8; k++) {
      const dx = Math.cos((k / 8) * TAU) * scale * ring, dz = Math.sin((k / 8) * TAU) * scale * ring
      const tiltLift = (up[0] * dx + up[2] * dz) / up[1]
      const hHere = heightFn(x + dx, z + dz)
      // On convex brinks/ridges never let uphill tilt lift a rock above the downhill footing rim
      baseY = Math.min(baseY, hHere + (convex ? Math.min(0, tiltLift) : tiltLift) - margin)
    }
  }
  return {
    type: spec.type, variant: Math.min(ROCK_VARIANTS[spec.type] - 1, Math.floor(variant * ROCK_VARIANTS[spec.type])),
    band: f.band, x, y: baseY + height / 2, z, baseY, groundY: f.y, scale, height, yaw, up, embed, tint, order,
    slopeDeg: f.slopeDeg, curvature: f.curvature,
  }
}

// Moisture vaporators stand in orderly arcs off each settlement, 32-125 m from
// the nearest building.
function planVaporators({ at, inside, settlements, seed }) {
  const out = []
  settlements.forEach((s, si) => {
    if (!s.vaporators) return
    for (const [line, offset] of [34, 52].entries()) {
      const radius = s.radius + offset
      const count = Math.floor((TAU * radius) / 24)
      const start = hash2(si, line, seed + 500) * TAU
      for (let k = 0; k < count; k++) {
        const a = start + (k / count) * TAU
        const x = s.x + Math.cos(a) * radius, z = s.z + Math.sin(a) * radius
        if (!inside(x, z)) continue
        const f = at(x, z)
        if (f.settlementDist < 32 || f.settlementDist > 125 || f.roadDist < 6 || f.slopeDeg > 14) continue
        out.push({ x, y: f.y, z, yaw: -a, scale: 1, settlement: s.id, line })
      }
    }
  })
  return out
}

// Awnings, crates, braziers and the living things: anchors and routes only.
function planDressing({ heightFn, roads, settlements, seed, bounds }) {
  const awnings = [], crates = [], braziers = [], banthas = [], dewbacks = [], droids = [], jawas = [], speeders = []
  const inside = (x, z) => Math.abs(x) <= bounds && Math.abs(z) <= bounds

  settlements.forEach((s, si) => {
    const pads = s.pads ?? [{ x: s.x, z: s.z, r: s.radius }]
    // anchors stand on a ring just off a pad, clear of the roads and of other pads
    const ring = (count, out, key, gap, make) => {
      for (let k = 0, made = 0; made < count && k < count * 6; k++) {
        const p = pads[k % pads.length]
        const a = hash2(si, k, seed + key) * TAU
        const x = p.x + Math.cos(a) * (p.r + gap), z = p.z + Math.sin(a) * (p.r + gap)
        if (!inside(x, z) || roadSdf(x, z, roads) < 3.6 || settlementSdf(x, z, settlements) < gap - 0.5) continue
        if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 3.4)) continue
        out.push(make(x, z, a, k))
        made++
      }
    }
    const stand = (x, z, a, k) => ({ x, y: heightFn(x, z), z, yaw: Math.atan2(-Math.cos(a), -Math.sin(a)), scale: 0.9 + hash2(k, si, seed + 61) * 0.25, settlement: s.id })
    ring(s.awnings ?? 0, awnings, 600, 3.5, (x, z, a, k) => ({ ...stand(x, z, a, k), tintIndex: k % 5 }))
    const clusters = []
    ring(s.crates ?? 0, clusters, 700, 6.5, stand)
    clusters.forEach((c, ci) => {
      for (let n = 0; n < 4; n++) {
        const x = c.x + (n % 2) * 0.95 - 0.45, z = c.z + (n === 2 ? 0.95 : 0)
        const stacked = n === 3
        const cx2 = stacked ? c.x : x, cz2 = stacked ? c.z : z
        crates.push({
          x: cx2, y: heightFn(cx2, cz2) + (stacked ? 0.9 : 0), z: cz2,
          yaw: hash2(ci, n, seed + 701) * TAU, scale: stacked ? 0.8 : 1, settlement: s.id,
        })
      }
    })
    ring(s.braziers ?? 0, braziers, 800, 2.4, stand)

    for (let k = 0; k < (s.droids ?? 0); k++) {
      const p = pads[k % pads.length]
      const kind = ['r2d2', 'c3po', 'gonk_droid', 'mouse_droid'][k % 4]
      droids.push({
        kind, settlement: s.id, homeX: p.x, homeZ: p.z, radius: p.r + 4 + hash2(si, k, seed + 900) * 4,
        phase: hash2(si, k, seed + 901) * TAU, speed: kind === 'mouse_droid' ? 1.8 : kind === 'gonk_droid' ? 0.35 : 0.8,
        direction: k % 2 ? 1 : -1,
      })
    }
    for (let k = 0; k < (s.jawas ?? 0); k++) {
      const p = pads[k % pads.length]
      jawas.push({
        kind: 'jawa', settlement: s.id, homeX: p.x, homeZ: p.z, radius: p.r + 5 + hash2(si, k, seed + 920) * 5,
        phase: hash2(si, k, seed + 921) * TAU, speed: 0.72, direction: k % 2 ? -1 : 1,
      })
    }
    for (let k = 0; k < (s.banthas ?? 0); k++) {
      const a = 2.2 + (hash2(si, k, seed + 950) - 0.5) * 1.1
      const d = s.radius + 16 + hash2(si, k, seed + 951) * 18
      banthas.push({
        kind: 'bantha', herd: s.id, homeX: s.x + Math.cos(a) * d, homeZ: s.z + Math.sin(a) * d,
        radius: 2 + hash2(si, k, seed + 952) * 3, phase: hash2(si, k, seed + 953) * TAU, speed: 0.35,
      })
    }
  })

  const routes = roads.map((r, i) => ({ id: r.id ?? `road_${i}`, points: r.points ?? r })).filter((r) => r.points.length > 1)
  routes.slice(0, 2).forEach((route, i) => {
    dewbacks.push({ kind: 'dewback', rider: 'sandtrooper', route: route.id, points: route.points, s0: 18 + i * 37, speed: 1.3, lane: 2.6 })
  })
  routes.forEach((route, i) => {
    const bike = i % 2 === 1
    speeders.push({
      kind: bike ? 'speeder_bike_74z' : 'x34_landspeeder', route: route.id, points: route.points,
      s0: hash2(i, 3, seed + 970) * 120, speed: bike ? 19 : 12, lane: 1.6, hover: bike ? 0.8 : 0.5,
    })
  })

  // a broad-noise wobble so herds do not graze in perfect circles
  for (const b of banthas) b.wobble = fbm(b.homeX, b.homeZ, seed, 40, 1, 2, 0)[0]

  return { awnings, crates, braziers, banthas, dewbacks, droids, jawas, speeders }
}
