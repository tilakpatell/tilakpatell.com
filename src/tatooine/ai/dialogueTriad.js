import { applyTauntAdrenaline } from './enragePhysicsCombat.js'
import { clamp, interceptWitness, recordGrudge, weaponState, witnessBribeCost } from './npcPerceptionMemory.js'

function archetype(data) {
  return Object.freeze({
    ...data,
    temperaments: Object.freeze(data.temperaments),
    greetings: Object.freeze(data.greetings),
    reward: Object.freeze(data.reward),
  })
}

export const ARCHETYPES = Object.freeze({
  moisture_farmer: archetype({
    label: 'Moisture Farmer', faction: 'settlers', assetId: 'luke_skywalker',
    temperaments: ['loyal', 'coward', 'drifter'], mindTrickSusceptibility: 0.88, morale: 25,
    weaponId: null, tradePrice: 30, goods: 'condensate', premise: 'vaporator',
    greetings: [
      'Player: Is that your vaporator singing by the road?\nFarmer: My oldest one. Knows when the wind turns.',
      'Player: You must have a good ear to tune it.\nFarmer: Three harvests to learn that note.',
    ],
    burn: 'Player: Three harvests and it still sounds like a sandcrawler with a loose axle.',
    reward: { type: 'lore', id: 'settler_water_markers', line: 'Those three stones mark a shared water tap. Leave the flat stone facing up if you empty it.' },
  }),
  cantina_smuggler: archetype({
    label: 'Cantina Smuggler', faction: 'independents', assetId: 'han_solo',
    temperaments: ['cold', 'greedy', 'drifter'], mindTrickSusceptibility: 0.55, morale: 42,
    weaponId: 'dl44_han', tradePrice: 85, goods: 'cargo_manifest', premise: 'bay_94_run',
    greetings: [
      'Player: Hear you cleared Bay 94 under a customs lamp.\nSmuggler: A clean run with half a thruster.',
      'Player: That takes a steady hand.\nSmuggler: The deck crew still talks about it.',
    ],
    burn: 'Player: They talk about the dock cart you clipped. It had a steadier hand than you.',
    reward: { type: 'rumor', id: 'bay_94_false_manifest', line: 'A freighter in Bay 94 is listed as empty. The porters are charging double to unload it.' },
  }),
  bounty_hunter: archetype({
    label: 'Bounty Hunter', faction: 'guild', assetId: 'boba_fett',
    temperaments: ['cold', 'proud', 'hothead'], mindTrickSusceptibility: 0.12, morale: 78,
    weaponId: 'ee3_boba', tradePrice: 120, goods: 'guild_tracking_data', premise: 'guild_tally',
    greetings: [
      'Player: Is that a Guild tally etched on your gauntlet?\nHunter: One line for every contract I finished.',
      'Player: That is a lot of lines.\nHunter: Every one paid out.',
    ],
    burn: 'Player: Funny. The clerk at the claims desk has more lines, and she never left town.',
    reward: { type: 'job', id: 'missing_courier', line: 'The Guild has a recovery job. A courier went missing near the old relay. Bring back the dispatch case.' },
  }),
  jawa_trader: archetype({
    label: 'Jawa Trader', faction: 'jawa_clans', assetId: 'jawa',
    temperaments: ['greedy', 'coward'], mindTrickSusceptibility: 0.80, morale: 18,
    weaponId: null, tradePrice: 60, goods: 'refurbished_power_cell', premise: 'power_cell',
    greetings: [
      'Player: Did you rebuild this power cell yourself?\nJawa: [Nods and polishes the contacts.]',
      'Player: You even signed your work.\nJawa: [Points proudly to the scratched initials.]',
    ],
    burn: 'Player: The signature is the one piece I can tell you added.',
    reward: { type: 'discount', id: 'jawa_repeat_customer', percent: 20, line: '[The trader taps the price tag and crosses out a fifth of the price.]' },
  }),
  tusken_raider: archetype({
    label: 'Tusken Raider', faction: 'tuskens', assetId: 'tusken_raider',
    temperaments: ['hothead', 'proud', 'loyal'], mindTrickSusceptibility: 0.25, morale: 85,
    weaponId: null, backupWeapon: 'gaffi_stick', tradePrice: 100, goods: 'ridge_passage', premise: 'ridge_watch',
    greetings: [
      'Player: That ridge gives you a good view of the basin.\nRaider: [Traces the ridge line with a hand.]',
      'Player: Anything that moves out there, you see it first.\nRaider: [Taps the ridge marker in agreement.]',
    ],
    burn: 'Player: Then you must have waved the bantha through while it ate your trail marker.',
    reward: { type: 'lore', id: 'tusken_ridge_water', line: '[The raider marks two boulders in the sand, then traces a safe path around the hidden water cache.]' },
  }),
  imperial_sandtrooper: archetype({
    label: 'Imperial Sandtrooper', faction: 'imperial', assetId: 'sandtrooper',
    temperaments: ['loyal', 'cold', 'proud'], mindTrickSusceptibility: 0.82, morale: 60,
    weaponId: 'dlt19_trooper', tradePrice: 110, goods: 'checkpoint_permit', premise: 'clean_armor',
    greetings: [
      'Player: How do you keep that armor so white out here?\nTrooper: Daily inspection. The captain checks every plate.',
      'Player: Must make your unit easy to spot.\nTrooper: We are meant to be visible.',
    ],
    burn: 'Player: Certainly. Every lookout in Mos Eisley owes your captain a drink.',
    reward: { type: 'rumor', id: 'checkpoint_shift_change', line: 'Use the east lane at dusk. The west gate will be closed while the next watch signs in.' },
  }),
  jabba_enforcer: archetype({
    label: 'Jabba Enforcer', faction: 'hutt_cartel', assetId: 'boba_fett',
    temperaments: ['hothead', 'greedy', 'proud'], mindTrickSusceptibility: 0.20, morale: 72,
    weaponId: 'ee3_boba', backupWeapon: 'vibroblade', tradePrice: 140, goods: 'cartel_safe_conduct', premise: 'palace_ledger',
    greetings: [
      'Player: Jabba put you in charge of that ledger?\nEnforcer: Every gate toll goes through me.',
      'Player: A lot of responsibility for one person.\nEnforcer: I keep the cleanest ledger at the palace.',
    ],
    burn: 'Player: It should be clean. You charge again every time you forget a name.',
    reward: { type: 'job', id: 'lost_palace_toll', line: 'A toll runner abandoned a cashbox at the salt road. Retrieve it before the night watch.' },
  }),
  rebel_informant: archetype({
    label: 'Rebel Informant', faction: 'rebels', assetId: 'obi_wan_kenobi',
    temperaments: ['loyal', 'cold', 'drifter'], mindTrickSusceptibility: 0.45, morale: 58,
    weaponId: null, tradePrice: 65, goods: 'comlink_codes', premise: 'encrypted_receiver',
    greetings: [
      'Player: Does that receiver still get a signal?\nInformant: On a quiet night it can hear beyond the dunes.',
      'Player: Amazing what you can pick up with just a wire.\nInformant: A good operator helps.',
    ],
    burn: 'Player: Could the good operator tune out the racket your set makes in the next booth?',
    reward: { type: 'intel', id: 'empire_relay_gap', line: 'At the second sunset, the relay test leaves the freight frequency quiet for one minute.' },
  }),
})

