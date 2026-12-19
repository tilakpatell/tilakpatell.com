// What the AI shows on the screen this frame, worked out from the director's
// snapshot (livingWorldDirector.js's getHudSnapshot): the lock-on cluster of
// key caps, the one subtitle, the Wanted pips and an eye over each witness.
// Pure: no DOM and no three.js; hud.js paints it. A part with nothing to say
// is null or hidden, so the corners stay empty in a calm street.

import { ARCHETYPES } from './dialogueTriad.js'

/** The four caps of the lock-on cluster, in the order they are drawn. */
export const PROMPT_KEYS = Object.freeze(['G', 'R', 'F', 'Q'])

// Each action keeps one cap wherever it is offered, so a hand learns it:
// the friendly opener on G, the edge on R, standing down on F, the Force on Q.
const PREFERRED = Object.freeze({
  greet: 'G', bribe: 'G', trade: 'G', antagonize: 'R', intimidate: 'R', defuse: 'F', jedi_mind_trick: 'Q',
})

// An act that can start a fight, or reaches into a mind, is held, not tapped.
export const HOLD_ACTIONS = Object.freeze(['antagonize', 'intimidate', 'jedi_mind_trick'])
export const HOLD_SECONDS = 0.55

/** Seconds the Force needs between two mind tricks. */
export const FORCE_COOLDOWN = 12

const clamp01 = (v) => Math.min(1, Math.max(0, v))

/**
 * The cap each prompt sits on: its own cap when free, else the first free
 * one. Returns the prompts with a `key`, in cap order (G, R, F, Q).
 */
export function assignKeys(prompts = []) {
  const taken = new Set()
  const placed = []
  for (const p of prompts) {
    const own = PREFERRED[p.action]
    const key = own && !taken.has(own) ? own : PROMPT_KEYS.find((k) => !taken.has(k))
    if (!key) break
    taken.add(key)
    placed.push({ ...p, key })
  }
  return placed.sort((a, b) => PROMPT_KEYS.indexOf(a.key) - PROMPT_KEYS.indexOf(b.key))
}

/**
 * The lock-on cluster for the focused person, or null when nobody is in
 * reach. `force` is the player's Force: { readyAt } in the director's seconds.
 * While the Force recovers the Q cap stays, dimmed, its ring winding back;
 * `chance` is how likely a mind trick is to take on this person (0 past heat 92).
 */
export function lockOnModel(focused, { now = 0, force = { readyAt: 0 }, heat = 0 } = {}) {
  if (!focused || !focused.prompts?.length) return null
  const data = ARCHETYPES[focused.archetype]
  const chance = heat >= 92 ? 0 : clamp01(data?.mindTrickSusceptibility ?? 0)
  const cooling = now < (force.readyAt ?? 0)
  const cooldown = cooling ? clamp01(((force.readyAt ?? 0) - now) / FORCE_COOLDOWN) : 0
  const offered = [...focused.prompts]
  const enraged = focused.mood === 'enraged'
  if (cooling && !enraged && !offered.some((p) => p.action === 'jedi_mind_trick')) {
    offered.push({ action: 'jedi_mind_trick', label: 'Jedi Mind Trick', cooling: true })
  }
  const prompts = assignKeys(offered).map((p) => ({
    key: p.key, action: p.action, label: p.label, hold: HOLD_ACTIONS.includes(p.action),
    cooling: Boolean(p.cooling), chance: p.action === 'jedi_mind_trick' ? chance : null,
  }))
  return { id: focused.id, name: focused.name, title: data?.label ?? '', mood: focused.mood ?? null, prompts, chance, cooldown }
}

// A line stays long enough to be read: a base and a reading speed.
const SUBTITLE_BASE = 2.6
const SUBTITLE_PER_CHAR = 1 / 16
const FADE_IN = 0.2
const FADE_OUT = 0.8

/** Seconds a subtitle of `text` stays up. */
export const subtitleSeconds = (text = '') => SUBTITLE_BASE + String(text).length * SUBTITLE_PER_CHAR

/**
 * The one subtitle: the newest line any person spoke that is still being
 * read, with the player's words above it when they were said. Null when
 * there is none. `opacity` eases in and out.
 */
/**
 * The data writes a scripted exchange as "Player: …\nFarmer: …" in one line:
 * the player's words go above, the person's role tag goes (their name is
 * shown once, beside the line). A line that is only the player's leaves `line` null.
 */
