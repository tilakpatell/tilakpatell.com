// Distances in metres, times in seconds. NPC profiles own their session memory.
import { assertFixedModelUrl, FIXED_MODEL_PACKS, resolveFixedAsset } from '../cast/fixedModels.js'

export const TEMPERAMENTS = Object.freeze(['hothead', 'proud', 'cold', 'coward', 'greedy', 'loyal', 'drifter'])

const HEARING = Object.freeze({ footstep: 10, brawl: 16, lightsaber: 22, blaster: 55, explosive: 95 })
const FOCAL_DOT = Math.cos(38 * Math.PI / 180)
const PERIPHERAL_DOT = Math.cos(78 * Math.PI / 180)
const REPORTING = ['sprinting_to_report', 'radioing_garrison', 'fleeing']
const ACTIVE_WITNESS = ['investigating_white', 'confirmed_red', ...REPORTING]
const FORCE = 'jedi_mind_trick'

const unit = (role, assetId, count = 1, weaponId = null) => Object.freeze({ role, assetId, count, weaponId })

export const HEAT_TIERS = Object.freeze([
  { level: 1, minimum: 15, response: 'Viper Probe Droid', units: [unit('probe_droid', null)] },
  { level: 2, minimum: 35, response: 'Sandtrooper Patrol Checkpoint', maskPierceRange: 6.5,
    units: [unit('sandtrooper', 'sandtrooper', 3, 'dlt19_trooper')] },
  { level: 3, minimum: 55, response: 'Dewback Cavalry + Heavy DLT-19 Squad', crossBounty: true,
    units: [unit('dewback', 'dewback'), unit('sandtrooper', 'sandtrooper', 5, 'dlt19_trooper')] },
  { level: 4, minimum: 75, response: 'Death Troopers & AT-ST Walker', lockdown: true,
    units: [unit('death_trooper', null, 3), unit('at_st', 'at_st')] },
  { level: 5, minimum: 92, response: 'Darth Vader', lockdown: true,
    units: [unit('darth_vader', 'darth_vader')] },
].map((tier) => Object.freeze({ ...tier, units: Object.freeze(tier.units) })))

export function clamp(value, min = 0, max = 1) {
  return Math.max(min, Math.min(max, value))
}

export function point(value) {
  return Array.isArray(value) ? [...value] : [value?.x ?? 0, value?.y ?? 0, value?.z ?? 0]
}

export function distanceBetween(from, to) {
  return Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2])
}

function directionDot(from, to, forward) {
  const distance = distanceBetween(from, to)
  const length = Math.hypot(...forward)
  if (distance === 0) return 1
  if (length === 0) return -1
  return forward.reduce((dot, component, axis) => dot + component * (to[axis] - from[axis]), 0) / (distance * length)
}

export function moveToward(actor, target, maxDistance) {
  const distance = distanceBetween(actor.position, target)
  if (!distance || maxDistance <= 0) return
  const amount = Math.min(distance, maxDistance)
  const direction = target.map((component, axis) => (component - actor.position[axis]) / distance)
  actor.facing = direction
  for (let axis = 0; axis < 3; axis++) actor.position[axis] += direction[axis] * amount
}

export function weaponState(player) {
  const weapon = player.weaponState
  if (player.lightsaberIgnited || weapon === 'ignited_lightsaber') return 'ignited_lightsaber'
  if (player.weaponDrawn || player.blasterDrawn || ['drawn_blaster', 'brandished_blaster', 'aimed_at_npc'].includes(weapon)) return 'drawn_blaster'
  return 'holstered'
}

function stageFor(score) {
  if (score >= 75) return 'murderous_nemesis'
  if (score >= 45) return 'vengeful'
  if (score >= 20) return 'resentful'
  return 'none'
}

