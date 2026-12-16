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

const arc = s => s.boundary === 'ocean-continent' || s.boundary === 'ocean-ocean'
const dry = s => s.land ? s.aridity : 0
// Each kind's rule: its phase in the bake, its blend, the share of the
// ground's own relief kept under a 'set' form, whether it needs air and
// water to have formed, whether its height scales with gravity, and its
// score at a site (0: never there).
export const RULES = {
  canyon: { phase: 'late', mode: 'set', keep: 0.4, air: true, score: s => s.land ? 0.3 + 0.5 * s.aridity + (s.uplift > 0 ? 0.3 : 0) : 0 },
  caldera: { phase: 'late', mode: 'set', keep: 0.2, score: s => s.land && (arc(s) || s.boundary === 'divergent' || s.hotspot) ? 1 : s.land ? 0.05 : 0 },
  stratovolcano: { phase: 'late', mode: 'add', gravity: true, score: s => arc(s) ? 1 : s.hotspot ? 0.3 : 0 },
  shield: { phase: 'late', mode: 'add', gravity: true, score: s => s.hotspot ? 1 : s.boundary === 'divergent' ? 0.5 : s.land ? 0.05 : 0.1 },
  'volcanic-chain': { phase: 'late', mode: 'add', gravity: true, score: s => arc(s) ? 1 : s.hotspot ? 0.8 : 0 },
  fjord: { phase: 'late', mode: 'set', keep: 0.3, air: true, score: s => s.coast && s.cold > 0.5 ? s.cold : 0 },
  'glacial-valley': { phase: 'late', mode: 'set', keep: 0.4, air: true, score: s => s.land && s.cold > 0.5 ? s.cold * (s.uplift > 0 ? 1 : 0.5) : 0 },
  cirque: { phase: 'late', mode: 'set', keep: 0.4, air: true, score: s => s.land && s.cold > 0.5 && s.uplift > 0 ? s.cold : 0 },
  'alpine-range': { phase: 'early', mode: 'add', gravity: true, score: s => s.land && (s.boundary === 'convergent' || s.boundary === 'ocean-continent') ? 1 : s.land && s.uplift > 0 ? 0.6 : 0 },
  mesa: { phase: 'late', mode: 'add', air: true, score: s => dry(s) > 0.5 ? s.aridity : 0 },
  badlands: { phase: 'late', mode: 'set', keep: 0.5, air: true, score: s => dry(s) > 0.4 ? s.aridity : 0 },
  'dunes-linear': { phase: 'late', mode: 'add', air: true, score: s => dry(s) > 0.6 ? s.aridity : 0 },
  'dunes-star': { phase: 'late', mode: 'add', air: true, score: s => dry(s) > 0.7 ? s.aridity : 0 },
  'dunes-barchan': { phase: 'late', mode: 'add', air: true, score: s => dry(s) > 0.6 ? s.aridity : 0 },
  'karst-towers': { phase: 'late', mode: 'add', air: true, score: s => s.land && s.aridity < 0.4 && s.cold < 0.5 ? 1 - s.aridity : 0 },
  delta: { phase: 'late', mode: 'set', keep: 0.2, air: true, score: s => s.land && s.coast && s.aridity < 0.6 ? 1 - s.aridity : 0 },
  'alluvial-fan': { phase: 'late', mode: 'add', air: true, score: s => dry(s) > 0.4 ? s.aridity * (s.uplift > 0 ? 1 : 0.6) : 0 },
  'salt-pan': { phase: 'late', mode: 'set', keep: 0.1, air: true, score: s => dry(s) > 0.7 ? s.aridity : 0 },
  'crater-central-peak': { phase: 'late', mode: 'set', keep: 0.3, score: (s, w) => w.airless ? 1 : s.land ? 0.15 : 0 },
  rift: { phase: 'early', mode: 'set', keep: 0.5, score: s => s.land && s.boundary === 'divergent' ? 1 : 0 },
}

// Without a preset's list, a world gets these by its body.
export const DEFAULTS = {
  earth: [['alpine-range', 3], ['stratovolcano', 4], ['caldera', 1], ['canyon', 1], ['rift', 1], ['fjord', 2], ['shield', 1], ['delta', 1]],
  mars: [['shield', 3], ['canyon', 1], ['crater-central-peak', 4], ['caldera', 1], ['dunes-barchan', 1]],
  moon: [['crater-central-peak', 6]],
  icy: [['crater-central-peak', 3], ['rift', 1]],
}

