export const HIT_ZONES = Object.freeze([
  'head', 'arterial', 'torso', 'shoulder_left', 'shoulder_right',
  'arm_left', 'arm_right', 'hand_right', 'leg_left', 'leg_right', 'knee',
])

export const COMBAT_STANCES = Object.freeze([
  'ready', 'stagger', 'downhill_tumble', 'knee_buckle', 'limping', 'kneeling_fire',
  'scramble_pickup', 'melee_charge', 'panicked_cover', 'hands_up_surrender',
  'flee_rout', 'incapacitated_writhe', 'incapacitated',
])

export const ENRAGE_ARCHETYPES = Object.freeze([
  'gamorrean', 'wookiee', 'trandoshan', 'tusken_raider', 'bx_commando',
  'purge_trooper', 'death_trooper', 'bounty_hunter', 'jabba_enforcer',
])

const ENRAGE_PROFILES = {
  gamorrean: ['melee_tackle', 'A guttural roar'],
  wookiee: ['melee_tackle', 'A furious roar'],
  trandoshan: ['rush_flank', 'Run, little quarry!'],
  tusken_raider: ['melee_tackle', 'A piercing Tusken howl'],
  bx_commando: ['rush_flank', 'New directive. Close the distance.'],
  purge_trooper: ['melee_tackle', 'More! Give me more!'],
  death_trooper: ['thermal_detonator_flush', 'A burst of encrypted comm chatter'],
  bounty_hunter: ['thermal_detonator_flush', 'I was going to bring you in gently.'],
  jabba_enforcer: ['rush_flank', 'The palace hears about this!'],
}

const STARTING_MORALE = {
  moisture_farmer: 40, petty_smuggler: 38, b1_droid: 34, jawa_trader: 30,
  moisture_thug: 42, imperial_sandtrooper: 68, cantina_smuggler: 57, rebel_informant: 60,
}

const MORALE_SHIFTS = {
  lightsaber_ignition: -35, lightsaber_deflection: -35, leader_takedown: -30,
  force_choke: -28, force_push: -28, disarm: -25, crippled_leg: -18, ally_fall: -12,
  reinforcements: 20, ally_enraged: 20,
}

const STEADY_GRIP = 7
const STAGGER_IMPULSE = 3
const WRITHE_SECONDS = 20
const PICKUP_RANGE = 5.5
const PICKUP_REACH = 0.75
const GRAVITY = 9.8
const MAX_PHYSICS_STEP = 1 / 60
const STOPPING_STANCES = ['kneeling_fire', 'hands_up_surrender', 'incapacitated_writhe', 'incapacitated']

const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback
const clamp = (value, max = 100) => Math.max(0, Math.min(max, value))
const vector = (value) => [finite(value?.[0]), finite(value?.[1]), finite(value?.[2])]
const horizontalDistance = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2])

/**
 * Simulation state for one encounter. Positions are world-space [x, y, z].
 * Health, morale, adrenaline and hit damage use a 0–100 gameplay scale.
 * Reuse the state or restore its injuries and limb integrity between encounters.
 */
export function createCombatantState({
  archetype = 'moisture_farmer', temperament = 'drifter', position, facing = [0, 0, 1],
  morale = Object.hasOwn(STARTING_MORALE, archetype) ? STARTING_MORALE[archetype] : 76,
  adrenaline = 0, health = 100, legHealth = {}, torsoHealth = 1, injuries = [],
  weapon = null, backupWeapon = null, gripThreshold = STEADY_GRIP,
} = {}) {
  const state = {
    archetype, temperament, position: vector(position), facing: vector(facing), weapon, backupWeapon,
    health: clamp(finite(health, 100)), morale: clamp(finite(morale, 50)),
    adrenaline: clamp(finite(adrenaline)), gripThreshold: Math.max(0, finite(gripThreshold, STEADY_GRIP)),
    legHealth: {
      left: clamp(finite(legHealth.left, injuries.includes('limp_left') ? 0.5 : 1), 1),
      right: clamp(finite(legHealth.right, injuries.includes('limp_right') ? 0.5 : 1), 1),
    },
    torsoHealth: clamp(finite(torsoHealth, 1), 1),
    injuries: [...new Set(injuries)],
    droppedWeapon: null,
    staggerTimer: 0, staggerDuration: 0, reactionProgress: 0,
    staggerVelocity: [0, 0, 0], pushback: [0, 0, 0], yawSpin: 0, yawOffset: 0,
    stability: 1, catchFall: false, fallBlend: 0, reaction: null,
    woundClutchWeight: 0, woundTargetSocket: null, woundSocket: null,
    incapacitationPending: false, incapacitated: false, writheTimer: 0,
    tacticalStance: null, moraleStance: null, panicTimer: 0,
    moraleResolution: null, escapeDirection: null,
  }
  refreshPose(state)
  return state
}

