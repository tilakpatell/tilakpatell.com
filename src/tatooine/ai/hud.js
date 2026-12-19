// The AI's face on the page (hudModel.js says what; this paints it): plain
// DOM over the world's canvas, written through held elements and only when
// a value changes. It also takes the lock-on's keys (G, R, F and Q: a tap,
// or a hold for an act that can start a fight) and turns them into the
// director's interact(), keeps the player's Force and purse for the director,
// and growls when a rage starts nearby. world.js steps it inside its own
// frame: step() before the frame is drawn (it gives the camera's shake),
// paint() after (the witnesses' eyes follow the drawn camera).

import './hud.css'
import { Vector3 } from 'three'
import { createHudMemory, FORCE_COOLDOWN, HOLD_SECONDS, hudModel } from './hudModel.js'
import { createEnrageFeel, shakeOffset, stepEnrageFeel } from './enrageFeel.js'

const SVG = 'http://www.w3.org/2000/svg'
const CAP_R = 13
const CAP_C = 2 * Math.PI * CAP_R
const CHANCE_R = 16.5
const CHANCE_C = 2 * Math.PI * CHANCE_R
const EYE_R = 11
const EYE_C = 2 * Math.PI * EYE_R
const KEY_CODES = Object.freeze({ KeyG: 'G', KeyR: 'R', KeyF: 'F', KeyQ: 'Q' })
// the edge acts, drawn a shade warmer than the rest
const EDGE = new Set(['antagonize', 'intimidate'])
// the purse the player starts with until the world keeps one of its own
const START_CREDITS = 250

const el = (tag, cls, parent) => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  parent?.append(e)
  return e
}
const svg = (tag, attrs, parent) => {
  const e = document.createElementNS(SVG, tag)
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v)
  parent?.append(e)
  return e
}
const setText = (node, text) => {
  if (node.textContent !== text) node.textContent = text
}
const setHidden = (node, hidden) => {
  if (node.hidden !== hidden) node.hidden = hidden
}
const setAttr = (node, name, value) => {
  const v = value === null || value === false ? null : String(value)
  if (node.getAttribute(name) === v) return
  if (v === null) node.removeAttribute(name)
  else node.setAttribute(name, v)
}