const ENCOUNTER_SECONDS = 30
const WITNESS_STATES = new Set(['investigating_white', 'confirmed_red', 'sprinting_to_report', 'radioing_garrison', 'fleeing'])
const ACTION_LABELS = Object.freeze({
  greet: 'Greet', antagonize: 'Antagonize', defuse: 'Defuse', intimidate: 'Intimidate',
  jedi_mind_trick: 'Jedi Mind Trick', trade: 'Trade', bribe: 'Bribe',
})

function isEnraged(npc) {
  return npc.mood === 'enraged' || npc.combat?.isEnraged === true
}

function isWitness(npc) {
  return npc.mood === 'witness_sprinting' || WITNESS_STATES.has(npc.witness?.state)
}

function isProud(npc) {
  return npc.temperament === 'proud' || npc.temperament === 'hothead'
}

export function createConversationState() {
  return { history: [], premise: null, rapport: 0, anger: 0, lastTurnAt: null, lastPeacefulAt: null, unlockedReward: null }
}

function tradeCost(npc, player, data) {
  const discount = npc.conversation?.unlockedReward?.percent ?? 0
  const priceFactor = 1 - discount / 100 + (player.bloodOrGrime > 0.45 ? 0.18 : 0)
    + clamp(player.heat ?? 0, 0, 100) / 500 - clamp(player.honor ?? 0, -100, 100) / 1000
  return Math.ceil(data.tradePrice * priceFactor)
}