function refreshPose(state) {
  const prone = state.incapacitationPending || state.incapacitated
  state.isEnraged = !prone && state.health > 15 && state.adrenaline >= 70
    && ENRAGE_ARCHETYPES.includes(state.archetype)
  const [tactic, bark] = state.isEnraged ? ENRAGE_PROFILES[state.archetype] : [null, null]
  state.enrageTactic = tactic
  state.bark = bark
  state.painSuppressed = state.isEnraged
  state.immuneToSurrender = state.isEnraged
  state.immuneToDefuse = state.isEnraged
  state.immuneToMindTrick = state.isEnraged
  state.immuneToIntimidate = state.isEnraged
  state.aggressionMultiplier = state.isEnraged ? 1.4 : 1
  state.attackCadenceMultiplier = state.isEnraged ? 1.35 : 1
  state.meleeDamageMultiplier = state.isEnraged ? 1.25 : 1

  const injuredLeg = Math.min(state.legHealth.left, state.legHealth.right)
  const kneeling = injuredLeg < 0.30
  const limping = injuredLeg < 0.65
  const limbStance = kneeling ? 'kneeling_fire' : limping ? 'limping' : null
  const groundStance = state.writheTimer > 0 ? 'incapacitated_writhe' : 'incapacitated'
  const moraleStance = state.isEnraged || (kneeling && state.moraleStance === 'panicked_cover')
    ? null : state.moraleStance
  state.stance = state.incapacitated ? groundStance : state.reaction
    ?? moraleStance
    ?? (kneeling ? limbStance : state.tacticalStance) ?? limbStance ?? 'ready'
  const stopped = kneeling || STOPPING_STANCES.includes(state.stance)
  // Adrenaline temporarily halves the 55% gait penalty.
  state.speedMultiplier = stopped ? 0 : limping ? (state.isEnraged ? 1 - 0.55 / 2 : 0.45) : 1
  const strideSide = Math.sign(state.legHealth.left - state.legHealth.right)
  state.strideBias = limping && !stopped ? strideSide * 0.38 : 0
  state.strideDutyCycle = { left: 0.5 + state.strideBias / 2, right: 0.5 - state.strideBias / 2 }
  state.hipTilt = state.strideBias * 0.32
  state.aimMultiplier = kneeling ? 0.72 : state.moraleStance === 'panicked_cover' ? 0.55 : 1
  const clutching = !state.isEnraged && state.torsoHealth < 0.55 && state.woundSocket !== null
  state.woundClutchWeight = clutching ? 0.85 : 0
  state.woundTargetSocket = clutching ? state.woundSocket : null
}

function addInjury(state, injury) {
  if (!state.injuries.includes(injury)) state.injuries.push(injury)
}

function changeAdrenaline(state, change) {
  state.adrenaline = clamp(state.adrenaline + change)
}

export function applyTauntAdrenaline(state, amount = 15) {
  if (!state.incapacitationPending && !state.incapacitated) {
    changeAdrenaline(state, finite(amount))
    refreshPose(state)
  }
  return state
}

function dropWeapon(state, impulse = [0, 0, 0]) {
  if (!state.weapon) return
  const [x, y, z] = state.position
  state.droppedWeapon = {
    weapon: state.weapon, pos: [x, y + 1, z],
    vel: [impulse[0] * 0.17, 2 + Math.max(0, impulse[1]) * 0.12, impulse[2] * 0.17],
    spin: [impulse[2] * 0.4 + 2, impulse[0] * 0.3, 3],
    rotation: [0, 0, 0], grounded: false, bounces: 0, groundY: y,
  }
  state.weapon = null
}

function resolveMorale(state, context) {
  const direction = context.escapeDirection ?? state.escapeDirection
  const blocked = context.cornered || context.weaponAimed || context.escapeOpen === false
  const immobile = Math.min(state.legHealth.left, state.legHealth.right) < 0.30
  const canEscape = !immobile && !blocked
    && (direction != null || context.escapeOpen === true || state.temperament === 'coward'
      || (state.weapon != null && context.escapeOpen !== false))
  return canEscape ? 'flee_rout' : 'hands_up_surrender'
}

