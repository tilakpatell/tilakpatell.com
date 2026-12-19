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

/**
 * Centralized RTX 5090 Ultra living-world knobs.
 * Keeping every density, radius and cloth/animation threshold here makes lower-tier
 * downscaling later a single config override.
 */
export const ULTRA_LIFE_CONFIG = Object.freeze({
  landmarkLod0MinM: 450,
  landmarkHorizonMaxM: 24000,
  animUpdateRadiusM: 240,
  clothSimRadiusM: 140,
  banthaHerds: 2,
  dewbackPatrols: 4,
  scurriers: 6,
  jawaCrew: 7,
  tuskenLookouts: 5,
  droids: 11,
  townsfolk: 10,
})

const SHELTERS = Object.freeze({
  mos_eisley: Object.freeze([-84, 83]),
  mos_espa: Object.freeze([-84, -96]),
  lars: Object.freeze([86, -62]),
  sandcrawler: Object.freeze([168, -138]),
  palace: Object.freeze([126, 108]),
})

/**
 * Deterministic plan for Tatooine's living basin ecosystem: Bantha dune herds,
 * Dewback + Sandtrooper patrols, Scurrier alley scavengers, Jawa Sandcrawler crews,
 * Tusken ridge lookouts, Mos Eisley droids, and living town daily-routine cast.
 */