export function createNpcProfile({
  id, name = id, archetype = 'moisture_farmer', temperament = 'drifter', faction = 'settlers',
  mindTrickSusceptibility = 0.5, position = [0, 0, 0], facing = [0, 0, 1], memoryRecord = {},
} = {}) {
  const grudgeScore = clamp(memoryRecord.grudgeScore ?? 0, 0, 100)
  return {
    id, name, archetype, temperament, faction, mindTrickSusceptibility,
    position: point(position), facing: point(facing), mood: 'calm',
    memoryRecord: {
      trust: clamp(memoryRecord.trust ?? 0, -100, 100),
      grudgeScore, grudgeStage: stageFor(grudgeScore),
      scarsAndInjuries: [...(memoryRecord.scarsAndInjuries ?? [])],
      lastSeenTrespassAt: memoryRecord.lastSeenTrespassAt ?? null,
      lastSeenTrespassIdentity: memoryRecord.lastSeenTrespassIdentity ?? null,
    },
    perception: { stareSeconds: 0, discomfortSeconds: 0, irritation: 0, weapon: 'holstered',
      canSeePlayer: false, recognizedPlayer: false, zone: 'outside', reaction: null },
    witness: { state: 'none' },
    gossip: { received: new Set(), suspicion: 0 },
  }
}

export function createHeatState(initialHeat = 0) {
  const heat = clamp(initialHeat, 0, 100)
  return { heat, peakHeat: heat, bounty: 0, cartelBounty: 0, reportedCrimeIds: new Set(), reportCount: 0,
    lastReportAt: null, lastReport: null, cartelTolerance: 0 }
}

export function bindFixedAsset(assetId, options) {
  if (!assetId) return null
  const asset = resolveFixedAsset(assetId, options)
  if (!Object.values(FIXED_MODEL_PACKS).some((pack) => pack.id === asset.packId)) {
    throw new RangeError('Tatooine asset pack is outside the fixed registry')
  }
  assertFixedModelUrl(asset.url)
  return asset
}

export function evaluateHeatEscalation(heatState, options) {
  const heat = clamp(heatState.heat ?? 0, 0, 100)
  const tier = HEAT_TIERS.findLast(({ minimum }) => heat >= minimum)
  if (!tier) return { level: 0, response: null, units: [], lockdown: false, crossBounty: false, maskPierceRange: 0 }
  return {
    lockdown: false, crossBounty: false, maskPierceRange: tier.level >= 2 ? 6.5 : 0, ...tier,
    units: tier.units.map(({ assetId, weaponId, ...entry }) => ({
      ...entry, asset: bindFixedAsset(assetId, options), weaponAsset: bindFixedAsset(weaponId, options),
    })),
  }
}

export function recordGrudge(npc, amount, player = {}, { recognized = false, injury } = {}) {
  const memory = npc.memoryRecord
  if (injury && !memory.scarsAndInjuries.includes(injury)) memory.scarsAndInjuries.push(injury)
  if (player.isMasked && !recognized) return memory
  if (amount < 0 && memory.grudgeStage === 'murderous_nemesis' && (player.honor ?? 0) < 70) return memory
  memory.grudgeScore = clamp(memory.grudgeScore + amount, 0, 100)
  memory.grudgeStage = stageFor(memory.grudgeScore)
  memory.trust = clamp(memory.trust - amount * 0.6, -100, 100)
  return memory
}

function sight(npc, position, context, moving = false) {
  const distance = distanceBetween(npc.position, position)
  const dot = directionDot(npc.position, position, npc.facing)
  const visibility = 1 - 0.53 * Math.max(clamp(context.haboobIntensity ?? 0), clamp(context.darkness ?? 0))
  const sector = distance <= 34 * visibility && dot >= FOCAL_DOT ? 'focal'
    : moving && distance <= 14 * visibility && dot >= PERIPHERAL_DOT ? 'peripheral' : null
  return sector && (context.lineOfSight?.(npc.position, position) ?? true) ? sector : null
}

function identifies(npc, player, distance, canSee) {
  return !!canSee && (!player.isMasked || (distance <= 6.5 &&
    ['imperial_sandtrooper', 'bounty_hunter'].includes(npc.archetype)))
}

function heard(npc, position, sound, context) {
  const transmission = clamp(context.acousticTransmission?.(npc.position, position) ?? 1)
  const range = (HEARING[sound] ?? 0) * transmission * (1 - 0.3 * clamp(context.haboobIntensity ?? 0))
  return range > 0 && distanceBetween(npc.position, position) <= range
}