function setEscapeDirection(state, context) {
  if (context.escapeDirection) state.escapeDirection = vector(context.escapeDirection)
  else if (context.threatPosition) {
    const [x, , z] = vector(context.threatPosition)
    state.escapeDirection = [state.position[0] - x, 0, state.position[2] - z]
  }
}

function enterMoraleStance(state, stance) {
  state.moraleStance = stance
  state.tacticalStance = null
  state.panicTimer = 0
  state.moraleResolution = null
  if (stance === 'hands_up_surrender') dropWeapon(state)
  if (stance === 'flee_rout' && Math.hypot(state.escapeDirection?.[0] ?? 0, state.escapeDirection?.[2] ?? 0) === 0) {
    state.escapeDirection = [-state.facing[0], 0, -state.facing[2]]
  }
}

export function triggerMoraleShock(state, cause, context = {}) {
  if (state.incapacitationPending || state.incapacitated || !Object.hasOwn(MORALE_SHIFTS, cause)) return state
  const shift = MORALE_SHIFTS[cause]
  state.morale = clamp(state.morale + shift)
  if (cause === 'ally_fall') changeAdrenaline(state, 22)
  setEscapeDirection(state, context)
  refreshPose(state)
  if (shift > 0 && state.morale > 32) {
    state.moraleStance = null
    state.panicTimer = 0
    state.moraleResolution = null
  } else if (state.morale <= 32 && !['hands_up_surrender', 'flee_rout'].includes(state.moraleStance)) {
    state.moraleStance = 'panicked_cover'
    if (state.morale <= 15 && state.moraleResolution === null) {
      state.panicTimer = 0.65
      state.moraleResolution = resolveMorale(state, context)
    }
  }
  refreshPose(state)
  return state
}

function disarm(state, impulse, hit) {
  dropWeapon(state, impulse)
  addInjury(state, 'disarmed_humiliation')
  const aggressive = state.temperament === 'hothead' || state.temperament === 'proud'
  if (aggressive) changeAdrenaline(state, 28)
  triggerMoraleShock(state, 'disarm', hit)
  if ((aggressive || ENRAGE_ARCHETYPES.includes(state.archetype)) && state.backupWeapon) {
    state.weapon = state.backupWeapon
    state.backupWeapon = null
    state.tacticalStance = 'melee_charge'
  } else if (state.morale >= 35 && hit.canReachWeapon !== false
    && (state.temperament === 'cold' || state.temperament === 'loyal'
      || state.archetype === 'imperial_sandtrooper')) {
    state.tacticalStance = 'scramble_pickup'
  } else if (!state.isEnraged && (state.morale < 35 || state.temperament === 'coward')) {
    enterMoraleStance(state, resolveMorale(state, hit))
  } else {
    state.tacticalStance = 'melee_charge'
  }
}

function startReaction(state, type, seconds, impulse, yaw = 0) {
  state.reaction = type
  state.staggerTimer = seconds
  state.staggerDuration = seconds
  state.reactionProgress = 0
  state.catchFall = type === 'downhill_tumble'
  state.stability = type === 'downhill_tumble' ? 0.15 : 0.45
  state.pushback = [impulse[0], 0, impulse[2]]
  state.staggerVelocity = [impulse[0] * 0.22, 0, impulse[2] * 0.22]
  state.yawSpin = yaw
}

function applyLegImpact(state, zone, damage, impulse, hit) {
  const side = zone === 'knee' ? (hit.side === 'right' ? 'right' : 'left') : zone.slice(4)
  const before = state.legHealth[side]
  const after = clamp(before - damage / 100, 1)
  state.legHealth[side] = after
  if (after < 0.65) {
    addInjury(state, `limp_${side}`)
    const crippled = before >= 0.30 && after < 0.30
    if (before >= 0.65 || crippled || Math.hypot(...impulse) >= STAGGER_IMPULSE * (state.isEnraged ? 1.4 : 1)) {
      startReaction(state, 'knee_buckle', 0.55, impulse)
    }
    if (crippled) triggerMoraleShock(state, 'crippled_leg', hit)
  }
}

