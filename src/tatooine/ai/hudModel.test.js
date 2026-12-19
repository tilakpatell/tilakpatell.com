import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  assignKeys, createHudMemory, createWantedMemory, ESCALATION_SECONDS, FORCE_COOLDOWN, hudModel, lockOnModel,
  PROMPT_KEYS, splitExchange, subtitleModel, subtitleSeconds, wantedModel, witnessFill, witnessMarks, witnessTone,
} from './hudModel.js'
import { createEnrageFeel, enragePosture, proximity, rageOf, shakeOffset, stepEnrageFeel } from './enrageFeel.js'
import { createLivingWorldDirector } from './livingWorldDirector.js'

const here = dirname(fileURLToPath(import.meta.url))
const p = (action, label = action) => ({ action, label })

describe('the lock-on cluster', () => {
  it('gives each action its own cap, in G R F Q order, whatever order they come in', () => {
    expect(assignKeys([p('jedi_mind_trick'), p('antagonize'), p('greet')]).map((x) => `${x.key}:${x.action}`))
      .toEqual(['G:greet', 'R:antagonize', 'Q:jedi_mind_trick'])
    expect(assignKeys([p('defuse'), p('intimidate'), p('jedi_mind_trick')]).map((x) => x.key)).toEqual(['R', 'F', 'Q'])
  })

  it('moves a prompt to a free cap when two want the same one, and never draws more than four', () => {
    const keys = assignKeys([p('greet'), p('trade'), p('bribe'), p('antagonize'), p('defuse')]).map((x) => x.key)
    expect(new Set(keys).size).toBe(keys.length)
    expect(keys.length).toBeLessThanOrEqual(PROMPT_KEYS.length)
  })

  it('shows only when someone is in reach, with the mind trick’s chance and held acts marked', () => {
    expect(lockOnModel(null)).toBeNull()
    const m = lockOnModel({ id: 'cantina_smuggler', name: 'Kesh Venn', archetype: 'cantina_smuggler', prompts: [p('greet'), p('antagonize'), p('jedi_mind_trick')] })
    expect(m.title).toBe('Cantina Smuggler')
    expect(m.chance).toBeCloseTo(0.55)
    expect(m.prompts.find((x) => x.key === 'R').hold).toBe(true)
    expect(m.prompts.find((x) => x.key === 'G').hold).toBe(false)
    expect(m.prompts.find((x) => x.key === 'Q').chance).toBeCloseTo(0.55)
    // heat past 92 and nobody can be talked round
    expect(lockOnModel({ archetype: 'cantina_smuggler', prompts: [p('greet')] }, { heat: 95 }).chance).toBe(0)
  })

  it('keeps the Q cap while the Force recovers, its ring winding back', () => {
    const focused = { id: 'f', archetype: 'moisture_farmer', prompts: [p('greet'), p('antagonize')] }
    const m = lockOnModel(focused, { now: 100, force: { readyAt: 100 + FORCE_COOLDOWN / 2 } })
    const q = m.prompts.find((x) => x.key === 'Q')
    expect(q.cooling).toBe(true)
    expect(m.cooldown).toBeCloseTo(0.5)
    expect(lockOnModel(focused, { now: 200, force: { readyAt: 100 } }).prompts.some((x) => x.key === 'Q')).toBe(false)
    // an enraged person cannot be tricked at all, so the Q cap does not come back to tease
    expect(lockOnModel({ ...focused, mood: 'enraged', prompts: [p('antagonize')] }, { now: 100, force: { readyAt: 105 } }).prompts.map((x) => x.key)).toEqual(['R'])
  })
})