function applySocialReaction(npc, time, weapon, weaponChanged) {
  const { stareSeconds, discomfortSeconds, zone, canSeePlayer, irritation } = npc.perception
  const confronts = ['hothead', 'proud'].includes(npc.temperament)
    || ['imperial_sandtrooper', 'bounty_hunter'].includes(npc.archetype)
  if (npc.combat?.isEnraged) return ['enraged', 'enrage']
  if (canSeePlayer && weapon === 'ignited_lightsaber') {
    if (npc.archetype === 'imperial_sandtrooper') return ['hostile', 'priority_jedi_sighting']
    return confronts ? ['hostile', 'saber_alert'] : ['panicked', weaponChanged ? 'saber_shock' : 'take_cover']
  }
  if (canSeePlayer && weapon === 'drawn_blaster') return confronts ? ['hostile', 'aim'] : ['cautious', 'back_away']
  if (stareSeconds >= 7) return confronts ? ['hostile', 'stand_ground'] : ['panicked', 'flee']
  if (zone === 'intrusion' && discomfortSeconds >= 1.4) {
    return confronts ? ['hostile', 'shove'] : ['annoyed', 'back_away']
  }
  if (stareSeconds >= 4 || irritation >= 0.45) return ['annoyed', 'verbal_challenge']
  if (stareSeconds >= 2.2 || (zone === 'discomfort' && discomfortSeconds >= 2.5)) return ['cautious', 'watch']
  const anger = time - (npc.conversation?.lastTurnAt ?? -Infinity) <= 30 ? npc.conversation?.anger ?? 0 : 0
  if (anger >= 0.65) return ['hostile', null]
  if (anger >= 0.24) return ['annoyed', null]
  return [anger > 0.05 || npc.gossip.suspicion >= 10 ? 'cautious' : 'calm', null]
}

export function stepPerception(npc, player = {}, dt = 0, context = {}) {
  const perception = npc.perception
  const time = context.tSeconds ?? 0
  const elapsed = Math.max(0, dt)
  const position = point(player.position)
  const distance = player.position ? distanceBetween(npc.position, position) : Infinity
  const drawn = weaponState(player)
  const sector = player.position ? sight(npc, position, context, player.isMoving || drawn !== 'holstered') : null
  const weapon = sector ? drawn : 'holstered'
  const weaponChanged = perception.weapon !== weapon
  const zone = distance <= 1.2 ? 'intrusion' : distance <= 2.1 ? 'discomfort' : distance <= 3.6 ? 'social' : 'outside'
  const stare = sector && distance < 8.5 && (player.facingNpcDot ??
    (player.facing ? directionDot(position, npc.position, point(player.facing)) : -1)) > 0.92
    && time - (npc.conversation?.lastPeacefulAt ?? -Infinity) > 2.2
  const wasTracking = zone === perception.zone
  perception.zone = zone
  perception.distance = distance
  perception.sector = sector
  perception.canSeePlayer = !!sector
  perception.recognizedPlayer = identifies(npc, player, distance, sector)
  perception.heardSound = !!player.position && heard(npc, position, player.sound, context)
  perception.stareSeconds = stare ? perception.stareSeconds + elapsed : 0
  perception.discomfortSeconds = zone === 'intrusion' || zone === 'discomfort'
    ? (wasTracking ? perception.discomfortSeconds : 0) + elapsed : 0
  const discomfortTime = Math.min(elapsed, Math.max(0, perception.discomfortSeconds - 2.5))
  perception.irritation = clamp(perception.irritation + (zone === 'intrusion' ? 0.45 * elapsed
    : discomfortTime > 0 ? 0.18 * discomfortTime : -0.12 * elapsed))
  perception.weapon = weapon
  perception.weaponChanged = weaponChanged
  if (perception.recognizedPlayer && (player.isTrespassing || (player.inRestrictedArea && weapon !== 'holstered'))) {
    npc.memoryRecord.lastSeenTrespassAt = time
    npc.memoryRecord.lastSeenTrespassIdentity = player.id ?? 'player'
  }

  const [mood, reaction] = applySocialReaction(npc, time, weapon, weaponChanged)
  npc.mood = ['sprinting_to_report', 'fleeing'].includes(npc.witness.state) ? 'witness_sprinting'
    : ['panicked_cover', 'flee_rout', 'hands_up_surrender'].includes(npc.combat?.stance) ? 'panicked' : mood
  perception.reaction = reaction
  return perception
}