function applyBodyImpact(state, zone, damage, impulse, strength, hit) {
  const shoulder = zone.startsWith('shoulder')
  const right = [state.facing[2], 0, -state.facing[0]]
  const offset = shoulder ? (zone === 'shoulder_right' ? 0.42 : -0.42) : 0
  // Signed y component of r × impulse, around the body's up axis.
  const yaw = offset * (right[2] * impulse[0] - right[0] * impulse[2])
  state.torsoHealth = clamp(state.torsoHealth - damage / 100, 1)
  state.woundSocket = shoulder ? 'shoulder_wound' : 'torso_wound'
  if (damage >= 20) addInjury(state, `scarred_${zone}`)
  const downhill = hit.downhillDir == null ? impulse : vector(hit.downhillDir)
  const downhillLength = Math.hypot(downhill[0], downhill[2])
  const downhillPush = downhillLength > 0
    ? (impulse[0] * downhill[0] + impulse[2] * downhill[2]) / downhillLength : 0
  if (hit.nearStairsOrDrop || (hit.groundSlopeDeg >= 14 && downhillPush > 0.3)) {
    startReaction(state, 'downhill_tumble', 1.15, impulse, yaw)
  } else if (strength >= STAGGER_IMPULSE * (state.isEnraged ? 1.4 : 1)) {
    startReaction(state, 'stagger', 0.46, impulse, yaw)
  }
}

export function applyLocationalHit(state, hit = {}) {
  const { zone } = hit
  if (!HIT_ZONES.includes(zone) || state.incapacitationPending || state.incapacitated) return state
  const damage = clamp(finite(hit.damage))
  const impulse = vector(hit.impulseVec)
  const strength = Math.hypot(...impulse)
  if (damage === 0 && strength === 0) return state
  // Limit the pose response and the weapon pop independently of damage.
  const motionImpulse = strength > 20 ? impulse.map((component) => component * 20 / strength) : impulse
  state.health = clamp(state.health - damage)
  if (damage > 0 && state.health > 0) changeAdrenaline(state, 18)
  refreshPose(state)
  if (zone.startsWith('leg_') || zone === 'knee') {
    applyLegImpact(state, zone, damage, motionImpulse, hit)
  } else if (zone === 'torso' || zone.startsWith('shoulder_')) {
    applyBodyImpact(state, zone, damage, motionImpulse, strength, hit)
  } else if ((zone === 'arm_right' || zone === 'hand_right') && state.weapon
    && strength > state.gripThreshold * (state.isEnraged ? 1.65 : 1)) {
    disarm(state, motionImpulse, hit)
  } else if (zone.startsWith('arm_') && damage >= 20) {
    addInjury(state, `scarred_${zone}`)
  }
  if (zone === 'head' || zone === 'arterial' || state.health === 0) {
    state.incapacitationPending = true
    if (state.reaction !== 'downhill_tumble') startReaction(state, 'stagger', 0.85, motionImpulse)
  }
  if (hit.weaponType === 'force_choke' || hit.weaponType === 'force_push'
    || hit.weaponType === 'lightsaber_deflection') triggerMoraleShock(state, hit.weaponType, hit)
  refreshPose(state)
  return state
}

function groundAt(context, x, z, fallback) {
  return finite(context.groundHeight?.(x, z), fallback)
}

function stepDroppedWeapon(weapon, dt, context) {
  for (let remaining = dt; remaining > 0 && !weapon.grounded;) {
    const step = Math.min(MAX_PHYSICS_STEP, remaining)
    remaining -= step
    const { pos, vel, rotation, spin } = weapon
    for (let axis = 0; axis < 3; axis++) {
      pos[axis] += vel[axis] * step
      rotation[axis] += spin[axis] * step
    }
    pos[1] -= GRAVITY * step * step / 2
    vel[1] -= GRAVITY * step
    const floor = groundAt(context, pos[0], pos[2], weapon.groundY)
    if (pos[1] < floor) {
      pos[1] = floor
      vel[0] *= 0.55
      vel[2] *= 0.55
      vel[1] = Math.max(0, -vel[1] * 0.34)
      for (let axis = 0; axis < 3; axis++) spin[axis] *= 0.56
      weapon.bounces++
      if (vel[1] < 0.55) {
        weapon.grounded = true
        weapon.vel = [0, 0, 0]
        weapon.spin = [0, 0, 0]
      }
    }
  }
}

