// Tatooine's life, placed for scale: where the banthas graze, where dewbacks
// stand, where womp rats run and where carrion birds circle, from the shared
// clock and the seed, so every player sees the same animals in the same
// places. Dealt on grids like the dust devils; a herd keeps its ground for
// hours and drifts as it grazes. Pure.
import { hash01 } from '../sky/clock.js'

/** Each kind: its grid (m), how long a slot lasts (s), the chance a cell holds a group, the group's size, its spread (m), its pace (m/s). */
export const KINDS = Object.freeze({
  bantha: Object.freeze({ cell: 2500, slot: 4 * 3600, chance: 0.35, size: [3, 9], spread: 22, pace: 0.25, scale: [0.9, 1.15] }),
  dewback: Object.freeze({ cell: 1800, slot: 3 * 3600, chance: 0.25, size: [1, 3], spread: 12, pace: 0.35, scale: [0.9, 1.1] }),
  'womp-rat': Object.freeze({ cell: 700, slot: 1800, chance: 0.3, size: [2, 6], spread: 8, pace: 1.6, scale: [0.85, 1.15] }),
  'carrion-bird': Object.freeze({ cell: 3000, slot: 2 * 3600, chance: 0.4, size: [2, 6], spread: 0, pace: 11, scale: [0.9, 1.1] }),
})

/** Where each kind is drawn from the camera: none so near it must move like a living thing up close. */
export const RANGE = Object.freeze({ bantha: [250, 4000], dewback: [200, 2500], 'womp-rat': [90, 600], 'carrion-bird': [120, 3000] })

const lerp = (a, b, t) => a + (b - a) * t

/**
 * The animals near a point at an instant.
 * @param {number} tSeconds the shared instant
 * @param {number|string} seed
 * @param {number[]} centre [x, z], metres: the camera
 * @param {{ hour: number, shimmer?: number, storm?: number, allowed?: (kind: string, x: number, z: number) => boolean }} [o]
 *   hour: local hour (womp rats come out toward dusk, birds ride the afternoon's thermals);
 *   allowed: the land lane's masks (no herd on a cliff or a salt pan's wet margin)
 * @returns {{ kind: string, x: number, z: number, y?: number, heading: number, scale: number, phase: number, id: string }[]}
 *   y: height above the ground, for birds; heading: radians about +y from +z; bank: a soaring bird's roll into its turn
 */
export function lifeNear(tSeconds, seed, centre, o = {}) {
  const out = []
  const allowed = o.allowed ?? (() => true)
  const storm = o.storm ?? 0
  if (storm > 0.5) return out // everything shelters in a storm
  for (const [kind, k] of Object.entries(KINDS)) {
    // the hours each kind is about
    let chance = k.chance
    if (kind === 'womp-rat') chance *= o.hour > 16 || o.hour < 5 ? 1 : 0.25
    if (kind === 'carrion-bird') chance *= Math.max(0, (o.shimmer ?? 0.5) - 0.15) * 1.6
    if (kind === 'bantha' || kind === 'dewback') chance *= o.hour > 1.5 && o.hour < 21.5 ? 1 : 0.6
    if (chance <= 0) continue
    const [near, far] = RANGE[kind]
    const n = Math.ceil(far / k.cell)
    const ci = Math.floor(centre[0] / k.cell)
    const cj = Math.floor(centre[1] / k.cell)
    const slot = Math.floor(tSeconds / k.slot)
    for (let i = ci - n; i <= ci + n; i++) {
      for (let j = cj - n; j <= cj + n; j++) {
        const key = (i * 73856093) ^ (j * 19349663) ^ (slot * 83492791)
        const h = (tag) => hash01(key, `${seed}:${kind}:${tag}`)
        if (h('is') >= chance) continue
        const age = tSeconds - slot * k.slot
        const size = Math.round(lerp(k.size[0], k.size[1], h('n')))
        const gx = (i + h('x')) * k.cell
        const gz = (j + h('z')) * k.cell
        const drift = h('dir') * 2 * Math.PI
        if (kind === 'carrion-bird') {
          // circling a thermal: each bird on its own ring and height, all turning the same way
          const ringR = 40 + 120 * h('ring')
          const turn = h('turn') < 0.5 ? -1 : 1
          for (let b = 0; b < size; b++) {
            const r = ringR * (0.7 + 0.6 * hash01(b, `${seed}:${key}:br`))
            const w = (turn * k.pace) / r
            const a = w * age + 2 * Math.PI * hash01(b, `${seed}:${key}:ba`)
            const x = gx + r * Math.sin(a)
            const z = gz + r * Math.cos(a)
            const d = Math.hypot(x - centre[0], z - centre[1])
            if (d < near || d > far) continue
            out.push({ kind, x, z, y: 120 + 260 * hash01(b, `${seed}:${key}:by`), heading: a + (turn * Math.PI) / 2, bank: 0.3 * turn, scale: lerp(k.scale[0], k.scale[1], hash01(b, `${seed}:${key}:bs`)), phase: hash01(b, `${seed}:${key}:bp`), id: `${kind}:${key}:${b}` })
          }
          continue
        }
        // a group grazing: it drifts slowly one way across its slot, each animal round the group's middle
        const mx = gx + Math.sin(drift) * k.pace * 0.3 * age
        const mz = gz + Math.cos(drift) * k.pace * 0.3 * age
        for (let b = 0; b < size; b++) {
          const ang = 2 * Math.PI * hash01(b, `${seed}:${key}:a`)
          const rad = k.spread * Math.sqrt(hash01(b, `${seed}:${key}:r`))
          const x = mx + rad * Math.sin(ang)
          const z = mz + rad * Math.cos(ang)
          const d = Math.hypot(x - centre[0], z - centre[1])
          if (d < near || d > far || !allowed(kind, x, z)) continue
          // most face the way the group drifts; some graze turned aside
          const aside = (hash01(b, `${seed}:${key}:h`) - 0.5) * (hash01(b, `${seed}:${key}:g`) < 0.6 ? 1.2 : 4)
          out.push({ kind, x, z, heading: drift + aside, scale: lerp(k.scale[0], k.scale[1], hash01(b, `${seed}:${key}:s`)), phase: hash01(b, `${seed}:${key}:p`), id: `${kind}:${key}:${b}` })
        }
      }
    }
  }
  return out
}
