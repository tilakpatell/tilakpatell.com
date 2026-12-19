// How an enraged person is felt, never lit: the body hunches and heaves, the
// ground kicks up dust as the rage takes hold, the edges of the view close
// in a little and the camera shakes as one comes for you, with a growl. No
// glow, no red on the body (the owner's photoreal bar, gal_105). Pure: the
// scene reads the numbers and draws them.

const clamp01 = (v) => Math.min(1, Math.max(0, v))

// adrenaline at which the rage shows (enragePhysicsCombat.js enrages at 70) and where it is full
const RAGE_FROM = 60
const RAGE_FULL = 95
// how far the felt part reaches, in metres: full within NEAR, nothing past FAR
const NEAR = 4
const FAR = 30

/** 0..1: how far into the rage a combatant is. */
export function rageOf(combat = {}) {
  if (!combat.isEnraged) return 0
  return clamp01(((combat.adrenaline ?? RAGE_FULL) - RAGE_FROM) / (RAGE_FULL - RAGE_FROM))
}

/**
 * The body's rage this instant: `hunch` (radians the spine pitches forward),
 * `scale` (the chest heaving, about 1) and `lean` (radians into the charge).
 * `phase` desynchronises two people breathing.
 */
export function enragePosture(combat = {}, t = 0, phase = 0) {
  const k = rageOf(combat)
  if (!k) return { hunch: 0, scale: 1, lean: 0 }
  const breath = 0.5 + 0.5 * Math.sin((t + phase) * Math.PI * 2 * 1.6)
  const charging = combat.enrageTactic === 'melee_tackle' || combat.stance === 'melee_charge' ? 1 : 0
  return { hunch: 0.3 * k, scale: 1 + 0.028 * k * breath, lean: 0.14 * k * charging }
}

/** 1 within NEAR metres of the player, 0 past FAR. */
export function proximity(a, b) {
  if (!a || !b) return 0
  const d = Math.hypot(a[0] - b[0], a[2] - b[2])
  return clamp01((FAR - d) / (FAR - NEAR))
}

export function createEnrageFeel() {
  return { enraged: new Set(), vignette: 0, kick: 0, cuedAt: -Infinity }
}

// the vignette's most, the kick's metres at onset and how quickly each settles
const VIGNETTE_MAX = 0.34
const VIGNETTE_TAU = 0.45
const KICK_M = 0.055
const KICK_TAU = 0.32
const TREMOR_M = 0.006
// two growls closer than this are one
const CUE_GAP = 1.2

/**
 * One frame of the felt rage. `npcs` are the snapshot's; `player` its
 * position. Returns `onsets` (a dust burst at each body that just enraged,
 * with how near it is), `vignette` 0..VIGNETTE_MAX, `shake` (metres of
 * camera shake) and `cue` (null, or how loud the growl should be).
 * `reduced`: less motion takes the shake and leaves the rest.
 */
export function stepEnrageFeel(feel, npcs = [], player = null, dt = 0, now = 0, { reduced = false } = {}) {
  const onsets = []
  const live = new Set()
  let pressure = 0
  let charge = 0
  for (const npc of npcs) {
    const k = rageOf(npc.combat)
    if (!k) continue
    live.add(npc.id)
    const near = proximity(npc.position, player)
    pressure = Math.max(pressure, k * near)
    if (npc.combat?.stance === 'melee_charge' || npc.combat?.enrageTactic === 'melee_tackle') charge = Math.max(charge, k * near)
    if (!feel.enraged.has(npc.id)) onsets.push({ id: npc.id, at: [...npc.position], near })
  }
  feel.enraged = live
  const ease = (tau) => 1 - Math.exp(-Math.max(0, dt) / tau)
  feel.vignette += (VIGNETTE_MAX * pressure - feel.vignette) * ease(VIGNETTE_TAU)
  const loudest = onsets.reduce((m, o) => Math.max(m, o.near), 0)
  feel.kick = Math.max(feel.kick * Math.exp(-Math.max(0, dt) / KICK_TAU), KICK_M * loudest)
  let cue = null
  if (loudest > 0.12 && now - feel.cuedAt >= CUE_GAP) {
    feel.cuedAt = now
    cue = loudest
  }
  const shake = reduced ? 0 : feel.kick + TREMOR_M * charge
  return { onsets, vignette: feel.vignette, shake, cue }
}

/** A camera offset in metres for a shake of `amplitude` at time `t`: three unrelated sines, so it never loops visibly. */
export function shakeOffset(amplitude, t) {
  if (!amplitude) return [0, 0, 0]
  return [
    amplitude * Math.sin(t * 37.1) * 0.6 + amplitude * Math.sin(t * 61.7) * 0.4,
    amplitude * Math.sin(t * 43.3 + 1.3) * 0.7,
    amplitude * Math.sin(t * 29.9 + 2.1) * 0.5,
  ]
}
