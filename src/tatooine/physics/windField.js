// The wind where you stand: the region's wind (from 250°, toward 70° ENE, 8
// m/s typical, gusting to 14), the shared weather's storms and haboob fronts
// (sky/weather.js, sky/haboob.js), bent by the land. Ridges speed it up,
// canyons turn it along their walls and squeeze it, and the lee of a cliff or
// a boulder lies in a slow, sheltered pocket. Pure; no three.js.
//
// Clean-room public flow physics:
// - hill speed-up: Jackson & Hunt (1975) linear theory, ΔS ≈ 1.6 H/L over
//   a low 3D hill's crest, less in its hollows (Taylor & Lee 1984 guidelines).
// - channelling: the valley axis is the terrain Hessian's low-curvature
//   eigenvector; flow aligned with a gap speeds up, flow across it leaves the
//   floor in a cavity (Whiteman, Mountain Meteorology, 2000, ch. 10).
// - lee shelter: past a steep crest the flow separates; the recirculation
//   reaches about 3–5 H downwind and the speed is back near 90% by 12–15 H
//   (windbreak and escarpment studies, e.g. Heisler & DeWalle 1988).
// - near the ground: the log law u(z) = u*/κ ln(z/z0), κ = 0.41, with z0 from
//   the surface class (surfacePhysics.js).
import { smoothNoise1 } from '../sky/clock.js'
import { weatherAt } from '../sky/weather.js'
import { FRONT_EDGE, frontAt, haboobFront } from '../sky/haboob.js'
import { saltationFlux, surfaceOf } from './surfacePhysics.js'

/** The region's wind: where it comes from and goes, its typical speed and gusts, and the dune sand's saltation threshold (m/s at 10 m). */
export const REGIONAL = Object.freeze({ fromDeg: 250, towardDeg: 70, typical: 8, gust: 14, saltation: 5 })
export const KARMAN = 0.41
/** Hot desert air near the ground, kg/m³ (about 35 °C at a few hundred metres up). */
export const AIR_DENSITY = 1.15

const DEG = Math.PI / 180
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

/** The unit way (x east, z south) a wind from compass bearing `fromDeg` blows toward. */
export const towardFrom = (fromDeg) => [-Math.sin(fromDeg * DEG), Math.cos(fromDeg * DEG)]

/**
 * The region's wind at an instant, above the land's influence: its way, mean
 * and gust (m/s at 10 m), and the storm. The mean wanders round 8 m/s; a gust
 * every twenty seconds or so lifts it toward 14 (scaled with the mean), and the
 * gusts ride downwind with the flow, so a gust reaches each place in turn. A
 * storm adds the 16 m/s weather.js gives it; a pinned wind (a proof) is the mean.
 */
export function regionalWind(tSeconds, seed, { weather = null, pin = {}, x = 0, z = 0 } = {}) {
  const w = weather ?? weatherAt(tSeconds, seed, pin)
  const fromDeg = Number.isFinite(pin.fromDeg) ? pin.fromDeg : w.windFromDeg ?? REGIONAL.fromDeg
  const dir = towardFrom(fromDeg)
  const hours = tSeconds / 3600
  const storm = w.storm ?? 0
  const mean = Number.isFinite(pin.windSpeed)
    ? pin.windSpeed
    : REGIONAL.typical * (0.7 + 0.6 * smoothNoise1(hours / 5, `${seed}:wind-mean`)) + 16 * storm
  const gust = gustOf(tSeconds, x * dir[0] + z * dir[1], mean, seed)
  return { fromDeg, dir, mean, gust, speed: mean + gust, storm }
}

/** A gust over the mean, m/s, at a distance `along` the wind's way: the packet's phase is carried downwind at the mean. */
export function gustOf(tSeconds, along, mean, seed) {
  const g = smoothNoise1((tSeconds - along / Math.max(1, mean)) / 18, `${seed}:gust`)
  return Math.max(0, (g - 0.5) / 0.5) ** 1.5 * (REGIONAL.gust - REGIONAL.typical) * (mean / REGIONAL.typical)
}

