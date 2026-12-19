import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { FORBIDDEN_UNFIXED_PATTERNS, resolveFixedAsset } from '../cast/fixedModels.js'
import { TATOOINE_DAY_S } from '../sky/clock.js'
import { DEFAULT_DISTRICT_ANCHORS, getScheduledActivity, getStormReaction, getThermalPhase, ROUTINES, stepDailyRoutine } from './dailyRoutines.js'
import { ARCHETYPES, createConversationState, executeDialogueAction, getAvailablePrompts } from './dialogueTriad.js'
import {
  applyLocationalHit, applyTauntAdrenaline, COMBAT_STANCES, createCombatantState,
  ENRAGE_ARCHETYPES, HIT_ZONES, stepCombatPhysics, triggerMoraleShock,
} from './enragePhysicsCombat.js'
import { createLivingWorldDirector } from './livingWorldDirector.js'
import {
  createHeatState, createNpcProfile, evaluateHeatEscalation, HEAT_TIERS, interceptWitness,
  propagateGossip, recordGrudge, reportCrimeEvent, stepPerception, stepWitness, TEMPERAMENTS,
} from './npcPerceptionMemory.js'

const ALL_ARCHETYPES = [
  'moisture_farmer', 'cantina_smuggler', 'bounty_hunter', 'jawa_trader',
  'tusken_raider', 'imperial_sandtrooper', 'jabba_enforcer', 'rebel_informant',
]

function makeNpc(archetype = 'moisture_farmer', extra = {}) {
  const def = ARCHETYPES[archetype]
  const npc = createNpcProfile({
    id: extra.id ?? archetype,
    archetype,
    faction: def?.faction ?? 'settlers',
    temperament: extra.temperament ?? def?.temperaments[0] ?? 'drifter',
    mindTrickSusceptibility: def?.mindTrickSusceptibility ?? 0.5,
    ...extra,
  })
  npc.conversation = createConversationState()
  npc.combat = createCombatantState({
    archetype,
    temperament: npc.temperament,
    morale: def?.morale ?? 50,
    weapon: def?.weaponId ?? null,
    backupWeapon: def?.backupWeapon ?? null,
    position: npc.position,
    facing: npc.facing,
    ...(extra.combat ?? {}),
  })
  npc.position = npc.combat.position
  return npc
}

