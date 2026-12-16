// The bake's tectonics: what the plates do to a world before its rivers wear
// it. For each texel of the grid (grid.js): which plate it is on, the crust it
// is (continent or ocean floor), its distance to the plate's boundary and how
// fast that boundary closes, and from those the ground's starting height and
// the rate it is lifted. The plates are plates.js's (plateSet), the ones the
// seismic panel draws, so the belts rise where the quakes are.
//
// What a boundary does, after Cortial et al. 2019 (CGF 38(2)) and the Earth:
//  continent against continent, closing: a fold belt and a plateau behind it
//    on the overriding side, 300 to 700 km deep (the Himalaya and Tibet);
//    a foreland belt on the other;
//  ocean under a continent: a trench on the ocean side, a cordillera 100 to
//    450 km in on the continent's (the Andes);
//  ocean under ocean: a trench, and an island arc 80 to 260 km behind it;
//  opening, at sea: a ridge 2.6 km deep, the floor deepening with distance
//    from it (with age) to the abyss near 5.5 km;
//  opening, on land: a rift's floor sinking between raised shoulders.
// Interiors are old and low (cratons), lifted barely. The sea round a
// continent is its shelf, 150 m deep, falling down its slope to the abyss.
// Old belts (about half the boundaries', by their hash, and ridged old
// sutures inside the continents) are lifted for part of the run only, so the
// rivers wear them down: the world gets Appalachians as well as Himalayas.
//
// Only + - * / and sqrt decide anything here, so every engine bakes the same
// bytes from the same plates.
import { plateSet } from '../plates.js'

export const CRUST = Object.freeze({ ocean: 0, continent: 1 })
// The fastest lift, metres a year, at a boundary closing at plates.js's
// 82 mm a year. Mountains stand at the lift over the rocks' erodibility.
export const LIFT = 1e-3

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x)
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

// An integer hash of a lattice point and the world's key, 0..1.
function hash(i, j, k, s) {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 2147483647) ^ s
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}
// Value noise on a 3D lattice, quintic between its points, -1..1.
function noise(x, y, z, s) {
  const fl = v => (v >= 0 ? v | 0 : (v | 0) - ((v | 0) === v ? 0 : 1))
  const i = fl(x), j = fl(y), k = fl(z)
  const q = t => t * t * t * (t * (t * 6 - 15) + 10)
  const u = q(x - i), v = q(y - j), w = q(z - k)
  const l = (a, b, t) => a + (b - a) * t
  const c = (di, dj, dk) => hash(i + di, j + dj, k + dk, s)
  return 2 * l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v),
    l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w) - 1
}
export function fbm(x, y, z, s, octaves = 5, f = 2) {
  let sum = 0, amp = 0.5, scale = f
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise(x * scale + 17.3 * o, y * scale - 9.1 * o, z * scale + 3.7 * o, s + o * 1013)
    amp *= 0.5; scale *= 2
  }
  return sum
}

// A direction moved by up to about nine degrees by a smooth field, so the
// plates' boundaries wander.
function warp(x, y, z, s, out) {
  const a = 0.16
  const wx = x + a * fbm(x, y, z, s + 501, 4, 1.2), wy = y + a * fbm(x, y, z, s + 502, 4, 1.2), wz = z + a * fbm(x, y, z, s + 503, 4, 1.2)
  const l = Math.sqrt(wx * wx + wy * wy + wz * wz)
  out[0] = wx / l; out[1] = wy / l; out[2] = wz / l
  return out
}