/**
 * A haboob's outflow at a place: the gust front runs ahead of the dust at
 * about 1.3 times the wall's own speed and dies away deep in the storm.
 * Returns { intensity 0..1, dir, speed } (intensity 0: no front here).
 */
export function haboobWind(front, tSeconds, x, z) {
  if (!front) return { intensity: 0, dir: [1, 0], speed: 0 }
  const behind = frontAt(front, tSeconds) - (x * front.dir[0] + z * front.dir[1])
  const intensity = smooth(-FRONT_EDGE, FRONT_EDGE * 0.3, behind) * (1 - smooth(front.length * 0.6, front.length, behind))
  return { intensity, dir: front.dir, speed: front.speed * 1.3 }
}

/**
 * How the land bends a wind blowing toward unit `dir` at (x, z): the speed
 * factor, the new way, the slope-following lift per m/s, and the parts that
 * make them (speedUp, channel, shelter). `obstacles(x, z, r)` lists rocks and
 * houses near a point ({ x, z, r, top }: top their crest's height, metres).
 * The expensive part of the wind; createWindField caches it on a grid.
 */
export function terrainFactors(heightFn, x, z, dir, { radius = 36, obstacles = null, out = {} } = {}) {
  const R = radius, d = R * Math.SQRT1_2
  const h0 = heightFn(x, z)
  const hE = heightFn(x + R, z), hW = heightFn(x - R, z), hS = heightFn(x, z + R), hN = heightFn(x, z - R)
  const hSE = heightFn(x + d, z + d), hSW = heightFn(x - d, z + d), hNE = heightFn(x + d, z - d), hNW = heightFn(x - d, z - d)
  const ring = (hE + hW + hS + hN + hSE + hSW + hNE + hNW) / 8
  const relief = h0 - ring
  // a crest speeds the wind (Jackson–Hunt: 1.6 H/L, H ≈ 2·relief over L ≈ R), a hollow slows it: judged
  // along the wind's own path, so a canyon running with the wind is not a hollow to it
  const hu = heightFn(x - dir[0] * R, z - dir[1] * R), hd = heightFn(x + dir[0] * R, z + dir[1] * R)
  const hu2 = heightFn(x - dir[0] * R * 0.5, z - dir[1] * R * 0.5), hd2 = heightFn(x + dir[0] * R * 0.5, z + dir[1] * R * 0.5)
  const speedUp = clamp((1.6 * 2 * (h0 - (hu + hd + hu2 + hd2) / 4)) / (R * 2), -0.45, 0.9)
  // the Hessian at scale R: the canyon's cross-axis is its high-curvature eigenvector
  const hxx = (hE + hW - 2 * h0) / (R * R)
  const hzz = (hS + hN - 2 * h0) / (R * R)
  const hxz = (hSE - hSW - hNE + hNW) / (2 * R * R)
  const mid = (hxx + hzz) / 2, diff = Math.sqrt(((hxx - hzz) / 2) ** 2 + hxz * hxz)
  const l1 = mid + diff, l2 = mid - diff
  // cross-axis: the eigenvector of l1; the axis (along the canyon) is perpendicular to it
  let cx = hxz, cz = l1 - hxx
  if (Math.abs(cx) + Math.abs(cz) < 1e-12) [cx, cz] = hxx >= hzz ? [1, 0] : [0, 1]
  const cl = Math.hypot(cx, cz)
  cx /= cl
  cz /= cl
  // how much of a trough this is: its depth across R against a quarter of R (10 m deep at R = 40 m is a canyon)
  const channel = clamp(((Math.max(0, l1) - Math.max(0, l2)) * R * R) / 2 / (0.25 * R), 0, 1) * smooth(-0.02 * R, 0.08 * R, -relief)
  const along = dir[0] * -cz + dir[1] * cx
  const ax = along >= 0 ? -cz : cz, az = along >= 0 ? cx : -cx
  const a = Math.abs(along)
  // turned toward the axis, squeezed when it runs along the gap, a cavity on the floor when it crosses
  const turn = 0.85 * channel
  let sx = dir[0] * (1 - turn) + ax * turn, sz = dir[1] * (1 - turn) + az * turn
  const sl = Math.hypot(sx, sz) || 1
  sx /= sl
  sz /= sl
  const funnel = 1 + 0.5 * channel * a - 0.55 * channel * (1 - a)
  // the lee: crests of land, rocks and houses upwind, each judged by distance over height
  let shelter = 1
  for (const s of LEE_SAMPLES) {
    const px = x - dir[0] * s, pz = z - dir[1] * s
    const rise = heightFn(px, pz) - h0
    if (rise > 0.4) shelter = Math.min(shelter, leeFactor(s / rise, rise / s))
  }
  if (obstacles) {
    for (const o of obstacles(x - dir[0] * 40, z - dir[1] * 40, 52)) {
      const ox = x - o.x, oz = z - o.z
      const down = ox * dir[0] + oz * dir[1]
      if (down <= 0) continue
      const side = Math.abs(-ox * dir[1] + oz * dir[0])
      const tall = o.top - h0
      if (tall <= 0.2 || side > o.r * 1.3 + down * 0.08) continue
      const edge = 1 - smooth(o.r * 0.6, o.r * 1.3 + down * 0.08, side)
      shelter = Math.min(shelter, 1 - (1 - leeFactor(down / tall, 1)) * edge)
    }
  }
  // flow follows the ground: the rise along the new way, per m/s of wind
  const gx = (hE - hW) / (2 * R), gz = (hS - hN) / (2 * R)
  out.speed = Math.max(0.05, (1 + speedUp) * funnel * shelter)
  out.dir = [sx, sz]
  out.lift = clamp(sx * gx + sz * gz, -0.6, 0.6)
  out.speedUp = speedUp
  out.channel = channel
  out.shelter = shelter
  out.relief = relief
  return out
}

