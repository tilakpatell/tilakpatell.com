import { hash01, skyTime } from '../sky/clock.js'
import { DEFAULT_DISTRICT_ANCHORS, getScheduledActivity, getStormReaction, getThermalPhase, stepDailyRoutine } from './dailyRoutines.js'
import { ARCHETYPES, createConversationState, executeDialogueAction, getAvailablePrompts } from './dialogueTriad.js'
import { applyLocationalHit, createCombatantState, stepCombatPhysics, triggerMoraleShock } from './enragePhysicsCombat.js'
import {
  bindFixedAsset, clamp, createHeatState, createNpcProfile, distanceBetween, evaluateHeatEscalation,
  interceptWitness, moveToward, point, propagateGossip, recordGrudge, reportCrimeEvent, stepPerception,
  stepWitness,
} from './npcPerceptionMemory.js'

const FIRST_NAMES = ['Aven', 'Del', 'Ira', 'Jori', 'Kesh', 'Lonn', 'Sela', 'Tavin']
const LAST_NAMES = ['Aro', 'Dask', 'Idan', 'Kett', 'Marr', 'Renn', 'Suun', 'Venn']
const WITNESS_ACTIVE = ['investigating_white', 'confirmed_red', 'sprinting_to_report', 'radioing_garrison', 'fleeing']
const INTERACTION_RANGE = 12
const NEMESIS_WEAPONS = { vengeful: 'ee3_boba', murderous_nemesis: 'dlt19_trooper' }

function unavailable(npc) {
  return npc.combat.incapacitated || npc.combat.incapacitationPending
}

function contextFor(tSeconds, seed, weatherState, districtAnchors) {
  const clock = weatherState.time ?? skyTime(tSeconds, seed, weatherState)
  const darkness = getThermalPhase(clock) === 'cold_desert_night' ? 1 : 0
  return { ...weatherState, clock, tSeconds, seed, districtAnchors, darkness: weatherState.darkness ?? darkness,
    haboobIntensity: weatherState.haboobIntensity ?? weatherState.storm ?? 0 }
}

function buildNpc(config, definition) {
  const npc = createNpcProfile(config)
  npc.conversation = createConversationState()
  npc.combat = createCombatantState({
    ...config, morale: definition.morale, weapon: definition.weaponId ?? null,
    backupWeapon: config.archetype === 'tusken_raider' ? 'gaffi_stick'
      : ['bounty_hunter', 'jabba_enforcer'].includes(config.archetype) ? 'vibroblade' : null,
    injuries: npc.memoryRecord.scarsAndInjuries,
  })
  // Routine, witness movement and combat all move the same position.
  npc.position = npc.combat.position
  npc.combat.facing = npc.facing
  npc.weaponRank = 0
  return npc
}

function approach(npc, target, speed, dt, standOff = 0) {
  const distance = distanceBetween(npc.position, target)
  moveToward(npc, target, Math.min(Math.max(0, distance - standOff), speed * dt * npc.combat.speedMultiplier))
}

function snapshotNpc(npc, fixedAssets, weatherContext = {}) {
  const {
    stance, isEnraged, adrenaline, morale, speedMultiplier, strideBias, strideDutyCycle, hipTilt,
    yawOffset, catchFall, fallBlend, woundTargetSocket, woundClutchWeight, attackCadenceMultiplier,
    aggressionMultiplier, enrageTactic, bark, weapon, droppedWeapon, writheTimer, health, legHealth,
  } = npc.combat
  const assetForWeapon = (id) => id && ['dl44_han', 'ee3_boba', 'dlt19_trooper'].includes(id)
    ? bindFixedAsset(id, fixedAssets) : null
  const storm = getStormReaction(npc.archetype, weatherContext)
  return {
    id: npc.id, name: npc.name, archetype: npc.archetype, faction: npc.faction, temperament: npc.temperament,
    position: [...npc.position], facing: [...npc.facing],
    asset: npc.asset ? { ...npc.asset } : null, mood: npc.mood, enforcementRole: npc.enforcementRole ?? null,
    activity: npc.routine?.activity ?? null, activityAnchor: npc.routine?.anchorId ?? null,
    routineArrived: npc.routine?.arrived ?? null,
    stormReaction: { ...storm, sheltered: npc.routine?.activity === 'weather_shelter' && Boolean(npc.routine?.arrived) },
    witnessState: npc.witness.state,
    witnessSuspect: npc.witness.suspect ?? null, witnessEvidence: npc.witness.evidence ?? null,
    witnessSeconds: npc.witness.seconds ?? 0, socialZone: npc.perception.zone, reaction: npc.perception.reaction,
    lastDialogue: npc.lastDialogue ? { ...npc.lastDialogue } : null,
    memory: { ...npc.memoryRecord, scarsAndInjuries: [...npc.memoryRecord.scarsAndInjuries] },
    combat: {
      stance, health, legHealth: { ...legHealth }, isEnraged, adrenaline, morale, speedMultiplier, strideBias,
      strideDutyCycle, hipTilt, yawOffset, catchFall, fallBlend, woundTargetSocket, woundClutchWeight,
      attackCadenceMultiplier, aggressionMultiplier, enrageTactic, bark, weapon, weaponAsset: assetForWeapon(weapon),
      droppedWeapon: droppedWeapon ? { ...droppedWeapon, pos: [...droppedWeapon.pos], vel: [...droppedWeapon.vel],
        spin: [...droppedWeapon.spin], rotation: [...droppedWeapon.rotation],
        asset: assetForWeapon(droppedWeapon.weapon) } : null,
      writheTimer,
    },
  }
}