// preset: a world's hand-set preset (src/astra/presets/), or null for the
// plates' own world. Read here: sea.none (dry: the ocean crust is old sea
// basins at sea.floor's depths, its share sea.basins), plates.young (the
// share of boundaries lifted the whole run), plateaus (tablelands: their
// share of the sphere and their height).
export function tectonicsOf(grid, { seed, radiusKm, kind, ocean: worldOcean = 0.7 }, preset = null) {
  const { n, pos, area } = grid
  const dry = !!(preset && preset.sea && preset.sea.none)
  const ocean = dry ? preset.sea.basins : worldOcean
  const youngShare = preset && preset.plates && preset.plates.young != null ? preset.plates.young : 0.55
  // plates.lift scales every belt's lift (an old, slow world lifts less).
  const liftScale = preset && preset.plates && preset.plates.lift != null ? preset.plates.lift : 1
  const set = plateSet(seed, radiusKm, kind)
  const { count, site, spin } = set
  const key = (Math.imul(Math.floor(seed * 1000) | 0, 2654435761) ^ Math.floor(radiusKm)) | 0
  // A plate carries continent or ocean floor: about the land's share of the
  // plates carry continents, the first by a hash of the world.
  const continental = new Uint8Array(count)
  for (let p = 0; p < count; p++) continental[p] = hash(p, 7, 11, key) < (1 - ocean) * 1.15 ? 1 : 0
  if (!continental.includes(1)) continental[0] = 1
  const plate = new Uint8Array(n), across = new Float64Array(n), closing = new Float64Array(n)
  const other = new Uint8Array(n), score = new Float64Array(n), mirror = new Float64Array(n)
  // along: the unit run of the texel's plate boundary, on the ground (the
  // landform presets turn a stamp's axis to it); coast: the run of the
  // coast where land and sea meet, zero elsewhere.
  const along = new Float32Array(n * 3), coast = new Float32Array(n * 3)
  // The continents: a plate that carries one leans its ground up, but the
  // coast wanders free of the plate's edge (most margins lie mid-plate, as
  // round the Atlantic).
  const land = (x, y, z, p) => (continental[p] ? 0.22 : -0.22) + fbm(x, y, z, key, 6, 1.6)
  const w = [0, 0, 0]
  for (let k = 0; k < n; k++) {
    // The boundaries wander (a warp of up to about 9 degrees), so a plate's edge is
    // a coast's or a range's run, not a small circle.
    const px = pos[k * 3], py = pos[k * 3 + 1], pz = pos[k * 3 + 2]
    warp(px, py, pz, key, w)
    const x = w[0], y = w[1], z = w[2]
    let s1 = -9, s2 = -9, a = 0, b = 0
    for (let i = 0; i < count; i++) {
      const s = x * site[i * 4] + y * site[i * 4 + 1] + z * site[i * 4 + 2] + site[i * 4 + 3]
      if (s > s1) { s2 = s1; b = a; s1 = s; a = i } else if (s > s2) { s2 = s; b = i }
    }
    let ux = site[a * 4] - site[b * 4], uy = site[a * 4 + 1] - site[b * 4 + 1], uz = site[a * 4 + 2] - site[b * 4 + 2]
    const L = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1
    ux /= L; uy /= L; uz /= L
    // The angle to the boundary (small-angle: the weighted cells' boundary is
    // a small circle, and (s1 - s2)/L is its sine distance), the point on the
    // boundary nearest the texel, and the texel's mirror across it.
    const d = (s1 - s2) / L
    let ex = x - d * ux, ey = y - d * uy, ez = z - d * uz
    const l = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1
    ex /= l; ey /= l; ez /= l
    const wx = spin[a * 3] - spin[b * 3], wy = spin[a * 3 + 1] - spin[b * 3 + 1], wz = spin[a * 3 + 2] - spin[b * 3 + 2]
    const rx = wy * ez - wz * ey, ry = wz * ex - wx * ez, rz = wx * ey - wy * ex
    plate[k] = a; other[k] = b
    {
      // The boundary's run: across it is u, so along it is p x u, on the ground.
      let tx = py * uz - pz * uy, ty = pz * ux - px * uz, tz = px * uy - py * ux
      const tl = Math.sqrt(tx * tx + ty * ty + tz * tz)
      if (tl > 1e-12) { tx /= tl; ty /= tl; tz /= tl } else {
        // u along p (never for two distinct sites, kept for safety): east.
        const el = Math.sqrt(px * px + pz * pz)
        if (el > 1e-12) { tx = -pz / el; ty = 0; tz = px / el } else { tx = 1; ty = 0; tz = 0 }
      }
      along[k * 3] = tx; along[k * 3 + 1] = ty; along[k * 3 + 2] = tz
    }
    across[k] = d * radiusKm
    closing[k] = -(rx * ux + ry * uy + rz * uz) / 82
    score[k] = land(px, py, pz, a)
    const mx = px - 2 * d * ux, my = py - 2 * d * uy, mz = pz - 2 * d * uz
    const ml = Math.sqrt(mx * mx + my * my + mz * mz) || 1
    mirror[k] = land(mx / ml, my / ml, mz / ml, b)
  }
  // The coast: the score's level that leaves the world's ocean share under
  // the sea (area-weighted; ties by index, so the same everywhere).
  const order = Array.from({ length: n }, (_, k) => k).sort((p, q) => score[p] - score[q] || p - q)
  let total = 0
  for (let k = 0; k < n; k++) total += area[k]
  let acc = 0, level = score[order[n - 1]]
  for (const k of order) { acc += area[k]; if (acc >= ocean * total) { level = score[k]; break } }
  const crust = new Uint8Array(n)
  for (let k = 0; k < n; k++) crust[k] = score[k] > level ? CRUST.continent : CRUST.ocean
  // The coast's run: where a texel's crust differs from a neighbour's, the
  // level line of the score, p x (its gradient), on the ground.
  for (let k = 0; k < n; k++) {
    let edge = false, gx = 0, gy = 0, gz = 0
    const px = pos[k * 3], py = pos[k * 3 + 1], pz = pos[k * 3 + 2]
    for (let t = 0; t < grid.count[k]; t++) {
      const q = grid.nbr[k * 8 + t], d = score[q] - score[k]
      if (crust[q] !== crust[k]) edge = true
      gx += d * (pos[q * 3] - px); gy += d * (pos[q * 3 + 1] - py); gz += d * (pos[q * 3 + 2] - pz)
    }
    if (!edge) continue
    const cx = py * gz - pz * gy, cy = pz * gx - px * gz, cz = px * gy - py * gx
    const cl = Math.sqrt(cx * cx + cy * cy + cz * cz)
    if (cl > 0) { coast[k * 3] = cx / cl; coast[k * 3 + 1] = cy / cl; coast[k * 3 + 2] = cz / cl }
  }
  // Distance to the nearest continent across the sea (hops across the grid
  // times its texel), for the shelf and the slope.
  const shore = coastDistance(grid, crust, radiusKm)
  // U: lifted the whole run. Uold: lifted until `until` (a share of the run),
  // then left to the rivers: old belts, worn low and round by the end.
  const U = new Float64Array(n), Uold = new Float64Array(n), until = new Float64Array(n), h0 = new Float64Array(n)
  for (let k = 0; k < n; k++) {
    const x = pos[k * 3], y = pos[k * 3 + 1], z = pos[k * 3 + 2]
    const a = plate[k], b = other[k], X = across[k]
    const close = clamp(closing[k], 0, 1), open = clamp(-closing[k], 0, 1)
    const over = a > b
    // The crust on each side, where the boundary is: this texel's own, and
    // its mirror's across the boundary.
    const own = crust[k] === CRUST.continent, far = mirror[k] > level
    const age = hash(a < b ? a : b, a < b ? b : a, 3, key)
    const young = age < youngShare
    until[k] = 0.3 + 0.35 * hash(a, b, 5, key)
    const grain = fbm(x, y, z, key + 77, 4, 8)
    let belt = 0, h
    if (own) {
      h = 180 + 260 * grain
      U[k] = LIFT * 0.01 * (1 + grain)
      if (close > 0 && far) belt = close * (over ? (0.6 + 0.4 * smooth(0, 120, X)) * (1 - smooth(350, 800, X)) : 1 - smooth(100, 350, X))
      else if (close > 0) belt = close * smooth(0, 90, X) * (1 - smooth(300, 600, X))
      if (open > 0) U[k] += LIFT * open * (0.25 * smooth(40, 90, X) * (1 - smooth(140, 300, X)) - 0.2 * (1 - smooth(25, 70, X)))
      // Old orogens inside the continents: sutures of collisions long over,
      // lifted for the first part of the run only (the Urals, Appalachians).
      const r = 1 - Math.abs(fbm(y, z, x, key + 311, 4, 2.4))
      Uold[k] += 0.55 * LIFT * smooth(0.82, 0.97, r)
    } else {
      // The floor: the abyss, raised along a spreading ridge (younger floor
      // stands higher); the shelf and slope round a continent over it.
      h = -4900 + 380 * grain + 2300 * open * (1 - smooth(0, 1400, X))
      const slope = -150 - 7000 * smooth(60, 400, shore[k])
      if (slope > h) h = slope
      if (close > 0 && (far || !over)) h -= 4500 * close * (1 - smooth(20, 140, X))
      // An island arc: broken along its run into islands and shoals.
      if (close > 0 && over && !far) {
        belt = 0.7 * close * smooth(70, 130, X) * (1 - smooth(170, 260, X)) * smooth(-0.05, 0.3, fbm(x, y, z, key + 9, 3, 7))
        if (belt > 0.05) h = h > -1800 ? h : -1800
      }
    }
    if (young) U[k] += LIFT * belt; else Uold[k] += LIFT * belt
    U[k] *= liftScale; Uold[k] *= liftScale
    // A dry world's old sea basins: the same floor, shallower, and dry.
    if (dry && crust[k] === CRUST.ocean) {
      const [lo, hi] = preset.sea.floor, f = clamp((-h - 150) / 5000, 0, 1.6)
      h = hi + (lo - hi) * f
    }
    h0[k] = h
  }
  // Tablelands: raised blocks of layered rock on the continents, flat-topped
  // (held at their height while the run wears their rims back into
  // escarpments and canyons). Where a smooth field passes the level that
  // gives them their share of the sphere.
  const plateau = new Uint8Array(n), top = new Float32Array(n)
  const P = preset && preset.plateaus
  if (P && P.share > 0) {
    const field = new Float64Array(n)
    for (let k = 0; k < n; k++) field[k] = crust[k] === CRUST.continent ? fbm(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2], key + 911, 5, 1.8) : -9
    const by = Array.from({ length: n }, (_, k) => k).sort((p, q) => field[q] - field[p] || p - q)
    let got = 0, cut = Infinity
    for (const k of by) { if (field[k] === -9) break; got += area[k]; cut = field[k]; if (got >= P.share * total) break }
    const [lo, hi] = P.height
    for (let k = 0; k < n; k++) {
      if (field[k] < cut || field[k] === -9) continue
      plateau[k] = 1
      top[k] = lo + (hi - lo) * (0.5 + 0.5 * fbm(pos[k * 3 + 2], pos[k * 3], pos[k * 3 + 1], key + 912, 2, 1.2))
      h0[k] = top[k]
    }
  }
  return { plates: count, plate, crust, across, closing, along, coast, U, Uold, until, h0, dry, plateau, top }
}

// Kilometres to the nearest continental texel across the grid, by a
// breadth-first walk (hops times the mean texel), capped at 2,000 km.
function coastDistance(grid, crust, radiusKm) {
  const { n, nbr, count, N } = grid
  const step = radiusKm * (3.141592653589793 / 2) / N
  const dist = new Float64Array(n).fill(2000)
  const queue = new Int32Array(n), hops = new Int32Array(n).fill(-1)
  let head = 0, tail = 0
  for (let k = 0; k < n; k++) if (crust[k] === CRUST.continent) { hops[k] = 0; queue[tail++] = k }
  while (head < tail) {
    const c = queue[head++]
    if (hops[c] * step > 2000) continue
    for (let t = 0; t < count[c]; t++) {
      const q = nbr[c * 8 + t]
      if (hops[q] >= 0) continue
      hops[q] = hops[c] + 1; queue[tail++] = q
    }
  }
  for (let k = 0; k < n; k++) if (hops[k] >= 0) dist[k] = hops[k] * step
  return dist
}