describe('dialogue triad across 8 Tatooine archetypes', () => {
  it('defines all 8 canon archetypes with unique premises and rewards', () => {
    expect(Object.keys(ARCHETYPES).sort()).toEqual([...ALL_ARCHETYPES].sort())
    const premises = new Set(ALL_ARCHETYPES.map((k) => ARCHETYPES[k].premise))
    expect(premises.size).toBe(8)
    for (const k of ALL_ARCHETYPES) {
      expect(ARCHETYPES[k].greetings).toHaveLength(2)
      expect(ARCHETYPES[k].burn.length).toBeGreaterThan(10)
      expect(ARCHETYPES[k].reward.line.length).toBeGreaterThan(10)
    }
  })

  it('remaps prompts dynamically for calm, annoyed, drawn weapon, enraged, and witness states', () => {
    const npc = makeNpc('cantina_smuggler')
    expect(getAvailablePrompts(npc, { credits: 200 }).map((p) => p.action)).toEqual(['greet', 'antagonize', 'trade'])
    npc.mood = 'annoyed'
    expect(getAvailablePrompts(npc, { credits: 200 }).map((p) => p.action)).toEqual(['defuse', 'antagonize', 'bribe'])
    const drawn = getAvailablePrompts(npc, { weaponDrawn: true, forceReady: true })
    expect(drawn.map((p) => p.label)).toEqual(['Holster & Defuse', 'Intimidate', 'Jedi Mind Trick'])
    npc.mood = 'enraged'
    expect(getAvailablePrompts(npc, { forceReady: true }).map((p) => p.action)).toEqual(['antagonize'])
    npc.mood = 'witness_sprinting'
    expect(getAvailablePrompts(npc, { credits: 300, weaponDrawn: true, forceReady: true }).map((p) => p.action))
      .toEqual(['bribe', 'intimidate', 'jedi_mind_trick'])
  })

  it('unlocks lore, rumors, jobs, or discounts on Greet -> Greet -> Greet', () => {
    for (const key of ALL_ARCHETYPES) {
      const npc = makeNpc(key)
      const r1 = executeDialogueAction(npc, 'greet', {}, { tSeconds: 1 })
      const r2 = executeDialogueAction(npc, 'greet', {}, { tSeconds: 4 })
      const r3 = executeDialogueAction(npc, 'greet', {}, { tSeconds: 8 })
      expect(r1.success && r2.success && r3.success).toBe(true)
      expect(r3.effect).toBe('rapport_reward')
      expect(r3.reward).toEqual(ARCHETYPES[key].reward)
    }
  })

  it('triggers Rockstar Greet -> Greet -> Antagonize bait-and-burn with 1.75x anger and grudge', () => {
    const npc = makeNpc('imperial_sandtrooper', { temperament: 'cold' })
    executeDialogueAction(npc, 'Greet', {}, { tSeconds: 10 })
    executeDialogueAction(npc, 'Greet', {}, { tSeconds: 14 })
    const burn = executeDialogueAction(npc, 'Antagonize', {}, { tSeconds: 18 })
    expect(burn.success).toBe(true)
    expect(burn.combo).toBe('bait_and_burn')
    expect(burn.playerLine).toBe(ARCHETYPES.imperial_sandtrooper.burn)
    expect(burn.angerMultiplier).toBe(1.75)
    expect(burn.angerDelta).toBeCloseTo(0.35 * 1.75)
    expect(npc.memoryRecord.grudgeScore).toBeGreaterThanOrEqual(20)
  })

  it('does not trigger bait-and-burn after the 30 s encounter window expires', () => {
    const npc = makeNpc('moisture_farmer')
    executeDialogueAction(npc, 'greet', {}, { tSeconds: 0 })
    executeDialogueAction(npc, 'greet', {}, { tSeconds: 5 })
    const late = executeDialogueAction(npc, 'antagonize', {}, { tSeconds: 40 })
    expect(late.combo).toBeUndefined()
    expect(late.angerMultiplier).toBe(1)
  })

  it('escalates Antagonize -> Antagonize to shove or draw and flags npcStrikesFirst on shove', () => {
    const npc = makeNpc('moisture_farmer', { temperament: 'hothead' })
    const a1 = executeDialogueAction(npc, 'antagonize', {}, { tSeconds: 1 })
    expect(a1.effect).toBe('verbal_warning')
    const a2 = executeDialogueAction(npc, 'antagonize', {}, { tSeconds: 3 })
    expect(a2.effect).toBe('shove')
    expect(a2.npcStrikesFirst).toBe(true)
    expect(npc.mood).toBe('hostile')
  })

  it('requires holstering before Defuse succeeds and lowers anger afterward', () => {
    const npc = makeNpc('cantina_smuggler', { temperament: 'drifter' })
    executeDialogueAction(npc, 'antagonize', {}, { tSeconds: 1 })
    const fail = executeDialogueAction(npc, 'defuse', { weaponDrawn: true }, { tSeconds: 3 })
    expect(fail.success).toBe(false)
    expect(fail.effect).toBe('holster_required')
    const ok = executeDialogueAction(npc, 'defuse', { weaponDrawn: false }, { tSeconds: 5 })
    expect(ok.success).toBe(true)
    expect(ok.effect).toBe('deescalated')
    expect(npc.mood).toBe('calm')
  })

  it('applies Jedi Mind Trick susceptibility (Sandtrooper high, Bounty Hunter low, ENRAGE & Vader immune)', () => {
    const trooper = makeNpc('imperial_sandtrooper')
    const ok = executeDialogueAction(trooper, 'jedi_mind_trick', { forceReady: true }, { roll: 0.5 })
    expect(ok.success).toBe(true)
    expect(ok.line).toMatch(/droids/i)

    const hunter = makeNpc('bounty_hunter')
    const resisted = executeDialogueAction(hunter, 'jedi_mind_trick', { forceReady: true }, { roll: 0.5 })
    expect(resisted.success).toBe(false)

    const enraged = makeNpc('tusken_raider', { combat: { adrenaline: 85 } })
    expect(executeDialogueAction(enraged, 'mind_trick', { forceReady: true }, { roll: 0 }).success).toBe(false)

    expect(executeDialogueAction(trooper, 'jedi_mind_trick', { forceReady: true, heat: 95 }, { roll: 0 }).success).toBe(false)
  })

  it('applies KCD2 presentation commentary, trade discounts, grime penalties, and intimidation bonuses', () => {
    const jawa = makeNpc('jawa_trader')
    executeDialogueAction(jawa, 'greet', {}, { tSeconds: 1 })
    executeDialogueAction(jawa, 'greet', {}, { tSeconds: 2 })
    executeDialogueAction(jawa, 'greet', {}, { tSeconds: 3 })
    const clean = executeDialogueAction(jawa, 'trade', { credits: 200, bloodOrGrime: 0 }, { tSeconds: 4 })
    const dirty = executeDialogueAction(jawa, 'trade', { credits: 200, bloodOrGrime: 0.9, recentShootoutScorch: true, isMasked: true }, { tSeconds: 5 })
    expect(clean.success && dirty.success).toBe(true)
    expect(dirty.creditsSpent).toBeGreaterThan(clean.creditsSpent)
    expect(dirty.commentary.map((c) => c.type)).toEqual(expect.arrayContaining(['blood_or_grime', 'shootout_scorch', 'mask']))

    const farmer = makeNpc('moisture_farmer', { temperament: 'coward' })
    expect(executeDialogueAction(farmer, 'intimidate', { bloodOrGrime: 0 }, { roll: 0.5 }).success).toBe(false)
    expect(executeDialogueAction(farmer, 'intimidate', { bloodOrGrime: 0.8, weaponDrawn: true }, { roll: 0.5 }).success).toBe(true)
  })
})