export function splitExchange(text = '', playerLine = null) {
  const parts = String(text ?? '').split('\n').map((p) => p.trim()).filter(Boolean)
  let mine = playerLine ? String(playerLine).split('\n')[0].replace(/^Player:\s*/, '') : null
  const said = []
  for (const part of parts) {
    if (/^Player:\s*/.test(part)) mine ??= part.replace(/^Player:\s*/, '')
    else said.push(parts.length > 1 ? part.replace(/^[A-Z][A-Za-z' -]{0,24}:\s+/, '') : part)
  }
  return { playerLine: mine, line: said.length ? said.join(' ') : null }
}

export function subtitleModel(npcs = [], now = 0) {
  let best = null
  for (const npc of npcs) {
    const d = npc.lastDialogue
    if (!d?.line || !(d.at <= now)) continue
    if (!best || d.at > best.d.at) best = { npc, d }
  }
  if (!best) return null
  const { npc, d } = best
  const spoken = [d.playerLine, d.line].filter(Boolean).join(' ')
  const age = now - d.at
  const span = subtitleSeconds(spoken)
  if (age > span) return null
  const opacity = Math.min(clamp01(age / FADE_IN), clamp01((span - age) / FADE_OUT))
  const { playerLine, line } = splitExchange(d.line, d.playerLine)
  return { id: npc.id, speaker: npc.name ?? '', playerLine, line, opacity }
}

/** The five pips of the garrison's response, and how long one pulses after it lights. */
export const WANTED_PIPS = 5
export const ESCALATION_SECONDS = 4

export function createWantedMemory() {
  return { level: 0, escalatedAt: -Infinity }
}

/**
 * The Wanted read-out from the snapshot's heat: which pips are lit, whether
 * the response just went up (the only time anything pulses) and the bounty.
 * Hidden when the garrison has nothing on you. Updates `memory` in place.
 */
export function wantedModel(heat = {}, memory = createWantedMemory(), now = 0) {
  const level = Math.max(0, Math.min(WANTED_PIPS, Math.round(heat.level ?? 0)))
  if (level > memory.level) memory.escalatedAt = now
  memory.level = level
  const value = Math.max(0, heat.heat ?? 0)
  const bounty = Math.max(0, Math.round((heat.bounty ?? 0) + (heat.cartelBounty ?? 0)))
  const visible = level > 0 || value >= 1 || bounty > 0
  const escalating = visible && level > 0 && now - memory.escalatedAt < ESCALATION_SECONDS
  return {
    visible, level, escalating, bounty, heat: value,
    pips: Array.from({ length: WANTED_PIPS }, (_, i) => i < level),
    response: heat.response ?? null,
  }
}

// The eye's colour runs white (something is wrong) → amber (sure of it) →
// crimson (telling the garrison), as its ring fills.
const WHITE = [244, 238, 226]
const AMBER = [232, 160, 58]
const CRIMSON = [196, 38, 40]
const mixRgb = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t))

/** The eye's colour at a fill of 0..1, as an `rgb()` string. */
export function witnessTone(fill) {
  const f = clamp01(fill)
  const rgb = f < 0.5 ? mixRgb(WHITE, AMBER, f / 0.5) : mixRgb(AMBER, CRIMSON, (f - 0.5) / 0.5)
  return `rgb(${rgb.join(', ')})`
}

/** How full a witness's eye is, from its state and its seconds in it; 0 when it is no witness. */
export function witnessFill(state, seconds = 0) {
  const s = Math.max(0, seconds)
  switch (state) {
    case 'investigating_white': return 0.08 + 0.34 * clamp01(s / 6)
    case 'confirmed_red': return 0.5
    case 'fleeing': return 0.58
    // a sprint lasts as long as the post is far: fill toward the end, never to it
    case 'sprinting_to_report': return 0.55 + 0.42 * (1 - Math.exp(-s / 4))
    case 'radioing_garrison': return 0.55 + 0.45 * clamp01(s / 3.2)
    default: return 0
  }
}

// how high over a person's feet the eye floats, in metres
const EYE_RISE = 2.25

/** An eye over every witness: where (metres), how full and its colour. */
export function witnessMarks(npcs = []) {
  const marks = []
  for (const npc of npcs) {
    const fill = witnessFill(npc.witnessState, npc.witnessSeconds)
    if (fill <= 0) continue
    const [x, y, z] = npc.position
    marks.push({ id: npc.id, at: [x, y + EYE_RISE, z], fill, tone: witnessTone(fill), state: npc.witnessState })
  }
  return marks
}

/**
 * Everything the HUD shows this frame. `memory` (createHudMemory) carries the
 * little that outlives a frame; `force` is the player's Force.
 */
export function createHudMemory() {
  return { wanted: createWantedMemory() }
}

export function hudModel(snapshot, memory = createHudMemory(), { force } = {}) {
  const now = snapshot?.time ?? 0
  const npcs = snapshot?.npcs ?? []
  const heat = snapshot?.heat ?? {}
  return {
    now,
    lockOn: lockOnModel(snapshot?.focused ?? null, { now, force, heat: heat.heat ?? 0 }),
    subtitle: subtitleModel(npcs, now),
    wanted: wantedModel(heat, memory.wanted, now),
    witnesses: witnessMarks(npcs),
  }
}
