// Where a world's landform stamps go: which stamp, where, how big, turned
// how, chosen from the world's own geology (its plates' boundaries, uplift,
// coasts and climate, read through `site(texel)`) and the world preset's
// signature list, which is placed first and in its order. A pure function
// of (seed, baker version, preset, the grid and its sites): every machine
// and every player gets the same placements. Only integer hashes, + - * /
// and sqrt decide it.
//
// site(k) gives { land, coast, boundary, uplift, aridity, cold, hotspot }:
// boundary is 'convergent' (continent against continent), 'ocean-continent',
// 'ocean-ocean', 'divergent', 'transform' or null; aridity and cold run 0..1.
import { hash32, unit } from './hash.js'
import { KINDS } from './format.js'
import { frameOf } from './blend.js'

const arc = s => s.boundary === 'ocean-continent' || s.boundary === 'ocean-ocean'
const dry = s => s.land ? s.aridity : 0
// Each kind's rule: whether it enters the run at its first level as lift
// (ranges, rifts: forms the whole run should wear), its blend, the share of the
// ground's own relief kept under a 'set' form, whether it needs air and
// water to have formed, whether its height scales with gravity, and its
// score at a site (0: never there).
export const RULES = {
  canyon: { mode: 'set', keep: 0.4, air: true, score: s => s.land ? 0.3 + 0.5 * s.aridity + (s.uplift > 0 ? 0.3 : 0) : 0 },
  caldera: { mode: 'set', keep: 0.2, score: s => s.land && (arc(s) || s.boundary === 'divergent' || s.hotspot) ? 1 : s.land ? 0.05 : 0 },
  stratovolcano: { mode: 'add', gravity: true, score: s => arc(s) ? 1 : s.hotspot ? 0.3 : 0 },
  shield: { mode: 'add', gravity: true, score: s => s.hotspot ? 1 : s.boundary === 'divergent' ? 0.5 : s.land ? 0.05 : 0.1 },
  'volcanic-chain': { mode: 'add', gravity: true, score: s => arc(s) ? 1 : s.hotspot ? 0.8 : 0 },
  fjord: { mode: 'set', keep: 0.3, air: true, score: s => s.coast && s.cold > 0.5 ? s.cold : 0 },
  'glacial-valley': { mode: 'set', keep: 0.4, air: true, score: s => s.land && s.cold > 0.5 ? s.cold * (s.uplift > 0 ? 1 : 0.5) : 0 },
  cirque: { mode: 'set', keep: 0.4, air: true, score: s => s.land && s.cold > 0.5 && s.uplift > 0 ? s.cold : 0 },
  'alpine-range': { lift: true, mode: 'add', gravity: true, score: s => s.land && (s.boundary === 'convergent' || s.boundary === 'ocean-continent') ? 1 : s.land && s.uplift > 0 ? 0.6 : 0 },
  mesa: { mode: 'add', air: true, score: s => dry(s) > 0.5 ? s.aridity : 0 },
  badlands: { mode: 'set', keep: 0.5, air: true, score: s => dry(s) > 0.4 ? s.aridity : 0 },
  'dunes-linear': { mode: 'add', air: true, score: s => dry(s) > 0.6 ? s.aridity : 0 },
  'dunes-star': { mode: 'add', air: true, score: s => dry(s) > 0.7 ? s.aridity : 0 },
  'dunes-barchan': { mode: 'add', air: true, score: s => dry(s) > 0.6 ? s.aridity : 0 },
  'karst-towers': { mode: 'add', air: true, score: s => s.land && s.aridity < 0.4 && s.cold < 0.5 ? 1 - s.aridity : 0 },
  delta: { mode: 'set', keep: 0.2, air: true, score: s => s.land && s.coast && s.aridity < 0.6 ? 1 - s.aridity : 0 },
  'alluvial-fan': { mode: 'add', air: true, score: s => dry(s) > 0.4 ? s.aridity * (s.uplift > 0 ? 1 : 0.6) : 0 },
  'salt-pan': { mode: 'set', keep: 0.1, air: true, score: s => dry(s) > 0.7 ? s.aridity : 0 },
  'crater-central-peak': { mode: 'set', keep: 0.3, score: (s, w) => w.airless ? 1 : s.land ? 0.15 : 0 },
  // Europa's chaos: an icy crust broken into rafts and ridged by pressure.
  'chaos-terrain': { mode: 'set', keep: 0.3, score: (s, w) => w.body === 'icy' ? 1 : 0 },
  rift: { lift: true, mode: 'set', keep: 0.5, score: s => s.land && s.boundary === 'divergent' ? 1 : 0 },
}