/**
 * Headless director. Positions are metre XYZ arrays (or { x, y, z } at the boundary).
 * The scene supplies report posts, optional sight/ground queries and clock/weather.
 * Transaction results carry creditsSpent for the owner of the player's wallet.
 */
export function createLivingWorldDirector({ seed = 1977, districtAnchors = {}, fixedAssets = {}, npcMemory = {} } = {}) {
  const anchor = (id) => {
    const entry = districtAnchors[id] ?? DEFAULT_DISTRICT_ANCHORS[id]
    return point(entry.position ?? entry)
  }
  const reportPosts = districtAnchors.reportPosts ?? [anchor('garrison_checkpoint'), anchor('night_braziers')]
  const cast = Object.entries(ARCHETYPES).map(([archetype, definition], index) => {
    const random = (salt) => hash01(index, `${seed}:${salt}`)
    const choice = (items, salt) => items[Math.floor(random(salt) * items.length)]
    const home = getScheduledActivity(archetype, 6, {}, districtAnchors).destination
    const npc = buildNpc({
      id: archetype, name: `${choice(FIRST_NAMES, 'given')} ${choice(LAST_NAMES, 'family')}`,
      archetype, faction: definition.faction, temperament: choice(definition.temperaments, 'temperament'),
      mindTrickSusceptibility: definition.mindTrickSusceptibility,
      position: home, facing: [0, 0, 1], memoryRecord: npcMemory[archetype],
    }, definition)
    npc.asset = bindFixedAsset(fixedAssets.cast?.[archetype] ?? definition.assetId, fixedAssets)
    return npc
  })
  const heat = createHeatState()
  const ledger = new Set()
  let activeResponse = evaluateHeatEscalation(heat, fixedAssets)
  let enforcement = []
  let time = 0
  let crimeIndex = 0
  let interactionIndex = 0
  let context = contextFor(time, seed, {}, districtAnchors)
  let focus = null
  let focusInfo = null

  const actors = () => [...cast, ...enforcement]
  const getNpc = (id) => cast.find((npc) => npc.id === id) ?? enforcement.find((npc) => npc.id === id)
  const playerContext = (player) => ({ ...player, heat: Math.max(heat.heat, player.heat ?? 0) })

  function deployResponse() {
    const next = evaluateHeatEscalation(heat, fixedAssets)
    if (next.level === activeResponse.level) return
    activeResponse = next
    enforcement = next.units.flatMap(({ role, count, asset, weaponAsset }, unitIndex) =>
      Array.from({ length: count }, (_, index) => {
        const position = anchor('garrison_checkpoint')
        position[0] += (unitIndex + index) * 2
        const npc = buildNpc({
          id: `response-${next.level}-${role}-${index + 1}`, name: next.response,
          archetype: role === 'sandtrooper' ? 'imperial_sandtrooper' : role,
          faction: 'imperial', temperament: 'loyal',
          mindTrickSusceptibility: role === 'sandtrooper' && next.level < 5 ? 0.82 : 0,
          position,
        }, { morale: role === 'sandtrooper' ? 60 : 100, weaponId: weaponAsset?.id })
        npc.asset = asset
        npc.enforcementRole = role
        return npc
      }))
  }

  function stepActor(npc, dt, player) {
    const canReact = !unavailable(npc)
    const knewPlayer = npc.perception.recognizedPlayer
    const perception = stepPerception(npc, canReact ? player : {}, dt, context)
    const betterWeapon = NEMESIS_WEAPONS[npc.memoryRecord.grudgeStage]
    const rank = betterWeapon === 'dlt19_trooper' ? 2 : betterWeapon ? 1 : 0
    if (!knewPlayer && perception.recognizedPlayer && rank > npc.weaponRank && npc.combat.weapon
      && !npc.enforcementRole && !npc.combat.droppedWeapon && npc.combat.weapon !== npc.combat.backupWeapon) {
      npc.combat.weapon = betterWeapon
      npc.weaponRank = rank
    }
    if (canReact && perception.weaponChanged && perception.weapon === 'ignited_lightsaber') {
      triggerMoraleShock(npc.combat, 'lightsaber_ignition', { threatPosition: player.position })
    }
    const engaged = canReact && (perception.weapon !== 'holstered' || npc.mood === 'hostile'
      || npc.combat.staggerTimer > 0 || npc.combat.isEnraged && perception.canSeePlayer)
    stepCombatPhysics(npc.combat, dt, { ...context, engaged, threatPosition: player.position })
    if (unavailable(npc)) return

    const snapGround = () => {
      if (typeof context.groundHeight !== 'function') return
      const gy = context.groundHeight(npc.position[0], npc.position[2])
      if (Number.isFinite(gy)) npc.position[1] = gy
    }
    const reporting = WITNESS_ACTIVE.includes(npc.witness.state)
    if (reporting && !['hands_up_surrender', 'flee_rout'].includes(npc.combat.stance)) {
      stepWitness(npc, heat, dt, { ...context, reportPosts })
      snapGround()
      return
    }
    const canMove = !npc.combat.staggerTimer && !['scramble_pickup', 'flee_rout', 'hands_up_surrender',
      'panicked_cover', 'kneeling_fire', 'melee_charge'].includes(npc.combat.stance)
    if (!canMove) return
    if (engaged && player.position && npc.combat.isEnraged) {
      approach(npc, point(player.position), 3 * npc.combat.aggressionMultiplier, dt, 1.5)
    } else if (npc.enforcementRole) {
      if (npc.enforcementRole !== 'sandtrooper' || activeResponse.level !== 2) {
        const target = perception.canSeePlayer ? point(player.position) : heat.lastReport?.position
        if (target) approach(npc, target, npc.enforcementRole === 'dewback' ? 4 : 2.8, dt, 2.5)
      }
    } else {
      const indoors = !['imperial_sandtrooper', 'bounty_hunter', 'tusken_raider'].includes(npc.archetype)
      const lockdown = activeResponse.lockdown && indoors
      const stormWeather = lockdown ? { ...context, haboobIntensity: 1 } : context
      const storm = getStormReaction(npc.archetype, stormWeather)
      stepDailyRoutine(npc, time, dt, {
        ...context, weather: stormWeather,
        paused: engaged || perception.stareSeconds >= 2.2 || npc.id === focus,
        speed: 1.75 * npc.combat.speedMultiplier * storm.speedFactor,
      })
    }
    snapGround()
  }

  function focusNearestNpc(player = {}) {
    focus = null
    focusInfo = null
    if (!player.position) return null
    const position = point(player.position)
    let closest = INTERACTION_RANGE
    let nearest
    for (const npc of actors()) {
      if (unavailable(npc) || !ARCHETYPES[npc.archetype]) continue
      const distance = distanceBetween(npc.position, position)
      if (distance > closest || (nearest && distance === closest)) continue
      if (!(context.lineOfSight?.(position, npc.position) ?? true)) continue
      nearest = npc
      closest = distance
    }
    if (!nearest) return null
    focus = nearest.id
    focusInfo = { id: nearest.id, name: nearest.name, archetype: nearest.archetype, mood: nearest.mood,
      distance: closest, prompts: getAvailablePrompts(nearest, playerContext(player)) }
    return focusInfo
  }

  function update(tSeconds, dt, player = {}, weatherState = {}) {
    const elapsed = Math.max(0, dt)
    time = tSeconds
    context = contextFor(time, seed, weatherState, districtAnchors)
    focusNearestNpc(player)
    const crowd = actors()
    for (const npc of crowd) stepActor(npc, elapsed, player)
    for (const npc of crowd) propagateGossip(crowd, npc, { tSeconds: time })
    const inSight = crowd.some((npc) => !unavailable(npc) && npc.perception.canSeePlayer &&
      (npc.enforcementRole || npc.archetype === 'imperial_sandtrooper'))
    if (!inSight && heat.lastReportAt != null && time - heat.lastReportAt > 10) {
      heat.heat = clamp(heat.heat - elapsed * 0.4, 0, 100)
    }
    deployResponse()
    return getHudSnapshot()
  }

  function interact(id, action, player = {}) {
    const npc = getNpc(id)
    if (!npc || unavailable(npc) || !ARCHETYPES[npc.archetype]) return { success: false, reason: 'npc_unavailable' }
    if (!player.position || distanceBetween(npc.position, point(player.position)) > INTERACTION_RANGE
      || !(context.lineOfSight?.(point(player.position), npc.position) ?? true)) {
      return { success: false, reason: 'out_of_range' }
    }
    const currentPlayer = playerContext(player)
    const roll = player.roll ?? hash01(interactionIndex++, `${seed}:dialogue`)
    stepPerception(npc, currentPlayer, 0, context)
    const result = executeDialogueAction(npc, action, { ...currentPlayer, roll }, { tSeconds: time, roll })
    if (result.line) {
      npc.lastDialogue = { line: result.line, playerLine: result.playerLine ?? null, action: result.action,
        combo: result.combo ?? null, effect: result.effect ?? null, at: time }
    }
    if (result.success && npc.witness.method === 'bribe' && result.action === 'bribe' && result.creditsSpent) {
      heat.cartelTolerance += result.creditsSpent * 0.1
    }
    if (focus === id) {
      focusInfo = { id: npc.id, name: npc.name, archetype: npc.archetype, mood: npc.mood,
        distance: focusInfo?.distance ?? 0, prompts: getAvailablePrompts(npc, currentPlayer) }
    }
    return result
  }

  function commitCrime(event, player = {}) {
    if (event.lawful || event.npcStrikesFirst || player.inSelfDefense) return []
    const id = event.id ?? `crime-${++crimeIndex}`
    if (ledger.has(id)) return []
    ledger.add(id)
    const crime = { ...event, id, position: point(event.position ?? player.position) }
    return actors().filter((npc) => {
      if (unavailable(npc) || npc.id === event.victimId || (npc.enforcementRole && !ARCHETYPES[npc.archetype])) return false
      return reportCrimeEvent(npc, crime, player, context).crime?.id === id
    }).map((npc) => npc.id)
  }

  function hitNpc(id, hitPayload = {}) {
    const npc = getNpc(id)
    if (!npc || unavailable(npc)) return null
    applyLocationalHit(npc.combat, hitPayload)
    if (npc.combat.health < 100 && hitPayload.damage > 0) {
      for (const injury of npc.combat.injuries) recordGrudge(npc, 0, hitPayload.playerState, { injury })
      const attacker = hitPayload.playerState
      if (attacker) {
        const knownMask = !!attacker.position && stepPerception(npc, attacker, 0, context).recognizedPlayer
        recordGrudge(npc, hitPayload.grudge ?? 18, attacker, { recognized: knownMask })
      }
    }
    if (npc.combat.incapacitationPending) {
      for (const ally of actors()) {
        if (ally === npc || ally.faction !== npc.faction || distanceBetween(ally.position, npc.position) > 18) continue
        if (!(context.lineOfSight?.(ally.position, npc.position) ?? true)) continue
        triggerMoraleShock(ally.combat, hitPayload.squadLeader ? 'leader_takedown' : 'ally_fall',
          { threatPosition: hitPayload.playerState?.position })
      }
    }
    return snapshotNpc(npc, fixedAssets, context)
  }

  function stopWitness(id, method, player = {}) {
    const npc = getNpc(id)
    if (!npc || unavailable(npc)) return { success: false, reason: 'npc_unavailable', creditsSpent: 0 }
    const result = interceptWitness(npc, method, playerContext(player))
    if (result.success && method === 'bribe') heat.cartelTolerance += result.creditsSpent * 0.1
    return result
  }

  function getHudSnapshot() {
    const { heat: currentHeat, peakHeat, bounty, cartelBounty, reportCount, lastReport } = heat
    return {
      time, hour: context.clock.hour, thermalPhase: getThermalPhase(context.clock, context),
      focusedNpcId: focus, focused: focusInfo ? { ...focusInfo, prompts: focusInfo.prompts.map((p) => ({ ...p })) } : null,
      heat: { heat: currentHeat, peakHeat, bounty, cartelBounty, reportCount, ...structuredClone(activeResponse),
        lastReport: lastReport ? { ...lastReport, position: [...lastReport.position] } : null },
      npcs: actors().map((npc) => snapshotNpc(npc, fixedAssets, context)),
    }
  }

  return { update, focusNearestNpc, interact, commitCrime, hitNpc, interceptWitness: stopWitness, getHudSnapshot }
}