describe('the subtitle', () => {
  const npc = (id, at, line, playerLine = null) => ({ id, name: `N ${id}`, lastDialogue: { at, line, playerLine } })

  it('shows the newest line still being read, then nothing', () => {
    const npcs = [npc('a', 10, 'Old news.'), npc('b', 12, 'Go peddle your jokes somewhere else.', 'Player: They talk about the dock cart.\nSmuggler: …')]
    const s = subtitleModel(npcs, 13)
    expect(s.id).toBe('b')
    expect(s.playerLine).toBe('They talk about the dock cart.')
    expect(s.opacity).toBe(1)
    expect(subtitleModel(npcs, 12 + subtitleSeconds(`${npcs[1].lastDialogue.playerLine} ${npcs[1].lastDialogue.line}`) + 0.01)).toBeNull()
  })

  it('eases in and out instead of popping', () => {
    const npcs = [npc('a', 10, 'Move along.')]
    expect(subtitleModel(npcs, 10.05).opacity).toBeGreaterThan(0)
    expect(subtitleModel(npcs, 10.05).opacity).toBeLessThan(1)
    const end = 10 + subtitleSeconds('Move along.')
    expect(subtitleModel(npcs, end - 0.2).opacity).toBeLessThan(0.5)
    expect(subtitleModel([], 1)).toBeNull()
  })

  it('splits a scripted exchange: the player’s words above, the role tag gone', () => {
    const line = 'Player: Does that receiver still get a signal?\nInformant: On a quiet night it can hear beyond the dunes.'
    expect(splitExchange(line)).toEqual({ playerLine: 'Does that receiver still get a signal?', line: 'On a quiet night it can hear beyond the dunes.' })
    expect(subtitleModel([npc('a', 1, line)], 2).line).toBe('On a quiet night it can hear beyond the dunes.')
    // only the player speaks (a burn): no line of theirs
    expect(splitExchange('Player: It sounds like a sandcrawler with a loose axle.')).toEqual({ playerLine: 'It sounds like a sandcrawler with a loose axle.', line: null })
    // a plain line keeps any colon of its own
    expect(splitExchange('Listen: the wind turned.').line).toBe('Listen: the wind turned.')
  })
})

describe('the Wanted pips', () => {
  it('hide when the garrison has nothing on you', () => {
    expect(wantedModel({ heat: 0, level: 0, bounty: 0 }).visible).toBe(false)
  })

  it('light one pip a tier and pulse only for a while after the response goes up', () => {
    const memory = createWantedMemory()
    const a = wantedModel({ heat: 40, level: 2, bounty: 120 }, memory, 50)
    expect(a.pips).toEqual([true, true, false, false, false])
    expect(a.escalating).toBe(true)
    expect(a.bounty).toBe(120)
    expect(wantedModel({ heat: 40, level: 2, bounty: 120 }, memory, 50 + ESCALATION_SECONDS + 0.1).escalating).toBe(false)
    expect(wantedModel({ heat: 30, level: 1, bounty: 120 }, memory, 60).escalating).toBe(false)
    expect(wantedModel({ heat: 80, level: 4, bounty: 400 }, memory, 61).escalating).toBe(true)
  })
})

describe('the witness eye', () => {
  it('fills from white through amber to crimson as a witness goes to the garrison', () => {
    const order = [witnessFill('investigating_white', 0), witnessFill('confirmed_red'), witnessFill('sprinting_to_report', 2), witnessFill('radioing_garrison', 3.2)]
    for (let i = 1; i < order.length; i++) expect(order[i]).toBeGreaterThan(order[i - 1])
    expect(witnessFill('none')).toBe(0)
    expect(witnessFill('intercepted')).toBe(0)
    expect(witnessTone(0)).toBe('rgb(244, 238, 226)')
    expect(witnessTone(0.5)).toBe('rgb(232, 160, 58)')
    expect(witnessTone(1)).toBe('rgb(196, 38, 40)')
  })

  it('floats over the witness’s head and nowhere else', () => {
    const marks = witnessMarks([
      { id: 'w', position: [1, 2, 3], witnessState: 'sprinting_to_report', witnessSeconds: 1 },
      { id: 'calm', position: [0, 0, 0], witnessState: 'none' },
    ])
    expect(marks).toHaveLength(1)
    expect(marks[0].at[1]).toBeGreaterThan(2 + 1.8)
  })
})