export const GRAVITY = { earth: 9.81, mars: 3.71, moon: 1.62, icy: 1.3 }
// A form at least this many finest bake texels across goes into the bake;
// a smaller one is placed by the bake and drawn at runtime.
export const BAKE_TEXELS = 8
// Two placements' centres stand at least this share of their sizes apart.
export const SPACING = 0.6
// A world uses one stamp at most this often before it repeats.
export const REUSE = 2

const cosOf = t => 1 - t * t / 2 + t * t * t * t / 24 - t * t * t * t * t * t / 720

export function placeStamps({ world, preset, grid, site, library, texelKm, bakerVersion }) {
  const { seed } = world, v = bakerVersion
  const wanted = preset?.landforms ?? (DEFAULTS[world.body] ?? DEFAULTS.earth).map(([kind, count]) => ({ kind, count }))
  const stride = Math.max(1, Math.floor(grid.n / 20000))
  const cand = [], sites = []
  for (let k = 0; k < grid.n; k++) if (hash32(seed, v, 0xca4d, k) % stride === 0) { cand.push(k); sites.push(site(k)) }
  const placed = [], used = new Map()
  let slot = 0
  for (const want of wanted) {
    const rule = RULES[want.kind]
    if (!rule) throw new Error(`no rule for ${want.kind}`)
    if (rule.air && world.airless) continue
    for (let i = 0; i < want.count; i++, slot++) {
      const stamp = chooseStamp(want, library, world, used, seed, v, slot)
      if (!stamp) break
      const pick = (a, b) => unit(seed, v, slot, a, b)
      const sizeKm = stamp.footprintKm * (0.85 + 0.3 * pick(1, 0))
      let best = -1, bestScore = 0
      for (let c = 0; c < cand.length; c++) {
        const sc = rule.score(sites[c], world)
        if (sc <= 0) continue
        const s = sc * (0.6 + 0.4 * unit(seed, v, slot, cand[c]))
        if (s <= bestScore || tooClose(grid, cand[c], sizeKm, placed, world.radiusKm)) continue
        best = cand[c]; bestScore = s
      }
      if (best < 0) break
      used.set(stamp.id, (used.get(stamp.id) ?? 0) + 1)
      const ax = 2 * pick(2, 0) - 1, ay = 2 * pick(3, 0) - 1, al = Math.sqrt(ax * ax + ay * ay) || 1
      const reliefScale = 0.85 + 0.3 * pick(4, 0)
      let g = 1
      if (rule.gravity) { const x = Math.min(3, Math.max(0.33, (GRAVITY[stamp.body] ?? 9.81) / (world.gravity ?? 9.81))); g = Math.sqrt(x) * Math.sqrt(Math.sqrt(x)) }
      const k3 = best * 3
      placed.push({
        kind: want.kind, id: stamp.id, texel: best,
        centre: [grid.pos[k3], grid.pos[k3 + 1], grid.pos[k3 + 2]],
        sizeKm, reliefM: stamp.reliefM * reliefScale * g, reliefScale,
        angle: [ax / al, ay / al], stretch: [0.85 + 0.3 * pick(5, 0), 0.85 + 0.3 * pick(6, 0)], mirror: pick(7, 0) < 0.5,
        mode: rule.mode, keep: rule.keep ?? 0, phase: rule.phase,
        layer: sizeKm >= BAKE_TEXELS * texelKm ? 'bake' : 'detail', warp: hash32(seed, v, slot, 8),
      })
    }
  }
  return placed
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

function tooClose(grid, k, sizeKm, placed, radiusKm) {
  const x = grid.pos[k * 3], y = grid.pos[k * 3 + 1], z = grid.pos[k * 3 + 2]
  for (const p of placed) {
    const t = SPACING * (sizeKm + p.sizeKm) / radiusKm
    if (t > 3) return true
    if (x * p.centre[0] + y * p.centre[1] + z * p.centre[2] > cosOf(t)) return true
  }
  return false
}

export { KINDS }