// Without a preset's list, a world gets these by its body.
export const DEFAULTS = {
  earth: [['alpine-range', 3], ['stratovolcano', 4], ['caldera', 1], ['canyon', 1], ['rift', 1], ['fjord', 2], ['shield', 1], ['delta', 1]],
  mars: [['shield', 3], ['canyon', 1], ['crater-central-peak', 4], ['caldera', 1], ['dunes-barchan', 1]],
  moon: [['crater-central-peak', 6]],
  icy: [['crater-central-peak', 3], ['rift', 1], ['chaos-terrain', 2]],
}

export const GRAVITY = { earth: 9.81, mars: 3.71, moon: 1.62, icy: 1.3 }
// The bake's chain of levels (texels a face). A placement enters the run at
// the first level where it is at least BAKE_TEXELS texels across, so every
// later level's rivers cross it; one too small for the finest level is
// placed by the bake and drawn at runtime ('detail').
export const LEVELS = [128, 256, 512, 1024, 2048]
export const BAKE_TEXELS = 8
const QUARTER = 1.5707963267948966
export const texelKmAt = (level, radiusKm) => QUARTER * radiusKm / level
// Two placements' centres stand at least this share of their sizes apart.
export const SPACING = 0.6
// A world uses one stamp at most this often before it repeats.
export const REUSE = 2

// A fixed polynomial sine and cosine (degrees in), for the preset's hand
// placements, so no engine's own sine decides a world.
export function sinDeg(d) {
  let x = (d % 360 + 540) % 360 - 180
  x *= 0.017453292519943295
  const x2 = x * x
  let t = x, s = x
  for (let k = 1; k < 12; k++) { t *= -x2 / ((2 * k) * (2 * k + 1)); s += t }
  return s
}
export const cosDeg = d => sinDeg(d + 90)

// The preset's `where`, against a site and its texel's direction.
function whereOk(where, s, y) {
  if (!where) return true
  if (typeof where === 'object') return y >= sinDeg(where.lat[0]) && y <= sinDeg(where.lat[1])
  switch (where) {
    case 'arc': return arc(s)
    case 'belt:young': return (s.boundary === 'convergent' || s.boundary === 'ocean-continent') && !s.old
    case 'belt:old': return !!s.old
    case 'rift': return s.boundary === 'divergent'
    case 'hotspot': return !!s.hotspot
    case 'coast': return !!s.coast
    default: throw new Error(`where ${where} unknown`)
  }
}
const ALIGNED = new Set(['canyon', 'fjord', 'glacial-valley', 'alpine-range', 'volcanic-chain', 'rift', 'delta'])

const cosOf = t => 1 - t * t / 2 + t * t * t * t / 24 - t * t * t * t * t * t / 720

export function placeStamps({ world, preset, grid, site, library, bakerVersion, levels = LEVELS }) {
  const { seed } = world, v = bakerVersion, R = world.radiusKm
  const wanted = (preset?.landforms ?? (DEFAULTS[world.body] ?? DEFAULTS.earth).map(([kind, count]) => ({ kind, count }))).map(w => normalise(w, library))
  const stride = Math.max(1, Math.floor(grid.n / 20000))
  const cand = [], sites = []
  for (let k = 0; k < grid.n; k++) if (hash32(seed, v, 0xca4d, k) % stride === 0) { cand.push(k); sites.push(site(k)) }
  const placed = [], used = new Map()
  let slot = 0
  for (const want of wanted) {
    const rule = RULES[want.kind]
    if (rule.air && world.airless) continue
    const count = Array.isArray(want.count) ? want.count[0] + hash32(seed, v, 0xc0, slot) % (want.count[1] - want.count[0] + 1) : want.count ?? 1
    for (let i = 0; i < count; i++, slot++) {
      const stamp = chooseStamp(want, library, world, used, seed, v, slot)
      if (!stamp) break
      const pick = (a, b) => unit(seed, v, slot, a, b)
      const sizeKm = want.size ? want.size[0] + (want.size[1] - want.size[0]) * pick(1, 0) : stamp.footprintKm * (0.85 + 0.3 * pick(1, 0))
      let best = -1, centre
      if (want.at) {
        const cl = cosDeg(want.at[0])
        centre = [cl * sinDeg(want.at[1]), sinDeg(want.at[0]), cl * cosDeg(want.at[1])]
      } else {
        let bestScore = 0
        for (let c = 0; c < cand.length; c++) {
          const st = sites[c]
          if (!whereOk(want.where, st, grid.pos[cand[c] * 3 + 1])) continue
          let sc = rule.score(st, world)
          if (want.where && sc <= 0) sc = 0.3
          if (sc <= 0) continue
          const s = sc * (0.6 + 0.4 * unit(seed, v, slot, cand[c]))
          if (s <= bestScore || tooClose(grid.pos, cand[c] * 3, sizeKm, placed, R)) continue
          best = cand[c]; bestScore = s
        }
        if (best < 0) break
        centre = [grid.pos[best * 3], grid.pos[best * 3 + 1], grid.pos[best * 3 + 2]]
      }
      used.set(stamp.id, (used.get(stamp.id) ?? 0) + 1)
      const mirror = pick(7, 0) < 0.5
      const reliefScale = 0.85 + 0.3 * pick(4, 0)
      let g = 1
      if (rule.gravity) { const x = Math.min(3, Math.max(0.33, (GRAVITY[stamp.body] ?? 9.81) / (world.gravity ?? 9.81))); g = Math.sqrt(x) * Math.sqrt(Math.sqrt(x)) }
      const angle = turn(want, rule, stamp, centre, best >= 0 ? sites[cand.indexOf(best)] : null, mirror, pick)
      let level = null
      if (rule.lift) level = levels[0]
      else for (const L of levels) if (sizeKm >= BAKE_TEXELS * texelKmAt(L, R)) { level = L; break }
      placed.push({
        kind: want.kind, id: stamp.id, texel: best, centre,
        sizeKm, reliefM: stamp.reliefM * reliefScale * g, reliefScale,
        angle, stretch: [0.85 + 0.3 * pick(5, 0), 0.85 + 0.3 * pick(6, 0)], mirror,
        mode: rule.mode, keep: rule.keep ?? 0, lift: !!rule.lift,
        level, layer: level === null ? 'detail' : 'bake', warp: hash32(seed, v, slot, 8),
      })
    }
  }
  return placed
}