describe('the rage, felt and not lit', () => {
  const raging = { isEnraged: true, adrenaline: 95, enrageTactic: 'melee_tackle' }

  it('hunches and heaves an enraged body and leaves a calm one alone', () => {
    expect(enragePosture({ isEnraged: false, adrenaline: 99 })).toEqual({ hunch: 0, scale: 1, lean: 0 })
    const a = enragePosture(raging, 0), b = enragePosture(raging, 0.15)
    expect(a.hunch).toBeGreaterThan(0.2)
    expect(a.lean).toBeGreaterThan(0)
    expect(Math.max(a.scale, b.scale)).toBeLessThan(1.04)
    expect(a.scale).not.toBe(b.scale)
    expect(rageOf({ isEnraged: true, adrenaline: 60 })).toBe(0)
  })

  it('bursts dust once at onset, closes the view in and shakes it, and growls once', () => {
    const feel = createEnrageFeel()
    const npcs = [{ id: 'g', position: [0, 0, 3], combat: raging }]
    const first = stepEnrageFeel(feel, npcs, [0, 0, 0], 1 / 60, 10)
    expect(first.onsets.map((o) => o.id)).toEqual(['g'])
    expect(first.cue).toBeGreaterThan(0.9)
    expect(first.shake).toBeGreaterThan(0.04)
    let f = first
    for (let i = 0; i < 120; i++) f = stepEnrageFeel(feel, npcs, [0, 0, 0], 1 / 60, 10 + i / 60)
    expect(f.onsets).toEqual([])
    expect(f.cue).toBeNull()
    expect(f.vignette).toBeGreaterThan(0.25)
    expect(f.vignette).toBeLessThanOrEqual(0.34)
    expect(f.shake).toBeLessThan(first.shake)
  })

  it('is felt only nearby, and less motion takes the shake', () => {
    expect(proximity([0, 0, 0], [0, 0, 40])).toBe(0)
    expect(proximity([0, 0, 0], [0, 0, 2])).toBe(1)
    const far = stepEnrageFeel(createEnrageFeel(), [{ id: 'g', position: [0, 0, 50], combat: raging }], [0, 0, 0], 1 / 60, 0)
    expect(far.onsets).toHaveLength(1)
    expect(far.cue).toBeNull()
    expect(far.shake).toBe(0)
    const still = stepEnrageFeel(createEnrageFeel(), [{ id: 'g', position: [0, 0, 2], combat: raging }], [0, 0, 0], 1 / 60, 0, { reduced: true })
    expect(still.shake).toBe(0)
    expect(still.cue).toBeGreaterThan(0)
    expect(shakeOffset(0, 1)).toEqual([0, 0, 0])
    expect(Math.hypot(...shakeOffset(0.05, 1.234))).toBeLessThan(0.1)
  })
})

describe('the HUD against the living director', () => {
  it('locks on at a person’s side, and lights a witness’s eye and the Wanted pips after a crime', () => {
    const dir = createLivingWorldDirector({ seed: 1977 })
    const memory = createHudMemory()
    const snap0 = dir.update(0, 0.016, { position: [500, 0, 500] }, { time: { hour: 10 } })
    expect(hudModel(snap0, memory).lockOn).toBeNull()
    expect(hudModel(snap0, memory).wanted.visible).toBe(false)
    const farmer = snap0.npcs.find((n) => n.archetype === 'moisture_farmer')
    const player = { position: [farmer.position[0], 0, farmer.position[2] + 2], facing: [0, 0, -1], forceReady: true, credits: 300 }
    const near = hudModel(dir.update(0.1, 0.016, player, { time: { hour: 10 } }), memory)
    expect(near.lockOn.id).toBe('moisture_farmer')
    expect(near.lockOn.prompts.map((x) => x.key)).toContain('Q')
    const trooper = snap0.npcs.find((n) => n.id === 'imperial_sandtrooper')
    const at = [trooper.position[0], trooper.position[1], trooper.position[2] + 4]
    expect(dir.commitCrime({ id: 'hud-1', position: at, heat: 95, sound: 'explosive' }, { position: at }).length).toBeGreaterThan(0)
    const seen = hudModel(dir.update(0.2, 0.1, { position: [300, 0, 300] }, { time: { hour: 10 } }), memory)
    expect(seen.witnesses.length).toBeGreaterThan(0)
    let snap
    for (let i = 0; i < 40; i++) snap = dir.update(0.3 + i * 0.25, 0.25, { position: [300, 0, 300] }, { time: { hour: 10 } })
    const after = hudModel(snap, memory)
    expect(after.wanted.visible).toBe(true)
    expect(after.wanted.pips.filter(Boolean).length).toBe(snap.heat.level)
  })
})

describe('the HUD’s look', () => {
  const css = () => readFileSync(join(here, 'hud.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const js = () => readFileSync(join(here, 'hud.js'), 'utf8')

  it('draws no glow, no flat red bar and no opaque black box', () => {
    // a glow is a coloured blur round a shape; a box shadow or filter glow of red is banned outright
    expect(css()).not.toMatch(/box-shadow[^;]*(?:#f00|#ff0000|255,\s*0,\s*0|red)/i)
    expect(css()).not.toMatch(/drop-shadow\([^)]*(?:#f00|#ff0000|red)/i)
    // a black panel: background of black at more than half
    for (const m of css().matchAll(/background(?:-color)?:\s*([^;]+);/g)) {
      expect(m[1]).not.toMatch(/(?:#000\b|#000000|black|rgba\(\s*0,\s*0,\s*0,\s*0?\.[5-9])/i)
    }
    expect(js()).not.toMatch(/health|hp-bar|hpBar/i)
  })

  it('hides a cap row it is not using (a row sets its own display, so [hidden] is said again)', () => {
    expect(css()).toMatch(/\.tat-lock-row\[hidden\][^{]*\{\s*display:\s*none/)
  })

  it('writes less motion once, in its own media query', () => {
    expect(css()).toMatch(/@media \(prefers-reduced-motion: reduce\)/)
  })
})