describe('perception, spatial social physics, nemesis grudges, and witness/heat escalation', () => {
  it('reduces focal and peripheral vision in haboobs and darkness', () => {
    const npc = makeNpc('imperial_sandtrooper', { position: [0, 0, 0], facing: [0, 0, 1] })
    const player = { position: [0, 0, 26], facing: [0, 0, -1] }
    expect(stepPerception(npc, player, 0.1, { haboobIntensity: 0 }).canSeePlayer).toBe(true)
    expect(stepPerception(npc, player, 0.1, { haboobIntensity: 1 }).canSeePlayer).toBe(false)
    const periph = { position: [10, 0, 4], isMoving: true }
    expect(stepPerception(npc, periph, 0.1, {}).sector).toBe('peripheral')
    expect(stepPerception(npc, { position: [10, 0, 4], isMoving: false }, 0.1, {}).sector).toBeNull()
  })

  it('escalates stare-duration irritation from cautious -> verbal challenge -> hostile/flee', () => {
    const npc = makeNpc('bounty_hunter', { position: [0, 0, 0], facing: [0, 0, 1] })
    const staring = { position: [0, 0, 5], facing: [0, 0, -1] }
    stepPerception(npc, staring, 2.3, { tSeconds: 10 })
    expect(npc.mood).toBe('cautious')
    stepPerception(npc, staring, 2.0, { tSeconds: 12 })
    expect(npc.mood).toBe('annoyed')
    expect(npc.perception.reaction).toBe('verbal_challenge')
    stepPerception(npc, staring, 3.0, { tSeconds: 15 })
    expect(npc.mood).toBe('hostile')
  })

  it('tracks concentric personal-space rings and triggers intrusion shove on hotheads', () => {
    const hot = makeNpc('jabba_enforcer', { temperament: 'hothead', position: [0, 0, 0], facing: [0, 0, 1] })
    expect(stepPerception(hot, { position: [0, 0, 3] }, 0.1).zone).toBe('social')
    expect(stepPerception(hot, { position: [0, 0, 1.8] }, 0.1).zone).toBe('discomfort')
    stepPerception(hot, { position: [0, 0, 0.9] }, 1.6)
    expect(hot.perception.zone).toBe('intrusion')
    expect(hot.perception.reaction).toBe('shove')
  })

  it('reacts to drawn blasters and ignited lightsabers (Priority Jedi Sighting on Sandtrooper)', () => {
    const trooper = makeNpc('imperial_sandtrooper', { position: [0, 0, 0], facing: [0, 0, 1] })
    stepPerception(trooper, { position: [0, 0, 6], lightsaberIgnited: true }, 0.1)
    expect(trooper.perception.reaction).toBe('priority_jedi_sighting')
    const farmer = makeNpc('moisture_farmer', { temperament: 'coward', position: [0, 0, 0], facing: [0, 0, 1] })
    stepPerception(farmer, { position: [0, 0, 6], weaponDrawn: true }, 0.1)
    expect(farmer.mood).toBe('cautious')
  })

  it('blocks personal grudges when masked, pierces mask at <= 6.5 m for Sandtroopers, and climbs grudge ladder', () => {
    expect(TEMPERAMENTS).toHaveLength(7)
    const farmer = makeNpc('moisture_farmer', { position: [0, 0, 0], facing: [0, 0, 1] })
    recordGrudge(farmer, 30, { isMasked: true })
    expect(farmer.memoryRecord.grudgeScore).toBe(0)
    expect(stepPerception(farmer, { position: [0, 0, 4], isMasked: true }, 0.1).recognizedPlayer).toBe(false)

    const trooper = makeNpc('imperial_sandtrooper', { position: [0, 0, 0], facing: [0, 0, 1] })
    expect(stepPerception(trooper, { position: [0, 0, 8], isMasked: true }, 0.1).recognizedPlayer).toBe(false)
    expect(stepPerception(trooper, { position: [0, 0, 5], isMasked: true }, 0.1).recognizedPlayer).toBe(true)

    recordGrudge(farmer, 25, {}, { injury: 'limp_left' })
    expect(farmer.memoryRecord.grudgeStage).toBe('resentful')
    recordGrudge(farmer, 25, {})
    expect(farmer.memoryRecord.grudgeStage).toBe('vengeful')
    recordGrudge(farmer, 30, {})
    expect(farmer.memoryRecord.grudgeStage).toBe('murderous_nemesis')
    expect(farmer.memoryRecord.scarsAndInjuries).toContain('limp_left')
    // Nemesis cannot be soothed with low honor
    recordGrudge(farmer, -20, { honor: 10 })
    expect(farmer.memoryRecord.grudgeStage).toBe('murderous_nemesis')
  })

  it('requires sight for circumstantial crime deduction from recent trespassing', () => {
    const npc = makeNpc('moisture_farmer', { position: [0, 0, 0], facing: [0, 0, 1] })
    stepPerception(npc, { id: 'p1', position: [0, 0, 5], isTrespassing: true }, 0.1, { tSeconds: 10 })
    // Out of sight (behind NPC) should NOT deduce
    reportCrimeEvent(npc, { id: 'c-far', position: [0, 0, -20], evidenceDiscovered: true }, { id: 'p1' }, { tSeconds: 20 })
    expect(npc.witness.state).toBe('none')
    // In sight within 45 s should deduce suspect
    reportCrimeEvent(npc, { id: 'c-near', position: [0, 0, 8], evidenceDiscovered: true }, { id: 'p1' }, { tSeconds: 25 })
    expect(npc.witness.state).toBe('investigating_white')
    expect(npc.witness.evidence).toBe('circumstantial')
    expect(npc.witness.suspect).toBe('p1')
  })

  it('supports witness interception via intimidate, bribe, and jedi_mind_trick before heat climbs', () => {
    for (const [method, opts, archetype, temp] of [
      ['intimidate', { weaponDrawn: true, position: [0, 0, 3] }, 'moisture_farmer', 'coward'],
      ['bribe', { credits: 200, position: [0, 0, 3] }, 'cantina_smuggler', 'greedy'],
      ['jedi_mind_trick', { forceReady: true, roll: 0.2, position: [0, 0, 3] }, 'imperial_sandtrooper', 'loyal'],
    ]) {
      const npc = makeNpc(archetype, { temperament: temp, position: [0, 0, 0], facing: [0, 0, 1] })
      const heat = createHeatState(0)
      reportCrimeEvent(npc, { id: `c-${method}`, position: [0, 0, 6], heat: 25 }, { position: [0, 0, 6] }, { tSeconds: 1 })
      stepWitness(npc, heat, 0.1, { reportPosts: [[0, 0, 40]], tSeconds: 1.1 })
      const res = interceptWitness(npc, method, opts)
      expect(res.success, method).toBe(true)
      expect(npc.witness.state).toBe('intercepted')
      stepWitness(npc, heat, 5, { reportPosts: [[0, 0, 40]], tSeconds: 6 })
      expect(heat.heat).toBe(0)
    }
  })

  it('sprints witness to patrol post, radios for troopers, and diffuses gossip with distance decay', () => {
    const heat = createHeatState(0)
    const witness = makeNpc('moisture_farmer', { id: 'w1', position: [0, 0, 0], facing: [0, 0, 1] })
    const near = makeNpc('moisture_farmer', { id: 'n1', position: [15, 0, 0] })
    const far = makeNpc('moisture_farmer', { id: 'n2', position: [120, 0, 0] })
    reportCrimeEvent(witness, { id: 'c1', position: [0, 0, 5], heat: 22 }, { position: [0, 0, 5] }, { tSeconds: 0 })
    stepWitness(witness, heat, 0.1, { reportPosts: [[0, 0, 10]], tSeconds: 0.1 })
    expect(witness.witness.state).toBe('sprinting_to_report')
    for (let i = 0; i < 10; i++) stepWitness(witness, heat, 0.5, { reportPosts: [[0, 0, 10]], tSeconds: 0.6 + i * 0.5 })
    expect(witness.witness.state).toBe('reported')
    expect(heat.heat).toBe(22)
    const heard = propagateGossip([witness, near, far], witness)
    expect(heard).toEqual(['n1'])
    expect(near.gossip.suspicion).toBeGreaterThan(0)
  })

  it('evaluates all 5 Imperial/Hutt Heat Tiers bound strictly to fixedModels.js up to BF2 Darth Vader', () => {
    expect(HEAT_TIERS).toHaveLength(5)
    expect(evaluateHeatEscalation({ heat: 5 }).level).toBe(0)
    expect(evaluateHeatEscalation({ heat: 20 }).response).toMatch(/Viper Probe Droid/)
    const t2 = evaluateHeatEscalation({ heat: 40 })
    expect(t2.level).toBe(2)
    expect(t2.maskPierceRange).toBe(6.5)
    const t3 = evaluateHeatEscalation({ heat: 60 })
    expect(t3.level).toBe(3)
    expect(t3.crossBounty).toBe(true)
    const t4 = evaluateHeatEscalation({ heat: 80 })
    expect(t4.level).toBe(4)
    expect(t4.lockdown).toBe(true)
    expect(t4.units.find((u) => u.role === 'at_st').asset.url).toBe(resolveFixedAsset('at_st').url)
    const t5 = evaluateHeatEscalation({ heat: 95 })
    expect(t5.level).toBe(5)
    expect(t5.units[0].asset.url).toBe(resolveFixedAsset('darth_vader').url)
  })
})