// A preset's entry as the rules read it: `stamp` names a stamp or a kind.
function normalise(w, library) {
  let kind = w.kind, stamp = null
  if (w.stamp) {
    if (KINDS.includes(w.stamp)) kind = w.stamp
    else { stamp = w.stamp; const s = library.find(x => x.id === w.stamp); if (!s) throw new Error(`stamp ${w.stamp} is not in the library`); kind = s.kind }
  }
  if (!RULES[kind]) throw new Error(`no rule for ${kind}`)
  return { ...w, kind, stamp }
}

// The placement's turn, as a cosine and sine: the stamp's own axis set to
// the preset's heading (degrees from north), or along the belt or coast
// for a form that runs along one, else a hashed direction.
function turn(want, rule, stamp, centre, st, mirror, pick) {
  const [e1, e2] = frameOf(centre)
  let tx, ty
  if (want.heading !== undefined) {
    const n = [0, 1, 0], d = centre[1]
    let north = [n[0] - d * centre[0], n[1] - d * centre[1], n[2] - d * centre[2]]
    const l = Math.sqrt(north[0] ** 2 + north[1] ** 2 + north[2] ** 2) || 1
    north = north.map(x => x / l)
    const east = [north[1] * centre[2] - north[2] * centre[1], north[2] * centre[0] - north[0] * centre[2], north[0] * centre[1] - north[1] * centre[0]]
    const ch = cosDeg(want.heading), sh = sinDeg(want.heading), t = [0, 1, 2].map(i => north[i] * ch + east[i] * sh)
    tx = t[0] * e1[0] + t[1] * e1[1] + t[2] * e1[2]; ty = t[0] * e2[0] + t[1] * e2[1] + t[2] * e2[2]
  } else if (st?.along && ALIGNED.has(want.kind)) {
    const t = st.along
    tx = t[0] * e1[0] + t[1] * e1[1] + t[2] * e1[2]; ty = t[0] * e2[0] + t[1] * e2[1] + t[2] * e2[2]
  } else {
    tx = 2 * pick(2, 0) - 1; ty = 2 * pick(3, 0) - 1
  }
  const tl = Math.sqrt(tx * tx + ty * ty) || 1
  tx /= tl; ty /= tl
  const axis = stamp.axis ?? [1, 0], ax = mirror ? -axis[0] : axis[0], ay = axis[1]
  const al = Math.sqrt(ax * ax + ay * ay) || 1
  return [(ax * tx + ay * ty) / al, (ax * ty - ay * tx) / al]
}

function chooseStamp(want, library, world, used, seed, v, slot) {
  if (want.stamp) return library.find(s => s.id === want.stamp) ?? null
  const all = library.filter(s => s.kind === want.kind)
  const own = all.filter(s => s.body === world.body)
  let pool = own.length ? own : all
  const fresh = pool.filter(s => (used.get(s.id) ?? 0) < REUSE)
  if (fresh.length) pool = fresh
  if (!pool.length) return null
  return pool[hash32(seed, v, slot, 9) % pool.length]
}

function tooClose(pos, k3, sizeKm, placed, radiusKm) {
  const x = pos[k3], y = pos[k3 + 1], z = pos[k3 + 2]
  for (const p of placed) {
    const t = SPACING * (sizeKm + p.sizeKm) / radiusKm
    if (t > 3) return true
    if (x * p.centre[0] + y * p.centre[1] + z * p.centre[2] > cosOf(t)) return true
  }
  return false
}

export { KINDS }