function witnessEvidence(npc, event, player, context) {
  const location = point(event.position ?? player.position)
  const seen = sight(npc, location, context, true)
  const distance = distanceBetween(npc.position, location)
  const deduced = Boolean(seen) && Boolean(event.evidenceDiscovered) && npc.memoryRecord.lastSeenTrespassAt !== null
    && (context.tSeconds ?? 0) >= npc.memoryRecord.lastSeenTrespassAt
    && (context.tSeconds ?? 0) - npc.memoryRecord.lastSeenTrespassAt <= 45
  const suspect = event.evidenceDiscovered
    ? (deduced ? npc.memoryRecord.lastSeenTrespassIdentity : null)
    : (identifies(npc, player, distance, seen) ? player.id ?? 'player' : null)
  const direct = seen && !event.evidenceDiscovered
  const perceived = direct || deduced || (seen && event.evidenceDiscovered) || heard(npc, location, event.sound, context)
  return { location, suspect, direct, deduced, perceived }
}

export function reportCrimeEvent(npc, event, player = {}, context = {}) {
  if (event.npcStrikesFirst || event.lawful || ACTIVE_WITNESS.includes(npc.witness.state)
    || (event.id != null && npc.witness.crime?.id === event.id)
    || ['incapacitated_writhe', 'incapacitated'].includes(npc.combat?.stance)) return npc.witness
  const { location, suspect, direct, deduced, perceived } = witnessEvidence(npc, event, player, context)
  if (!perceived) return npc.witness
  npc.witness = {
    state: direct ? 'confirmed_red' : 'investigating_white',
    crime: { ...event, position: location, heat: Math.max(0, event.heat ?? 20) },
    suspect, evidence: direct ? 'direct' : deduced ? 'circumstantial' : 'unconfirmed',
    seconds: 0, startedAt: context.tSeconds ?? 0,
  }
  return npc.witness
}

function nearestPost(npc, posts) {
  let best = null
  let range = Infinity
  for (const post of posts) {
    const position = point(post.position ?? post)
    const distance = distanceBetween(npc.position, position)
    if (distance >= range) continue
    best = position
    range = distance
  }
  return best
}

function finishReport(npc, heatState, time) {
  const witness = npc.witness
  witness.state = 'reported'
  witness.reportedAt = time
  const id = witness.crime.id ?? witness.crime
  if (heatState.reportedCrimeIds.has(id)) return
  heatState.reportedCrimeIds.add(id)
  const amount = witness.crime.heat
  heatState.heat = clamp(heatState.heat + amount, 0, 100)
  heatState.peakHeat = Math.max(heatState.heat, heatState.peakHeat)
  heatState.bounty += witness.crime.bounty ?? Math.round(amount * 10)
  if (heatState.heat >= 55) heatState.cartelBounty += Math.max(0, Math.round(amount * 8 - heatState.cartelTolerance))
  heatState.reportCount++
  heatState.lastReportAt = time
  heatState.lastReport = { id, suspect: witness.suspect, position: [...witness.crime.position], at: time }
}