export function planOpenWorldLife(seed = 'tatooine') {
  const h = (i, tag) => hash01(i, `${seed}:openworld:${tag}`)
  const actors = []
  const push = (entry) => actors.push(Object.freeze(entry))

  // 1. Bantha dune herds (near Lars Homestead pan + Tusken ridge camp)
  const banthaCenters = [
    { x: 54, z: -28, count: 5, radius: 11, heading: 0.9, shelter: SHELTERS.lars },
    { x: -162, z: -116, count: 4, radius: 11, heading: -0.6, shelter: SHELTERS.mos_espa },
  ]
  banthaCenters.forEach((herd, hi) => {
    for (let i = 0; i < herd.count; i++) {
      const ang = (i / herd.count) * Math.PI * 2 + h(hi * 17 + i, 'ba') * 0.7
      const r = 3.5 + h(hi * 17 + i, 'br') * herd.radius
      push({
        id: `bantha-herd-${hi}-${i}`,
        assetId: 'bantha',
        category: 'creature',
        archetype: 'bantha',
        routineArchetype: null,
        x: herd.x + Math.cos(ang) * r,
        z: herd.z + Math.sin(ang) * r,
        yaw: herd.heading + (h(hi * 17 + i, 'bh') - 0.5) * 1.1,
        patrolRadius: 6.5,
        speed: 0.42,
        phase: h(hi * 17 + i, 'bp'),
        shelter: herd.shelter,
        mode: 'slope_align',
      })
    }
  })

  // 2. Dewback patrols + flanking Imperial Sandtroopers (Mos Eisley street & canyon pass)
  const dewbackRoutes = [
    { x: -102, z: 62, yaw: 1.15, patrolRadius: 12, shelter: SHELTERS.mos_eisley },
    { x: -72, z: 64, yaw: -1.9, patrolRadius: 10, shelter: SHELTERS.mos_eisley },
    { x: 48, z: -42, yaw: 0.75, patrolRadius: 14, shelter: SHELTERS.lars },
    { x: 94, z: 74, yaw: 0.45, patrolRadius: 12, shelter: SHELTERS.palace },
  ]
  dewbackRoutes.forEach((route, i) => {
    push({
      id: `dewback-patrol-${i}`,
      assetId: 'dewback',
      category: 'creature',
      archetype: 'creature',
      routineArchetype: null,
      x: route.x,
      z: route.z,
      yaw: route.yaw,
      patrolRadius: route.patrolRadius,
      speed: 0.65,
      phase: h(100 + i, 'dp'),
      shelter: route.shelter,
      mode: 'slope_align',
    })
    push({
      id: `sandtrooper-escort-${i}`,
      assetId: 'sandtrooper',
      category: 'npc',
      archetype: 'trooper',
      routineArchetype: 'imperial_sandtrooper',
      x: route.x + Math.cos(route.yaw) * 2.8,
      z: route.z - Math.sin(route.yaw) * 2.8,
      yaw: route.yaw,
      patrolRadius: route.patrolRadius,
      speed: 0.65,
      phase: h(100 + i, 'dp'),
      shelter: route.shelter,
      mode: 'biped',
    })
  })

  // 3. Scurrier alley scavengers (Mos Eisley & Mos Espa market alleys)
  const scurrierSpots = [
    [-95, 58], [-104, 52], [-88, 69], [-79, 64], [-86, -89], [-79, -98],
  ]
  scurrierSpots.forEach(([x, z], i) => {
    push({
      id: `scurrier-${i}`,
      assetId: 'scurrier',
      category: 'creature',
      archetype: 'creature',
      routineArchetype: null,
      x, z,
      yaw: h(200 + i, 'sy') * Math.PI * 2,
      patrolRadius: 4.5,
      speed: 1.55,
      phase: h(200 + i, 'sp'),
      shelter: i < 4 ? SHELTERS.mos_eisley : SHELTERS.mos_espa,
      mode: 'slope_align',
    })
  })

  // 4. Jawa scavenging crews (around Sandcrawler & Mos Eisley scrap stalls)
  const jawaSpots = [
    [156, -132, SHELTERS.sandcrawler], [160, -142, SHELTERS.sandcrawler], [151, -128, SHELTERS.sandcrawler],
    [164, -124, SHELTERS.sandcrawler], [148, -139, SHELTERS.sandcrawler],
    [-94, 52, SHELTERS.mos_eisley], [-89, -91, SHELTERS.mos_espa],
  ]
  jawaSpots.forEach(([x, z, shelter], i) => {
    push({
      id: `jawa-crew-${i}`,
      assetId: 'jawa',
      category: 'npc',
      archetype: 'jawa',
      routineArchetype: 'jawa_trader',
      x, z,
      yaw: h(300 + i, 'jy') * Math.PI * 2,
      patrolRadius: 5.5,
      speed: 0.95,
      phase: h(300 + i, 'jp'),
      shelter,
      capeColor: 0x5c361d,
      withCape: i < 4,
      mode: 'biped',
    })
  })

  // 5. Tusken Raider ridge lookouts (camp perimeter & Bantha watchers with wind-coupled cloaks)
  const tuskenSpots = [
    [-174, -124, 'tusken_raider'], [-182, -133, 'tusken_raider'],
    [-170, -134, 'tusken_female'], [-185, -122, 'tusken_female'],
    [-166, -126, 'tusken_raider'],
  ]
  tuskenSpots.forEach(([x, z, assetId], i) => {
    push({
      id: `tusken-lookout-${i}`,
      assetId,
      category: 'npc',
      archetype: 'tusken',
      routineArchetype: 'tusken_raider',
      x, z,
      yaw: 0.7 + (h(400 + i, 'ty') - 0.5) * 1.6,
      patrolRadius: 4.0,
      speed: 0.72,
      phase: h(400 + i, 'tp'),
      shelter: SHELTERS.mos_espa,
      capeColor: 0x8b6a48,
      withCape: true,
      mode: 'biped',
    })
  })

  // 6. Droids across Mos Eisley, Lars Homestead, Mos Espa, and the Sandcrawler
  const droidSpots = [
    ['gonk_droid', -96, 66, 0.8, 5.5, 0.45, SHELTERS.mos_eisley],
    ['gonk_droid', 155, -135, -0.4, 4.0, 0.42, SHELTERS.sandcrawler],
    ['treadwell', -90, 56, 1.4, 6.0, 0.55, SHELTERS.mos_eisley],
    ['treadwell', 92, -62, -0.9, 5.0, 0.52, SHELTERS.lars],
    ['treadwell', 152, -142, 0.3, 4.5, 0.5, SHELTERS.sandcrawler],
    ['r2d2', -86, 72, 2.2, 6.5, 0.78, SHELTERS.mos_eisley],
    ['c3po', -84, 71, 2.1, 6.5, 0.76, SHELTERS.mos_eisley],
    ['gx8', -112, 64, 0.2, 2.2, 0.28, SHELTERS.mos_eisley],
    ['gx8', 102, -74, 1.1, 2.2, 0.28, SHELTERS.lars],
    ['mouse_droid', -64, 71, 0.5, 8.5, 1.85, SHELTERS.mos_eisley],
    ['mouse_droid', -106, 60, -1.1, 7.5, 1.75, SHELTERS.mos_eisley],
  ]
  droidSpots.forEach(([assetId, x, z, yaw, patrolRadius, speed, shelter], i) => {
    push({
      id: `droid-${assetId}-${i}`,
      assetId,
      category: 'droid',
      archetype: 'droid',
      routineArchetype: null,
      x, z, yaw, patrolRadius, speed,
      phase: h(500 + i, 'dr'),
      shelter,
      mode: 'biped',
    })
  })

  // 7. Living Mos Eisley / Mos Espa / Lars / Palace townsfolk & characters (zero forbidden person_farmer.glb)
  const castSpots = [
    ['townsfolk_a', 'moisture_farmer', -99, 64, 0.6, 8.0, 1.05, SHELTERS.mos_eisley, true, 0x9b7a54],
    ['townsfolk_b', 'cantina_smuggler', -88, 68, -0.8, 7.0, 1.1, SHELTERS.mos_eisley, false, 0x7c5b3e],
    ['townsfolk_c', 'rebel_informant', -107, 56, 1.2, 7.5, 1.0, SHELTERS.mos_eisley, true, 0x6f5742],
    ['han_solo', 'cantina_smuggler', -114, 96, 2.6, 5.0, 1.15, SHELTERS.mos_eisley, false, 0x3b332d],
    ['boba_fett', 'bounty_hunter', -78, 74, -2.4, 6.0, 1.05, SHELTERS.mos_eisley, true, 0x4d5948],
    ['luke_skywalker', 'moisture_farmer', 96, -56, -0.6, 6.5, 1.05, SHELTERS.lars, true, 0xb89c78],
    ['obi_wan_kenobi', 'rebel_informant', -176, 142, 0.9, 4.5, 0.85, SHELTERS.mos_eisley, true, 0x6e4b30],
    ['townsfolk_a', 'moisture_farmer', -82, -91, 0.4, 6.5, 1.0, SHELTERS.mos_espa, false, 0xa18360],
    ['townsfolk_b', 'cantina_smuggler', -92, -94, -1.2, 6.0, 1.05, SHELTERS.mos_espa, true, 0x856649],
    ['gamorrean_guard', 'jabba_enforcer', 118, 104, -1.4, 4.0, 0.8, SHELTERS.palace, false, 0x4a3d31],
  ]
  castSpots.forEach(([assetId, routineArchetype, x, z, yaw, patrolRadius, speed, shelter, withCape, capeColor], i) => {
    push({
      id: `town-cast-${assetId}-${i}`,
      assetId,
      category: 'npc',
      archetype: assetId === 'boba_fett' ? 'bounty_hunter' : 'townsfolk',
      routineArchetype,
      x, z, yaw, patrolRadius, speed,
      phase: h(600 + i, 'tc'),
      shelter,
      withCape,
      capeColor,
      mode: 'biped',
    })
  })

  return actors
}