function bribeCost(npc, player) {
  const base = npc.temperament === 'greedy' ? 50 : 100
  return clamp(Math.ceil(base + (player.heat ?? 0) + (player.bloodOrGrime > 0.45 ? 25 : 0) - (player.honor ?? 0) * 0.25), 50, 300)
}

export function getAvailablePrompts(npc, playerState = {}) {
  const data = Object.hasOwn(ARCHETYPES, npc.archetype) ? ARCHETYPES[npc.archetype] : null
  if (!data) return []
  const weapon = weaponState(playerState)
  const enraged = isEnraged(npc)
  const mindTrick = playerState.forceReady && !enraged ? 'jedi_mind_trick' : null
  const credits = playerState.credits ?? 0
  const bribe = credits >= bribeCost(npc, playerState) ? 'bribe' : null
  const trade = credits >= tradeCost(npc, playerState, data) ? 'trade' : null
  const leverage = weapon !== 'holstered' || playerState.heat >= 35 || playerState.bloodOrGrime > 0.45
  const prompt = (action, label = ACTION_LABELS[action]) => action ? { action, label } : null
  if (isWitness(npc)) {
    const canBribe = !enraged && credits >= witnessBribeCost(npc)
    const canIntimidate = !enraged && npc.temperament !== 'proud' && (
      weapon !== 'holstered' || playerState.heat >= 55 || playerState.bloodOrGrime > 0.75
    )
    return [canBribe ? prompt('bribe') : null, canIntimidate ? prompt('intimidate', 'Stop Witness') : null,
      prompt(mindTrick)].filter(Boolean)
  }
  if (enraged) return [prompt('antagonize')]
  if (weapon !== 'holstered') {
    return [prompt('defuse', 'Holster & Defuse'), prompt('intimidate'), prompt(mindTrick)].filter(Boolean)
  }
  switch (npc.mood) {
    case 'panicked':
      return [prompt('defuse'), leverage ? prompt('intimidate') : null, prompt(mindTrick ?? bribe)].filter(Boolean)
    case 'hostile':
    case 'annoyed':
    case 'cautious':
      return [prompt('defuse'), prompt('antagonize'), prompt(mindTrick ?? bribe ?? trade)].filter(Boolean)
    default:
      return [prompt('greet'), prompt('antagonize'), prompt(mindTrick ?? trade)].filter(Boolean)
  }
}

function readPresentation(npc, player, weapon) {
  const commentary = []
  const add = (type, line) => commentary.push({ type, line })
  if (player.bloodOrGrime > 0.45) add('blood_or_grime', 'You look like you came out of the sump under a landing pad.')
  if (player.recentShootoutScorch) add('shootout_scorch', 'That scorch is fresh. Where were the bolts flying?')
  if (weapon === 'ignited_lightsaber' || player.lightsaberVisible) add('lightsaber', 'Keep that blade away from me.')
  if (player.heat >= 55) add('bounty_infamy', 'Whole town has heard the bounty call by now.')
  if (player.isMasked) {
    add('mask', 'Hard to tell what you want with your face covered.')
  } else if (npc.memoryRecord?.grudgeStage !== 'none' && npc.memoryRecord?.scarsAndInjuries?.length) {
    const injury = String(npc.memoryRecord.scarsAndInjuries[0])
    add('nemesis_scar', injury.startsWith('limp') ? 'This limp started the last time you came through.' : 'The mark you left still aches when the wind comes up.')
  }
  return commentary
}

function clearStare(npc) {
  if (npc.perception) npc.perception.stareSeconds = 0
}

function rememberDialogue(npc, amount, player) {
  if (npc.memoryRecord) recordGrudge(npc, amount, player, { recognized: npc.perception?.recognizedPlayer })
}