describe('enRAGE / Euphoria / PDO locational combat physics', () => {
  it('disarms right arm/hand, simulates bouncing dropped blaster, and triggers scramble pickup for Sandtrooper', () => {
    expect(HIT_ZONES.length).toBeGreaterThanOrEqual(11)
    expect(COMBAT_STANCES.length).toBeGreaterThanOrEqual(13)
    // Morale 60 matches dialogueTriad imperial_sandtrooper; after -25 disarm = 35 -> must scramble_pickup!
    const trooper = createCombatantState({ archetype: 'imperial_sandtrooper', temperament: 'loyal', morale: 60, weapon: 'dlt19_trooper' })
    applyLocationalHit(trooper, { zone: 'arm_right', damage: 15, impulseVec: [12, 2, 0] })
    expect(trooper.weapon).toBeNull()
    expect(trooper.droppedWeapon).toBeTruthy()
    expect(trooper.stance).toBe('scramble_pickup')
    for (let i = 0; i < 60; i++) stepCombatPhysics(trooper, 0.05, { groundHeight: () => 0 })
    expect(trooper.weapon).toBe('dlt19_trooper')
    expect(trooper.droppedWeapon).toBeNull()
  })

  it('draws backup vibroblade/gaffi on disarm for proud/enrage archetypes and surrenders for cowards', () => {
    const enforcer = createCombatantState({ archetype: 'jabba_enforcer', temperament: 'hothead', weapon: 'ee3_boba', backupWeapon: 'vibroblade' })
    applyLocationalHit(enforcer, { zone: 'hand_right', damage: 10, impulseVec: [12, 1, 0] })
    expect(enforcer.weapon).toBe('vibroblade')
    expect(enforcer.stance).toBe('melee_charge')

    const grunt = createCombatantState({ archetype: 'jawa_trader', temperament: 'coward', morale: 25, weapon: 'dl44_han' })
    applyLocationalHit(grunt, { zone: 'arm_right', damage: 10, impulseVec: [12, 1, 0], cornered: true })
    expect(grunt.stance).toBe('hands_up_surrender')
  })

  it('causes knee-buckle stagger, 45% asymmetric limp, and severe kneeling_fire on leg hits', () => {
    const npc = createCombatantState({ archetype: 'imperial_sandtrooper' })
    applyLocationalHit(npc, { zone: 'leg_left', damage: 45, impulseVec: [6, 0, 0] })
    expect(npc.stance).toBe('knee_buckle')
    stepCombatPhysics(npc, 0.6)
    expect(npc.stance).toBe('limping')
    expect(npc.speedMultiplier).toBeCloseTo(0.45)
    expect(npc.strideBias).not.toBe(0)
    expect(npc.hipTilt).not.toBe(0)
    applyLocationalHit(npc, { zone: 'knee', side: 'left', damage: 35, impulseVec: [6, 0, 0] })
    stepCombatPhysics(npc, 0.6)
    expect(npc.stance).toBe('kneeling_fire')
    expect(npc.speedMultiplier).toBe(0)
  })

  it('computes torso/shoulder torque yawSpin, downhill slope tumble (>= 14 deg), and wound-clutching', () => {
    const npc = createCombatantState({ archetype: 'cantina_smuggler', facing: [0, 0, 1] })
    applyLocationalHit(npc, { zone: 'shoulder_right', damage: 50, impulseVec: [0, 0, -10], groundSlopeDeg: 20, downhillDir: [0, 0, -1] })
    expect(npc.stance).toBe('downhill_tumble')
    expect(npc.catchFall).toBe(true)
    expect(npc.yawSpin).not.toBe(0)
    expect(npc.woundClutchWeight).toBeCloseTo(0.85)
    expect(npc.woundTargetSocket).toBe('shoulder_wound')
  })

  it('completes physical fall before entering incapacitated_writhe (W.E.R.O. -> PDO handoff)', () => {
    const npc = createCombatantState({ archetype: 'cantina_smuggler', health: 50 })
    applyLocationalHit(npc, { zone: 'arterial', damage: 20, impulseVec: [8, 0, 0] })
    expect(npc.incapacitationPending).toBe(true)
    expect(npc.incapacitated).toBe(false)
    expect(npc.stance).toBe('stagger')
    stepCombatPhysics(npc, 0.4)
    expect(npc.incapacitated).toBe(false)
    stepCombatPhysics(npc, 0.6)
    expect(npc.incapacitated).toBe(true)
    expect(npc.stance).toBe('incapacitated_writhe')
    expect(npc.writheTimer).toBeGreaterThan(15)
  })

  it('triggers Adrenaline ENRAGE on tough archetypes (incl. Purge/BX/Gamorrean/Tusken) vs Morale Collapse on grunts', () => {
    expect(ENRAGE_ARCHETYPES).toEqual(expect.arrayContaining(['gamorrean', 'wookiee', 'tusken_raider', 'bx_commando', 'purge_trooper', 'bounty_hunter']))
    const brute = createCombatantState({ archetype: 'gamorrean' })
    applyLocationalHit(brute, { zone: 'leg_left', damage: 40, impulseVec: [4, 0, 0] })
    applyTauntAdrenaline(brute, 60)
    expect(brute.isEnraged).toBe(true)
    expect(brute.painSuppressed).toBe(true)
    expect(brute.aggressionMultiplier).toBe(1.4)
    expect(brute.attackCadenceMultiplier).toBe(1.35)
    expect(brute.immuneToSurrender && brute.immuneToMindTrick && brute.immuneToDefuse).toBe(true)
    expect(brute.bark).toBeTruthy()
    expect(brute.speedMultiplier).toBeCloseTo(1 - 0.55 / 2)

    const b1 = createCombatantState({ archetype: 'b1_droid', weapon: 'dl44_han' })
    triggerMoraleShock(b1, 'lightsaber_deflection', { weaponAimed: true })
    expect(b1.stance).toBe('panicked_cover')
    stepCombatPhysics(b1, 0.7)
    expect(b1.stance).toBe('hands_up_surrender')
    expect(b1.weapon).toBeNull()
  })
})