const LEE_SAMPLES = [5, 9, 15, 24, 36, 52, 75, 105]

/** A separated lee's speed, as a share of the free wind, at `x` crest-heights downwind (steep: how abrupt the crest is, rise over run). */
export function leeFactor(xOverH, steep = 1) {
  // a gentle rise (under ~1 in 4) bends the flow without tearing it off
  const separates = smooth(0.12, 0.4, steep)
  const recover = smooth(2.5, 14, xOverH)
  return 1 - separates * (1 - (0.22 + 0.78 * recover))
}

/** The wind's share at height `z` over the ground against its 10 m value, by the log law on roughness z0. */
export const logProfile = (z, z0) => clamp(Math.log(Math.max(z, z0 * 1.5) / z0) / Math.log(10 / z0), 0, 1.6)

/**
 * The live wind for a world: `update(t, centre)` once a frame, then `at(x, y,
 * z)` anywhere. The land's part is cached on a grid round the centre (rebuilt
 * a slice a frame when the centre walks off or the wind's way swings);
 * outside the grid it is worked out where asked.
 * @param {{ heightFn: (x: number, z: number) => number, seed?: number|string,
 *   surfaceAt?: (x: number, z: number) => number, obstacles?: Function,
 *   windBuffer?: (x: number, z: number) => number[]|null, pin?: object,
 *   front?: object|null, cell?: number, cells?: number }} o
 */