// Less motion is the site's setting first (html[data-motion]), then the browser's.
export function prefersLessMotion(doc = globalThis.document, win = globalThis.window) {
  if (doc?.documentElement?.dataset?.motion === 'reduced') return true
  return Boolean(win?.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
}

// One cap of the lock-on cluster: a ring (its track, a hold that winds round
// it, and for the Force the chance arc outside and the cooldown inside) round the key.
function capRow(list) {
  const row = el('li', 'tat-lock-row', list)
  const label = el('span', 'tat-lock-label', row)
  const text = el('span', '', label)
  const chance = el('span', 'tat-lock-chance', label)
  const cap = el('span', 'tat-lock-cap', row)
  const ring = svg('svg', { viewBox: '-17 -17 34 34', 'aria-hidden': 'true' }, cap)
  svg('circle', { r: CAP_R, class: 'tat-ring-casing' }, ring)
  svg('circle', { r: CAP_R, class: 'tat-ring-track' }, ring)
  const cooldown = svg('circle', { r: CAP_R - 2.5, class: 'tat-ring-cooldown', transform: 'rotate(-90)', 'stroke-dasharray': `0 ${CAP_C}` }, ring)
  const hold = svg('circle', { r: CAP_R, class: 'tat-ring-hold', transform: 'rotate(-90)', 'stroke-dasharray': `0 ${CAP_C}` }, ring)
  const odds = svg('circle', { r: CHANCE_R, class: 'tat-ring-chance', transform: 'rotate(-90)', 'stroke-dasharray': `0 ${CHANCE_C}` }, ring)
  const key = el('kbd', 'tat-lock-key', cap)
  return { row, text, chance, key, hold, odds, cooldown, shown: '' }
}

// An eye over a witness: a cased ring that fills, round a lidded eye.
function eyeMark(layer) {
  const g = svg('g', {}, layer)
  svg('circle', { r: EYE_R, class: 'tat-eye-casing' }, g)
  svg('circle', { r: EYE_R, class: 'tat-eye-track' }, g)
  const fill = svg('circle', { r: EYE_R, class: 'tat-eye-fill', transform: 'rotate(-90)', 'stroke-dasharray': `0 ${EYE_C}` }, g)
  svg('path', { d: 'M-6.2 0 Q0 -5.4 6.2 0 Q0 5.4 -6.2 0 Z', class: 'tat-eye-casing', 'stroke-width': 2.6 }, g)
  const lid = svg('path', { d: 'M-6.2 0 Q0 -5.4 6.2 0 Q0 5.4 -6.2 0 Z', class: 'tat-eye-lid' }, g)
  const pupil = svg('circle', { r: 1.7 }, g)
  return { g, fill, lid, pupil, tone: '' }
}

// A short growl from the throat and the thump of a foot in sand, made on the
// spot: nothing is downloaded. Needs a gesture first (the browser's rule).
function createGrowl() {
  let ctx = null
  const wake = () => {
    if (ctx) return
    const Ctx = globalThis.AudioContext ?? globalThis.webkitAudioContext
    if (Ctx) ctx = new Ctx()
  }
  const play = (loud = 1, pan = 0) => {
    if (!ctx || ctx.state !== 'running') return
    const t = ctx.currentTime
    const out = ctx.createGain()
    out.gain.value = 0.22 * loud
    const panner = ctx.createStereoPanner?.() ?? null
    if (panner) {
      panner.pan.value = Math.max(-1, Math.min(1, pan))
      out.connect(panner).connect(ctx.destination)
    } else out.connect(ctx.destination)
    const throat = ctx.createOscillator()
    throat.type = 'sawtooth'
    throat.frequency.setValueAtTime(78, t)
    throat.frequency.exponentialRampToValueAtTime(52, t + 0.7)
    const body = ctx.createBiquadFilter()
    body.type = 'lowpass'
    body.frequency.value = 380
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(1, t + 0.06)
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.75)
    throat.connect(body).connect(env).connect(out)
    throat.start(t)
    throat.stop(t + 0.8)
    // the stamp: a breath of noise, low
    const frames = Math.floor(ctx.sampleRate * 0.25)
    const buf = ctx.createBuffer(1, frames, ctx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames) ** 2
    const noise = ctx.createBufferSource()
    noise.buffer = buf
    const thud = ctx.createBiquadFilter()
    thud.type = 'bandpass'
    thud.frequency.value = 120
    noise.connect(thud).connect(out)
    noise.start(t)
  }
  return { wake, play, dispose: () => ctx?.close?.() }
}

/**
 * The HUD over `parent`, for the director `ai`. Returns:
 *   player(position, facing) → the player as the director reads it (Force, purse)
 *   step(snapshot, dt, cameraPosition) → { shake: [x, y, z] metres, onsets: [{ id, at, near }] }
 *   paint(camera, width, height)
 *   model (this frame's), dispose()
 */