describe('23-hour binary-sun daily routines & living world director', () => {
  it('classifies all 4 thermal phases on the 23-hour Tatooine clock plus haboob shelter override', () => {
    expect(TATOOINE_DAY_S).toBe(23 * 3600)
    expect(getThermalPhase(6)).toBe('twin_dawn')
    expect(getThermalPhase(12)).toBe('scorching_twin_noon')
    expect(getThermalPhase(17.5)).toBe('golden_twin_dusk')
    expect(getThermalPhase(21.5)).toBe('cold_desert_night')
    expect(getThermalPhase(12, { haboobIntensity: 0.8 })).toBe('haboob_shelter')
    expect(Object.keys(ROUTINES)).toHaveLength(8)
    expect(Object.keys(DEFAULT_DISTRICT_ANCHORS).length).toBeGreaterThanOrEqual(16)
  })

  it('sends civilians to shelter in a haboob while keeping troopers, Tuskens, and bounty hunters outdoors', () => {
    const farmer = getScheduledActivity('moisture_farmer', 12, { haboobIntensity: 0.9 })
    expect(farmer.activity).toBe('weather_shelter')
    const trooper = getScheduledActivity('imperial_sandtrooper', 12, { haboobIntensity: 0.9 })
    expect(trooper.activity).not.toBe('weather_shelter')
    const npc = makeNpc('moisture_farmer', { position: [0, 0, 0] })
    stepDailyRoutine(npc, 0, 2, { clock: { hour: 6 }, speed: 2 })
    expect(Math.hypot(npc.position[0], npc.position[2])).toBeGreaterThan(3)
  })

  it('runs the unified LivingWorldDirector across focus, dialogue, crimes, combat, and Vader heat tier', () => {
    const dir = createLivingWorldDirector({ seed: 1977 })
    const snap0 = dir.update(0, 0.016, { position: [0, 0, 0] }, { time: { hour: 10 } })
    expect(snap0.npcs).toHaveLength(8)
    const farmer = snap0.npcs.find((n) => n.archetype === 'moisture_farmer')
    const player = { position: [farmer.position[0], farmer.position[1], farmer.position[2] + 2], facing: [0, 0, -1], forceReady: true, credits: 300 }
    const focused = dir.focusNearestNpc(player)
    expect(focused.id).toBe('moisture_farmer')
    expect(focused.prompts.length).toBeGreaterThan(0)
    dir.interact('moisture_farmer', 'greet', player)
    dir.interact('moisture_farmer', 'greet', player)
    const burn = dir.interact('moisture_farmer', 'antagonize', player)
    expect(burn.combo).toBe('bait_and_burn')
    const snap1 = dir.getHudSnapshot()
    expect(snap1.focused.id).toBe('moisture_farmer')
    expect(snap1.npcs.find((n) => n.id === 'moisture_farmer').lastDialogue.combo).toBe('bait_and_burn')

    // Ground height snapping & hit propagation
    const hit = dir.hitNpc('jabba_enforcer', { zone: 'leg_left', damage: 45, impulseVec: [8, 0, 0], playerState: player })
    expect(hit.combat.stance).toBe('knee_buckle')
    const snap2 = dir.update(1, 0.1, player, { time: { hour: 10 }, groundHeight: () => 12.5 })
    expect(snap2.npcs.find((n) => n.id === 'moisture_farmer').position[1]).toBe(12.5)
  })

  it('deploys imperial-faction enforcement waves and keeps all AI files clean and under 580 lines', () => {
    const dir = createLivingWorldDirector({ seed: 77 })
    const snap = dir.update(0, 0.016, { position: [0, 0, 0] }, { time: { hour: 10 } })
    const trooper = snap.npcs.find((n) => n.id === 'imperial_sandtrooper')
    const pos = [trooper.position[0], trooper.position[1], trooper.position[2] + 4]
    const witnesses = dir.commitCrime({ id: 'raid-1', position: pos, heat: 95, sound: 'explosive' }, { position: pos })
    expect(witnesses.length).toBeGreaterThan(0)
    for (let i = 0; i < 40; i++) dir.update(i * 0.25, 0.25, { position: [200, 0, 200] }, { time: { hour: 10 } })
    const after = dir.getHudSnapshot()
    expect(after.heat.level).toBe(5)
    expect(after.npcs.some((n) => n.enforcementRole === 'darth_vader' && n.faction === 'imperial')).toBe(true)

    const dirPath = dirname(fileURLToPath(import.meta.url))
    const banned = new RegExp(['Shader' + 'Material', 'onBefore' + 'Compile', 'requestAnimation' + 'Frame'].join('|'))
    for (const file of readdirSync(dirPath)) {
      const code = readFileSync(join(dirPath, file), 'utf8')
      expect(code, file).not.toMatch(banned)
      if (!file.endsWith('.test.js')) {
        for (const re of FORBIDDEN_UNFIXED_PATTERNS) expect(code, `${file} ${re}`).not.toMatch(re)
      }
      expect(code.split('\n').length, file).toBeLessThan(580)
    }
  })

  it.each(ALL_ARCHETYPES)('resolves valid 4-phase daily schedule and unique bait-and-burn for %s', (arch) => {
    for (const h of [6, 12, 17, 22]) {
      const act = getScheduledActivity(arch, h)
      expect(act.activity).toBeTruthy()
      expect(act.destination).toHaveLength(3)
    }
    const npc = makeNpc(arch, { temperament: 'cold' })
    executeDialogueAction(npc, 'greet', {}, { tSeconds: 0 })
    executeDialogueAction(npc, 'greet', {}, { tSeconds: 2 })
    expect(executeDialogueAction(npc, 'antagonize', {}, { tSeconds: 4 }).combo).toBe('bait_and_burn')
  })

  it.each(['gamorrean', 'wookiee', 'trandoshan', 'tusken_raider', 'bx_commando', 'purge_trooper', 'death_trooper', 'bounty_hunter', 'jabba_enforcer'])(
    'enrages %s once adrenaline reaches 70 with a valid tactic and bark',
    (arch) => {
      const c = createCombatantState({ archetype: arch })
      applyTauntAdrenaline(c, 75)
      expect(c.isEnraged).toBe(true)
      expect(['rush_flank', 'melee_tackle', 'thermal_detonator_flush']).toContain(c.enrageTactic)
      expect(c.bark.length).toBeGreaterThan(3)
    },
  )

  it('routes low-morale units into flee_rout when escape is open and handles force_choke shock', () => {
    const farmer = createCombatantState({ archetype: 'moisture_farmer', morale: 40, position: [0, 0, 0], facing: [0, 0, 1] })
    triggerMoraleShock(farmer, 'force_choke', { escapeOpen: true, threatPosition: [0, 0, 5] })
    stepCombatPhysics(farmer, 1.0)
    expect(farmer.stance).toBe('flee_rout')
    expect(farmer.position[2]).toBeLessThan(0)
  })

  it('suppresses light stagger when enraged and allows Nemesis scar commentary on unmasked re-encounter', () => {
    const brute = createCombatantState({ archetype: 'wookiee', adrenaline: 80 })
    applyLocationalHit(brute, { zone: 'torso', damage: 5, impulseVec: [3.5, 0, 0] })
    expect(brute.reaction).toBeNull()
    const survivor = makeNpc('cantina_smuggler', { memoryRecord: { grudgeScore: 50, scarsAndInjuries: ['limp_left'] } })
    const res = executeDialogueAction(survivor, 'greet', {}, { tSeconds: 1 })
    expect(res.commentary.some((c) => c.type === 'nemesis_scar')).toBe(true)
  })

  it('ignores lawful and npcStrikesFirst crimes and supports witness radio interception window', () => {
    const dir = createLivingWorldDirector({ seed: 99 })
    const snap = dir.update(0, 0.016, { position: [0, 0, 0] }, { time: { hour: 6 } })
    const t = snap.npcs.find((n) => n.id === 'imperial_sandtrooper')
    expect(dir.commitCrime({ position: t.position, lawful: true }, { position: t.position })).toEqual([])
    expect(dir.commitCrime({ position: t.position, npcStrikesFirst: true }, { position: t.position })).toEqual([])
    const heat = createHeatState(0)
    const cop = makeNpc('imperial_sandtrooper', { position: [0, 0, 0], facing: [0, 0, 1] })
    reportCrimeEvent(cop, { id: 'r1', position: [0, 0, 5], heat: 40 }, { position: [0, 0, 5] }, { tSeconds: 0 })
    stepWitness(cop, heat, 0.1, { tSeconds: 0.1 })
    expect(cop.witness.state).toBe('radioing_garrison')
    stepWitness(cop, heat, 2.0, { tSeconds: 2.1 })
    expect(heat.heat).toBe(0)
    stepWitness(cop, heat, 1.5, { tSeconds: 3.6 })
    expect(heat.heat).toBe(40)
  })

  it('computes storm-aware shelter/braced reactions and binds tusken_raider fixed asset', () => {
    expect(ARCHETYPES.tusken_raider.assetId).toBe('tusken_raider')
    const civ = getStormReaction('moisture_farmer', { haboobIntensity: 0.85, windSpeed: 16 })
    expect(civ).toMatchObject({ reacting: true, seeksShelter: true, posture: 'hunched_shelter_run' })
    const trooper = getStormReaction('imperial_sandtrooper', { haboobIntensity: 0.85, windSpeed: 16 })
    expect(trooper).toMatchObject({ reacting: true, seeksShelter: false, posture: 'braced_wind_stance' })
    const tusken = getStormReaction('tusken_raider', { haboobIntensity: 0.85, windSpeed: 16 })
    expect(tusken.posture).toBe('braced_wind_stance')
    const dir = createLivingWorldDirector({ seed: 42 })
    const snap = dir.update(0, 0.1, { position: [0, 0, 0] }, { time: { hour: 12 }, haboobIntensity: 0.9, windSpeed: 18 })
    expect(snap.npcs.find((n) => n.id === 'moisture_farmer').stormReaction.posture).toBe('hunched_shelter_run')
    expect(snap.npcs.find((n) => n.id === 'tusken_raider').asset?.id).toBe('tusken_raider')
  })
})