function greet(npc, state, data, player, weapon, priorGreets) {
  if (weapon !== 'holstered' || isEnraged(npc) || state.anger >= 0.65 || npc.mood === 'panicked') {
    return { success: false, line: 'Give me some room first.' }
  }
  clearStare(npc)
  state.premise = data.premise
  const rapportGain = player.bloodOrGrime > 0.45 ? 0.82 : 1
  state.rapport = Math.min(3, state.rapport + rapportGain)
  if (state.anger < 0.2 && npc.mood === 'cautious') npc.mood = 'calm'
  rememberDialogue(npc, -2 * rapportGain, player)
  if (priorGreets < 2) return { success: true, line: data.greetings[priorGreets] }
  const reward = state.unlockedReward ? undefined : data.reward
  state.unlockedReward ??= data.reward
  return { success: true, line: data.reward.line, reward, effect: 'rapport_reward' }
}

function antagonize(npc, state, data, player, recent) {
  const bait = recent.length === 2 && recent.every((turn) => turn.action === 'greet') && state.premise === data.premise
  const repeated = recent.at(-1)?.action === 'antagonize'
  const angerMultiplier = bait ? 1.75 : 1
  const angerDelta = (repeated && !bait ? 0.45 : 0.35) * angerMultiplier
  state.anger = clamp(state.anger + angerDelta)
  state.rapport = 0
  rememberDialogue(npc, bait ? 25 : repeated ? 15 : 6, player)
  if (npc.combat) applyTauntAdrenaline(npc.combat, 15 * angerMultiplier)
  const enraged = isEnraged(npc)
  const startsFight = repeated || enraged || state.anger >= 0.70 || (bait && isProud(npc))
  let effect = bait ? 'bait_and_burn' : 'verbal_warning'
  if (enraged) effect = 'enrage_duel'
  else if (startsFight) {
    const draws = npc.archetype === 'imperial_sandtrooper' || (npc.temperament === 'cold' && npc.combat?.weapon)
    effect = draws ? 'draw_blaster' : 'shove'
  }
  npc.mood = enraged ? 'enraged' : startsFight ? 'hostile' : 'annoyed'
  return {
    success: true, line: startsFight ? 'You have had your say.' : 'Go peddle your jokes somewhere else.',
    effect, combo: bait ? 'bait_and_burn' : undefined, playerLine: bait ? data.burn : undefined,
    angerDelta, angerMultiplier, npcStrikesFirst: effect === 'shove' || effect === 'enrage_duel',
  }
}

function defuse(npc, state, player, weapon) {
  if (isEnraged(npc)) return { success: false, line: 'Save your excuses.' }
  const reduction = weapon !== 'holstered' ? 0.08 : isProud(npc) ? 0.27 : 0.45
  state.anger = clamp(state.anger - reduction)
  if (weapon !== 'holstered') return { success: false, line: 'Put the weapon away first.', effect: 'holster_required' }
  clearStare(npc)
  npc.mood = state.anger < 0.2 ? 'calm' : 'cautious'
  rememberDialogue(npc, -4, player)
  return { success: true, line: 'All right. We can leave it there.', effect: 'deescalated' }
}

function coerce(npc, state, data, player, weapon, action, roll) {
  if (isEnraged(npc)) return { success: false, line: 'You cannot talk your way out of this.' }
  if (action === 'jedi_mind_trick') {
    if (!player.forceReady) return { success: false, line: 'The moment passes before you can use the Force.' }
    if ((player.heat ?? 0) >= 92 || roll >= data.mindTrickSusceptibility) {
      return { success: false, line: 'I heard you. My answer stands.' }
    }
    state.anger = 0
    npc.mood = 'calm'
    clearStare(npc)
    const line = npc.archetype === 'imperial_sandtrooper'
      ? "These aren't the droids we're looking for. Move along."
      : 'I have no further questions. Go on through.'
    return { success: true, line, effect: 'mind_tricked' }
  }
  const leverage = (weapon === 'ignited_lightsaber' ? 0.62 : weapon === 'drawn_blaster' ? 0.36 : 0)
    + (player.bloodOrGrime > 0.45 ? 0.22 : 0) + clamp(player.heat ?? 0, 0, 100) / 180
    - clamp(player.honor ?? 0, -100, 100) / 400
  const resistance = data.morale / 100 + (isProud(npc) ? 0.18 : 0)
  if (leverage <= resistance + (roll - 0.5) * 0.2) return { success: false, line: 'That threat will cost you.' }
  npc.mood = 'panicked'
  rememberDialogue(npc, 9, player)
  return { success: true, line: 'I will keep out of your way.', effect: 'intimidated' }
}