export function createAiHud({ parent = globalThis.document?.body, ai, reduced = prefersLessMotion() } = {}) {
  const root = el('div', 'tat-ai-hud')
  root.setAttribute('aria-live', 'polite')
  const vignette = el('div', 'tat-vignette', root)
  const eyes = svg('svg', { class: 'tat-eyes', 'aria-hidden': 'true' }, root)

  const lock = el('section', 'tat-lock tat-ai-part', root)
  lock.setAttribute('aria-label', 'Talking to')
  const head = el('header', 'tat-lock-head', lock)
  const lockName = el('span', 'tat-lock-name', head)
  const lockTitle = el('span', 'tat-lock-title', head)
  const rows = el('ul', 'tat-lock-rows', lock)
  const caps = Array.from({ length: 4 }, () => capRow(rows))
  lock.hidden = true

  const sub = el('figure', 'tat-sub tat-ai-part', root)
  const subPlayer = el('p', 'tat-sub-player', sub)
  const subLine = el('p', 'tat-sub-line', sub)
  const subSpeaker = el('span', 'tat-sub-speaker', subLine)
  const subText = el('span', '', subLine)
  sub.hidden = true

  const wanted = el('section', 'tat-wanted tat-ai-part', root)
  wanted.setAttribute('aria-label', 'Wanted')
  const pipList = el('ol', 'tat-pips', wanted)
  const pips = Array.from({ length: 5 }, () => {
    const li = el('li', '', pipList)
    const s = svg('svg', { class: 'tat-pip', viewBox: '0 0 16 11', 'aria-hidden': 'true' }, li)
    svg('polyline', { points: '1.5,1.5 8,8.5 14.5,1.5', class: 'tat-pip-casing' }, s)
    svg('polyline', { points: '1.5,1.5 8,8.5 14.5,1.5', class: 'tat-pip-line' }, s)
    return s
  })
  const bounty = el('p', 'tat-bounty', wanted)
  wanted.hidden = true
  parent?.append(root)

  const memory = createHudMemory()
  const feel = createEnrageFeel()
  const force = { readyAt: -Infinity }
  const purse = { credits: START_CREDITS }
  const growl = createGrowl()
  const marks = new Map()
  const at = new Vector3()
  let model = null
  let hold = null
  let clock = 0
  let player = null
  let pendingCue = null

  const playerState = () => ({ ...(player ?? {}), id: 'player', forceReady: clock >= force.readyAt, credits: purse.credits })

  function fire(action) {
    const target = model?.lockOn
    if (!target || !ai) return
    const result = ai.interact(target.id, action, playerState())
    if (action === 'jedi_mind_trick') force.readyAt = clock + FORCE_COOLDOWN
    if (result?.creditsSpent) purse.credits = Math.max(0, purse.credits - result.creditsSpent)
  }

  // The lock-on's keys come before the world's (F also walks and flies): taken
  // only while a cap with that letter is shown, else the world has them.
  const down = (e) => {
    growl.wake()
    const letter = KEY_CODES[e.code]
    const prompt = letter && model?.lockOn?.prompts.find((p) => p.key === letter)
    if (!prompt || prompt.cooling) return
    e.preventDefault()
    e.stopPropagation()
    if (e.repeat) return
    if (prompt.hold) hold = { key: letter, action: prompt.action, t: 0 }
    else fire(prompt.action)
  }
  const up = (e) => {
    if (hold && KEY_CODES[e.code] === hold.key) hold = null
  }
  const gesture = () => growl.wake()
  globalThis.addEventListener?.('keydown', down, { capture: true })
  globalThis.addEventListener?.('keyup', up, { capture: true })
  globalThis.addEventListener?.('pointerdown', gesture, { capture: true })

  function step(snapshot, dt = 0, cameraPosition = null) {
    clock = snapshot?.time ?? clock
    model = hudModel(snapshot, memory, { force })
    if (hold) {
      hold.t += Math.max(0, dt)
      const still = model.lockOn?.prompts.some((p) => p.key === hold.key && p.action === hold.action)
      if (!still) hold = null
      else if (hold.t >= HOLD_SECONDS) {
        fire(hold.action)
        hold = null
      }
    }
    const here = cameraPosition ? [cameraPosition.x, cameraPosition.y, cameraPosition.z] : null
    const felt = stepEnrageFeel(feel, snapshot?.npcs ?? [], here, dt, clock, { reduced })
    model.vignette = felt.vignette
    if (felt.cue) pendingCue = { loud: felt.cue, at: felt.onsets.find((o) => o.near > 0.12)?.at ?? null }
    return { shake: shakeOffset(felt.shake, clock), onsets: felt.onsets }
  }

  function paintLock(m) {
    setHidden(lock, !m)
    if (!m) return
    setText(lockName, m.name)
    setText(lockTitle, m.title)
    caps.forEach((c, i) => {
      const p = m.prompts[i]
      setHidden(c.row, !p)
      if (!p) return
      setText(c.key, p.key)
      setText(c.text, p.label)
      setText(c.chance, p.chance !== null && !p.cooling ? `${Math.round(p.chance * 100)}%` : '')
      setAttr(c.row, 'data-cooling', p.cooling ? '' : null)
      setAttr(c.row, 'data-tone', EDGE.has(p.action) ? 'edge' : null)
      const held = hold && hold.key === p.key ? Math.min(1, hold.t / HOLD_SECONDS) : 0
      setAttr(c.hold, 'stroke-dasharray', `${(held * CAP_C).toFixed(1)} ${CAP_C.toFixed(1)}`)
      const odds = p.chance !== null && !p.cooling ? p.chance : 0
      setAttr(c.odds, 'stroke-dasharray', `${(odds * CHANCE_C).toFixed(1)} ${CHANCE_C.toFixed(1)}`)
      const cool = p.cooling ? m.cooldown : 0
      setAttr(c.cooldown, 'stroke-dasharray', `${(cool * 2 * Math.PI * (CAP_R - 2.5)).toFixed(1)} ${CAP_C.toFixed(1)}`)
    })
  }

  function paintSub(s) {
    setHidden(sub, !s)
    if (!s) return
    setHidden(subPlayer, !s.playerLine)
    setText(subPlayer, s.playerLine ? `“${s.playerLine}”` : '')
    setText(subSpeaker, s.speaker)
    setHidden(subLine, !s.line)
    setText(subText, s.line ?? '')
    sub.style.opacity = s.opacity < 1 ? s.opacity.toFixed(2) : ''
  }

  function paintWanted(w) {
    setHidden(wanted, !w.visible)
    if (!w.visible) return
    setAttr(wanted, 'data-escalating', w.escalating ? '' : null)
    pips.forEach((pip, i) => setAttr(pip, 'data-lit', w.pips[i] ? '' : null))
    setText(bounty, w.bounty > 0 ? `Bounty ${w.bounty.toLocaleString('en-GB')} cr` : '')
    setAttr(wanted, 'aria-label', `Wanted, ${w.level} of 5`)
  }

  function paintEyes(list, camera, width, height) {
    const seen = new Set()
    for (const w of list) {
      seen.add(w.id)
      let mark = marks.get(w.id)
      if (!mark) marks.set(w.id, (mark = eyeMark(eyes)))
      at.set(w.at[0], w.at[1], w.at[2])
      const d = camera.position.distanceTo(at)
      at.project(camera)
      const off = at.z > 1 || at.z < -1 || Math.abs(at.x) > 1.1 || Math.abs(at.y) > 1.1
      setAttr(mark.g, 'visibility', off ? 'hidden' : null)
      if (off) continue
      // nearer, bigger, within reason: 0.75 to 1.3 of its drawn size
      const s = Math.min(1.3, Math.max(0.75, 14 / Math.max(1, d)))
      const x = (at.x * 0.5 + 0.5) * width, y = (0.5 - at.y * 0.5) * height
      mark.g.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(3)})`)
      setAttr(mark.fill, 'stroke-dasharray', `${(w.fill * EYE_C).toFixed(1)} ${EYE_C.toFixed(1)}`)
      if (mark.tone !== w.tone) {
        mark.tone = w.tone
        mark.fill.setAttribute('stroke', w.tone)
        mark.lid.setAttribute('stroke', w.tone)
        mark.pupil.setAttribute('fill', w.tone)
      }
    }
    for (const [id, mark] of marks) {
      if (seen.has(id)) continue
      mark.g.remove()
      marks.delete(id)
    }
  }

  function paint(camera, width = root.clientWidth, height = root.clientHeight) {
    if (!model) return
    paintLock(model.lockOn)
    paintSub(model.subtitle)
    paintWanted(model.wanted)
    if (camera) paintEyes(model.witnesses, camera, width, height)
    const v = model.vignette > 0.005 ? model.vignette.toFixed(3) : ''
    if (vignette.style.getPropertyValue('--tat-rage') !== v) vignette.style.setProperty('--tat-rage', v)
    if (pendingCue) {
      let pan = 0
      if (pendingCue.at && camera) {
        at.set(...pendingCue.at).project(camera)
        pan = at.z <= 1 ? at.x : 0
      }
      growl.play(pendingCue.loud, pan)
      pendingCue = null
    }
  }

  return {
    get model() {
      return model
    },
    player(position, facing) {
      player = { position, facing }
      return playerState()
    },
    step,
    paint,
    dispose() {
      globalThis.removeEventListener?.('keydown', down, { capture: true })
      globalThis.removeEventListener?.('keyup', up, { capture: true })
      globalThis.removeEventListener?.('pointerdown', gesture, { capture: true })
      growl.dispose()
      root.remove()
    },
  }
}