function moveHorizontally(state, x, z, context) {
  state.position[0] += x
  state.position[2] += z
  state.position[1] = groundAt(context, state.position[0], state.position[2], state.position[1])
}

function advanceReaction(state, dt, context) {
  const active = Math.min(dt, state.staggerTimer)
  const decay = Math.exp(-4 * active)
  const displacement = (1 - decay) / 4
  moveHorizontally(state, state.staggerVelocity[0] * displacement,
    state.staggerVelocity[2] * displacement, context)
  state.staggerVelocity = state.staggerVelocity.map((component) => component * decay)
  state.yawOffset += state.yawSpin * displacement
  state.yawSpin *= decay
  state.staggerTimer -= active
  state.reactionProgress = 1 - state.staggerTimer / state.staggerDuration
  if (state.incapacitationPending) state.fallBlend = state.reactionProgress
  else if (state.catchFall) state.fallBlend = Math.sin(Math.PI * state.reactionProgress)
  state.stability = Math.max(state.stability, state.reactionProgress)
  if (state.staggerTimer === 0) {
    state.reaction = null
    state.catchFall = false
    state.staggerVelocity = [0, 0, 0]
    state.yawSpin = 0
    if (state.incapacitationPending) {
      state.incapacitationPending = false
      state.incapacitated = true
      state.writheTimer = WRITHE_SECONDS
    }
  }
  return dt - active
}

function stepPickup(state, dt, context) {
  const weapon = state.droppedWeapon
  if (!weapon) return
  const distance = horizontalDistance(state.position, weapon.pos)
  if (distance > PICKUP_RANGE || context.canReachWeapon === false) {
    state.tacticalStance = state.isEnraged ? 'melee_charge' : null
    if (!state.isEnraged) enterMoraleStance(state, resolveMorale(state, context))
    return
  }
  if (!weapon.grounded) return
  const [x, y, z] = weapon.pos
  const stride = Math.min(distance, dt * 3.8 * state.speedMultiplier)
  if (distance > 0) moveHorizontally(state, (x - state.position[0]) * stride / distance,
    (z - state.position[2]) * stride / distance, context)
  if (distance - stride <= PICKUP_REACH && Math.abs(y - state.position[1]) <= PICKUP_REACH) {
    state.weapon = weapon.weapon
    state.droppedWeapon = null
    state.tacticalStance = null
  }
}

function stepMeleeCharge(state, dt, context) {
  if (!context.threatPosition || context.canReachThreat === false) return
  const target = vector(context.threatPosition)
  const distance = horizontalDistance(state.position, target)
  if (distance <= 1.4) return
  const stride = Math.min(distance - 1.4, dt * 3.8 * state.speedMultiplier * state.aggressionMultiplier)
  moveHorizontally(state, (target[0] - state.position[0]) * stride / distance,
    (target[2] - state.position[2]) * stride / distance, context)
}

export function stepCombatPhysics(state, dt, context = {}) {
  const elapsed = Math.max(0, finite(dt))
  if (elapsed === 0) return state
  if (state.droppedWeapon) stepDroppedWeapon(state.droppedWeapon, elapsed, context)
  const settledTime = state.reaction ? advanceReaction(state, elapsed, context) : elapsed
  if (state.incapacitated) {
    state.writheTimer = Math.max(0, state.writheTimer - settledTime)
  } else {
    state.yawOffset *= Math.exp(-6 * settledTime)
    if (!context.engaged) changeAdrenaline(state, -4 * elapsed)
    refreshPose(state)
    let moveTime = settledTime
    if (!state.isEnraged && state.moraleResolution !== null) {
      moveTime -= Math.min(moveTime, state.panicTimer)
      state.panicTimer = Math.max(0, state.panicTimer - settledTime)
      if (state.panicTimer === 0) {
        enterMoraleStance(state, state.moraleResolution)
        refreshPose(state)
      }
    }
    if (state.stance === 'scramble_pickup') stepPickup(state, moveTime, context)
    if (state.stance === 'melee_charge') stepMeleeCharge(state, moveTime, context)
    if (state.stance === 'flee_rout' && state.escapeDirection) {
      const [x, , z] = state.escapeDirection
      const magnitude = Math.hypot(x, z)
      if (magnitude > 0) {
        const distance = moveTime * 4.2 * state.speedMultiplier
        moveHorizontally(state, distance * x / magnitude, distance * z / magnitude, context)
      }
    }
  }
  refreshPose(state)
  return state
}