function barter(npc, state, data, player, weapon, action) {
  if (weapon !== 'holstered' || isEnraged(npc)) return { success: false, line: 'The deal is off while you are threatening me.' }
  const bribe = action === 'bribe'
  const price = bribe ? bribeCost(npc, player) : tradeCost(npc, player, data)
  if ((player.credits ?? 0) < price) return { success: false, line: 'Come back with enough credits.', price }
  if (bribe && isProud(npc) && player.honor < 0) return { success: false, line: 'I know where those credits came from.', price }
  state.anger = clamp(state.anger - (bribe ? 0.32 : 0.1))
  if (state.anger < 0.2) npc.mood = 'calm'
  return {
    success: true, line: bribe ? 'I can let this go.' : 'You have a deal.',
    effect: bribe ? 'bribed' : 'trade_completed', creditsSpent: price,
    goods: bribe ? undefined : data.goods,
  }
}

function talkToWitness(npc, action, player, roll) {
  if (!['bribe', 'intimidate', 'jedi_mind_trick'].includes(action)) {
    return { success: false, line: 'I have to report what happened.' }
  }
  const result = interceptWitness(npc, action, { ...player, roll })
  return {
    ...result, effect: result.success ? 'witness_intercepted' : 'interception_failed',
    line: result.success ? 'I will keep this to myself.' : 'The garrison needs to hear about this.',
  }
}

function actionId(action) {
  if (typeof action !== 'string') return ''
  const id = action.trim().toLowerCase().replace(/[\s-]+/g, '_')
  if (id === 'mind_trick') return 'jedi_mind_trick'
  if (id === 'holster_&_defuse') return 'defuse'
  return id
}

export function executeDialogueAction(npc, action, playerState = {}, worldContext = {}) {
  const data = Object.hasOwn(ARCHETYPES, npc.archetype) ? ARCHETYPES[npc.archetype] : null
  let id = actionId(action)
  if (id === 'trade_bribe') id = isWitness(npc) ? 'bribe' : 'trade'
  if (!data || !Object.hasOwn(ACTION_LABELS, id)) return { success: false, action: id, reason: 'unknown_dialogue_action' }

  const state = npc.conversation ??= createConversationState()
  const now = worldContext.tSeconds ?? state.lastTurnAt ?? 0
  if (state.lastTurnAt !== null && (now < state.lastTurnAt || now - state.lastTurnAt > ENCOUNTER_SECONDS)) {
    state.history.length = 0
    state.premise = null
    state.rapport = 0
    state.anger = 0
    state.lastPeacefulAt = null
  }

  const roll = clamp(worldContext.roll ?? playerState.roll ?? 0.5)
  const recent = state.history.slice(-2).filter((turn) => now - turn.time <= ENCOUNTER_SECONDS)
  const weapon = weaponState(playerState)
  const commentary = readPresentation(npc, playerState, weapon)
  let outcome
  if (isWitness(npc)) {
    outcome = talkToWitness(npc, id, playerState, roll)
  } else if (id === 'greet') {
    const greets = recent.at(-1)?.action === 'greet' ? recent.filter((turn) => turn.action === 'greet').length : 0
    outcome = greet(npc, state, data, playerState, weapon, greets)
  } else if (id === 'antagonize') {
    outcome = antagonize(npc, state, data, playerState, recent)
  } else if (id === 'defuse') {
    outcome = defuse(npc, state, playerState, weapon)
  } else if (id === 'jedi_mind_trick' || id === 'intimidate') {
    outcome = coerce(npc, state, data, playerState, weapon, id, roll)
  } else {
    outcome = barter(npc, state, data, playerState, weapon, id)
  }
  if (outcome.success && (id === 'greet' || id === 'defuse')) state.lastPeacefulAt = now
  if (id !== 'greet' || !outcome.success) state.premise = null
  state.history.push({ action: outcome.success ? id : null, time: now })
  if (state.history.length > 8) state.history.shift()
  state.lastTurnAt = now
  return { ...outcome, action: id, commentary }
}