export function createWindField({ heightFn, seed = 1977, surfaceAt = () => 2, obstacles = null, windBuffer = null, pin = {}, front = null, cell = 4, cells = 48, sliceCells = 288 } = {}) {
  let regional = regionalWind(0, seed, { pin })
  let haboob = { intensity: 0, dir: [1, 0], speed: 0 }
  let frontNow = front
  let t = 0
  let weatherNow = null
  let dirty = true
  const n = cells
  const grids = [0, 1].map(() => ({
    ox: 0, oz: 0, dirDeg: NaN, built: [1, 0], speed: new Float32Array(n * n), dx: new Float32Array(n * n), dz: new Float32Array(n * n), lift: new Float32Array(n * n),
    shelter: new Float32Array(n * n), channel: new Float32Array(n * n), speedUp: new Float32Array(n * n), h: new Float32Array(n * n), id: new Uint8Array(n * n), ready: false,
  }))
  let live = grids[0], back = grids[1]
  let building = null
  const f = {}
  // the gusts along the wind round the centre, one frame's worth: 65 samples 8 m apart
  const GUSTS = 65, GUST_STEP = 8
  const gusts = new Float32Array(GUSTS)
  let gustOrigin = 0
  const gustAt = (x, z) => {
    const along = x * regional.dir[0] + z * regional.dir[1]
    const u = (along - gustOrigin) / GUST_STEP
    if (u < 0 || u > GUSTS - 1) return gustOf(t, along, regional.mean, seed)
    const i = Math.min(GUSTS - 2, Math.floor(u)), k = u - i
    return gusts[i] * (1 - k) + gusts[i + 1] * k
  }

  function rebuildStart(cx, cz) {
    back.ox = Math.round(cx / cell) * cell - (n / 2) * cell
    back.oz = Math.round(cz / cell) * cell - (n / 2) * cell
    back.dirDeg = regional.fromDeg
    back.ready = false
    building = { next: 0, dir: regional.dir.slice() }
    back.built = building.dir
  }
  function rebuildSome(count) {
    const end = Math.min(n * n, building.next + count)
    for (let i = building.next; i < end; i++) {
      const gx = back.ox + (i % n) * cell, gz = back.oz + Math.floor(i / n) * cell
      terrainFactors(heightFn, gx, gz, building.dir, { obstacles, out: f })
      back.speed[i] = f.speed
      back.dx[i] = f.dir[0]
      back.dz[i] = f.dir[1]
      back.lift[i] = f.lift
      back.shelter[i] = f.shelter
      back.channel[i] = f.channel
      back.speedUp[i] = f.speedUp
      back.h[i] = heightFn(gx, gz)
      back.id[i] = surfaceAt(gx, gz)
    }
    building.next = end
    if (end === n * n) {
      back.ready = true
      ;[live, back] = [back, live]
      building = null
    }
  }

  /** Step the weather and the grid; `centre` [x, z] the camera. */
  function update(tSeconds, centre = [0, 0], weather = null) {
    t = tSeconds
    weatherNow = weather ?? weatherAt(tSeconds, seed, pin)
    regional = regionalWind(tSeconds, seed, { weather: weatherNow, pin, x: centre[0], z: centre[1] })
    frontNow = front ?? (pin.storm === 0 ? null : haboobFront(tSeconds, seed))
    haboob = haboobWind(frontNow, tSeconds, centre[0], centre[1])
    gustOrigin = centre[0] * regional.dir[0] + centre[1] * regional.dir[1] - ((GUSTS - 1) / 2) * GUST_STEP
    for (let k = 0; k < GUSTS; k++) gusts[k] = gustOf(tSeconds, gustOrigin + k * GUST_STEP, regional.mean, seed)
    const half = (n / 2) * cell
    const off = !live.ready || Math.abs(centre[0] - (live.ox + half)) > half * 0.45 || Math.abs(centre[1] - (live.oz + half)) > half * 0.45
    const swung = Math.abs(((regional.fromDeg - live.dirDeg + 540) % 360) - 180) > 4
    if (!building && (off || swung || dirty)) {
      dirty = false
      rebuildStart(centre[0], centre[1])
    }
    if (building) rebuildSome(live.ready ? sliceCells : n * n)
  }

  const cellOf = (g, x, z) => {
    const u = (x - g.ox) / cell, v = (z - g.oz) / cell
    if (!g.ready || u < 0 || v < 0 || u > n - 1 || v > n - 1) return -1
    return Math.round(v) * n + Math.round(u)
  }

  /**
   * The wind at a point: `vector` [x, y, z] m/s at that height, `u10` the
   * local 10 m speed, `uStar` the friction speed, the factors, the class
   * under it, and whether and how hard the sand there is moving.
   */
  // the ground's height between the grid's samples
  const groundOn = (g, x, z) => {
    const u = Math.min(n - 1.001, Math.max(0, (x - g.ox) / cell)), v = Math.min(n - 1.001, Math.max(0, (z - g.oz) / cell))
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * n + i
    return (g.h[k] * (1 - a) + g.h[k + 1] * a) * (1 - b) + (g.h[k + n] * (1 - a) + g.h[k + n + 1] * a) * b
  }

  function at(x, y, z, out = {}) {
    let speedK, dx, dz, lift, shelter, channel, speedUp, ground, id, built
    const i = cellOf(live, x, z)
    if (i >= 0) {
      speedK = live.speed[i]
      dx = live.dx[i]
      dz = live.dz[i]
      lift = live.lift[i]
      shelter = live.shelter[i]
      channel = live.channel[i]
      speedUp = live.speedUp[i]
      ground = groundOn(live, x, z)
      id = live.id[i]
      built = live.built
    } else {
      terrainFactors(heightFn, x, z, regional.dir, { obstacles, out: f })
      ;({ speed: speedK, lift, shelter, channel, speedUp } = f)
      ;[dx, dz] = f.dir
      ground = heightFn(x, z)
      id = surfaceAt(x, z)
      built = regional.dir
    }
    // the land turned the way the grid was built for by (dx, dz) − built; the wind's way now, turned as much
    const gust = gustAt(x, z)
    let wx = regional.dir[0] + (dx - built[0]), wz = regional.dir[1] + (dz - built[1])
    let free = regional.mean + gust
    const hb = haboobWind(frontNow, t, x, z)
    if (hb.intensity > 0) {
      wx = wx * (1 - hb.intensity) + hb.dir[0] * hb.intensity
      wz = wz * (1 - hb.intensity) + hb.dir[1] * hb.intensity
      free = free * (1 - hb.intensity) + hb.speed * hb.intensity
    }
    const tile = windBuffer?.(x, z)
    if (tile) {
      wx = wx * 0.5 + tile[0] * 0.5
      wz = wz * 0.5 + tile[1] * 0.5
      free *= tile[2] ?? 1
    }
    const wl = Math.hypot(wx, wz) || 1
    const s = surfaceOf(id)
    const u10 = free * speedK
    const k = logProfile(y - ground, s.z0)
    const u = u10 * k
    out.vector = [(wx / wl) * u, lift * u * Math.exp(-Math.max(0, y - ground) / 30), (wz / wl) * u]
    out.speed = u
    out.u10 = u10
    out.uStar = (KARMAN * u10) / Math.log(10 / s.z0)
    out.surface = id
    out.flux = saltationFlux(id, u10)
    out.saltating = out.flux > 0
    out.shelter = shelter
    out.channel = channel
    out.speedUp = speedUp
    out.gust = gust
    out.haboob = hb.intensity
    return out
  }

  return {
    update,
    at,
    get regional() {
      return regional
    },
    get haboob() {
      return haboob
    },
    get front() {
      return frontNow
    },
    /** Whether the land's grid is built (a proof waits on it). */
    get ready() {
      return live.ready
    },
    setPin(next) {
      Object.assign(pin, next)
      weatherNow = null
      dirty = true
    },
    setFront(next) {
      front = next
    },
  }
}