export function stepWitness(npc, heatState, dt = 0, context = {}) {
  const witness = npc.witness
  const elapsed = Math.max(0, dt)
  const time = context.tSeconds ?? witness.startedAt + witness.seconds + elapsed
  if (witness.state === 'investigating_white') {
    witness.seconds += elapsed
    moveToward(npc, witness.crime.position, 2 * elapsed)
    if (witness.seconds >= 1 && (witness.evidence === 'circumstantial'
      || distanceBetween(npc.position, witness.crime.position) <= 2)) {
      witness.state = 'confirmed_red'
    } else if (witness.seconds >= 12) {
      witness.state = 'none'
    }
  } else if (witness.state === 'confirmed_red') {
    witness.seconds = 0
    witness.target = nearestPost(npc, context.reportPosts ?? [])
    witness.state = ['imperial_sandtrooper', 'jabba_enforcer'].includes(npc.archetype) ? 'radioing_garrison'
      : witness.target ? 'sprinting_to_report' : 'fleeing'
    if (witness.state === 'fleeing') {
      const away = npc.position.map((value, axis) => value - witness.crime.position[axis])
      const length = Math.hypot(away[0], away[2])
      witness.target = length ? [npc.position[0] + 24 * away[0] / length, npc.position[1],
        npc.position[2] + 24 * away[2] / length] : [npc.position[0], npc.position[1], npc.position[2] - 24]
    }
  } else if (REPORTING.includes(witness.state)) {
    witness.seconds += elapsed
    if (witness.state === 'radioing_garrison') {
      if (witness.seconds >= 3.2 - 1e-9) finishReport(npc, heatState, time)
    } else {
      moveToward(npc, witness.target, elapsed * 5.2 * (npc.combat?.speedMultiplier ?? 1))
      if (distanceBetween(npc.position, witness.target) <= 0.75) finishReport(npc, heatState, time)
    }
  }
  return witness
}

export function interceptWitness(npc, method, player = {}) {
  const witness = npc.witness
  const fail = (reason) => ({ success: false, reason, creditsSpent: 0, state: witness.state })
  if (!ACTIVE_WITNESS.includes(witness.state)) return fail('no_active_witness')
  if (player.position && distanceBetween(npc.position, point(player.position)) > 6.5) return fail('out_of_range')
  if (npc.combat?.isEnraged) return fail('enraged')
  let creditsSpent = 0
  if (method === 'intimidate') {
    if (npc.temperament === 'proud' || (weaponState(player) === 'holstered'
      && (player.heat ?? 0) < 55 && (player.bloodOrGrime ?? 0) <= 0.75)) return fail('resisted')
    recordGrudge(npc, 12, player, { recognized: witness.suspect === (player.id ?? 'player') })
  } else if (method === 'bribe') {
    creditsSpent = witnessBribeCost(npc)
    if ((player.credits ?? 0) < creditsSpent) return fail('insufficient_credits')
  } else if (method === FORCE) {
    if (!player.forceReady || (player.roll ?? 0.5) >= npc.mindTrickSusceptibility) return fail('resisted')
  } else {
    return fail('unknown_method')
  }
  witness.state = 'intercepted'
  witness.method = method
  npc.mood = method === 'intimidate' ? 'panicked' : 'calm'
  return { success: true, creditsSpent, state: witness.state }
}

export function witnessBribeCost(npc) {
  if (npc.temperament === 'greedy' || npc.archetype === 'cantina_smuggler') return 50
  if (npc.archetype === 'imperial_sandtrooper' || npc.temperament === 'loyal') return 300
  return 125
}

export function propagateGossip(npcs, source, { radius = 65, tSeconds = source.witness.reportedAt } = {}) {
  const witness = source.witness
  if (witness.state !== 'reported' || tSeconds < witness.reportedAt || tSeconds - witness.reportedAt > 15) return []
  const id = witness.crime.id ?? witness.crime
  const recipients = []
  for (const npc of npcs) {
    if (npc === source || npc.faction !== source.faction || npc.gossip.received.has(id)) continue
    const distance = distanceBetween(source.position, npc.position)
    if (distance > radius) continue
    const suspicion = witness.crime.heat * Math.exp(-distance / 65)
    npc.gossip.received.add(id)
    npc.gossip.suspicion = clamp(npc.gossip.suspicion + suspicion, 0, 100)
    if (npc.mood === 'calm' && npc.gossip.suspicion >= 10) npc.mood = 'cautious'
    // Hearsay alerts the district without granting anyone personal face recognition.
    recipients.push(npc.id)
  }
  return recipients
}
