import { skyTime, TATOOINE_DAY_S } from '../sky/clock.js'
import { distanceBetween, moveToward, point } from './npcPerceptionMemory.js'

const DAY_HOURS = TATOOINE_DAY_S / 3600
const PHASES = ['twin_dawn', 'scorching_twin_noon', 'golden_twin_dusk', 'cold_desert_night']

// District-relative metres. Scene callers can supply surveyed positions and walking routes.
export const DEFAULT_DISTRICT_ANCHORS = Object.freeze(Object.fromEntries(Object.entries({
  vaporator_lines: [-31, 0, 12],
  market_stalls: [3, 0, 8],
  shaded_arcades: [-7, 0, 12],
  cantina_booths: [8, 0, 9],
  bay_94_pad: [37, 0, 10],
  sandcrawler_hull: [-36, 0, -24],
  canyon_ridge: [-59, 4, 32],
  canyon_wadi: [-47, 0, 23],
  canyon_caves: [-51, 0, 35],
  dune_camp: [-65, 0, 48],
  night_braziers: [4, 0, -10],
  garrison_checkpoint: [17, 0, -17],
  palace_gate: [59, 0, -3],
  homestead: [-23, 0, 21],
  back_alley: [5, 0, 18],
  rebel_safehouse: [-1, 0, 25],
  lars_courtyard: [96, 0, -64],
  mos_eisley_cantina: [-84, 0, 87],
  tusken_camp: [-178, 0, -128],
  krayt_bones: [145, 0, -110],
  sarlacc_rim: [198, 0, 162],
  wreck_yard: [165, 0, -135],
}).map(([id, position]) => [id, Object.freeze(position)])))

function schedule(entries, shelter) {
  return Object.freeze({
    ...Object.fromEntries(entries.map(([activity, anchorId], index) => [
      PHASES[index], Object.freeze({ activity, anchorId }),
    ])),
    shelter: Object.freeze(shelter),
  })
}

export const ROUTINES = Object.freeze({
  moisture_farmer: schedule([
    ['inspect_vaporators', 'vaporator_lines'], ['rest_in_shade', 'shaded_arcades'],
    ['harvest_condensation', 'vaporator_lines'], ['sleep_at_homestead', 'homestead'],
  ], ['homestead', 'shaded_arcades', 'cantina_booths']),
  cantina_smuggler: schedule([
    ['unload_night_cargo', 'bay_94_pad'], ['trade_under_cover', 'cantina_booths'],
    ['meet_freight_crews', 'cantina_booths'], ['play_sabacc', 'cantina_booths'],
  ], ['cantina_booths', 'shaded_arcades']),
  bounty_hunter: schedule([
    ['scan_incoming_freighters', 'bay_94_pad'], ['check_contracts', 'shaded_arcades'],
    ['track_through_market', 'market_stalls'], ['watch_cantina_exits', 'back_alley'],
  ], []),
  jawa_trader: schedule([
    ['scavenge_wadi', 'canyon_wadi'], ['swap_droid_parts', 'market_stalls'],
    ['return_with_scrap', 'sandcrawler_hull'], ['service_droids', 'sandcrawler_hull'],
  ], ['sandcrawler_hull', 'shaded_arcades']),
  tusken_raider: schedule([
    ['watch_the_ridge', 'canyon_ridge'], ['wait_in_mesa_shadow', 'canyon_caves'],
    ['patrol_ridge', 'canyon_ridge'], ['watch_campfire', 'dune_camp'],
  ], []),
  imperial_sandtrooper: schedule([
    ['set_up_checkpoint', 'garrison_checkpoint'], ['guard_shaded_arch', 'shaded_arcades'],
    ['sweep_market', 'market_stalls'], ['patrol_braziers', 'night_braziers'],
  ], []),
  jabba_enforcer: schedule([
    ['guard_palace_gate', 'palace_gate'], ['collect_market_tribute', 'market_stalls'],
    ['check_cargo_seals', 'bay_94_pad'], ['meet_cartel_contacts', 'cantina_booths'],
  ], ['cantina_booths', 'shaded_arcades']),
  rebel_informant: schedule([
    ['survey_checkpoints', 'market_stalls'], ['watch_from_shade', 'shaded_arcades'],
    ['hand_off_intel', 'back_alley'], ['relay_reports', 'rebel_safehouse'],
  ], ['rebel_safehouse', 'shaded_arcades']),
})

export function getThermalPhase(clock, weather = {}) {
  if ((weather.haboobIntensity ?? 0) > 0.55) return 'haboob_shelter'
  const localHour = typeof clock === 'number' ? clock : clock.hour
  const hour = ((localHour % DAY_HOURS) + DAY_HOURS) % DAY_HOURS
  if (hour < 4.5 || hour >= 19.5) return 'cold_desert_night'
  if (hour < 8.5) return 'twin_dawn'
  if (hour < 16) return 'scorching_twin_noon'
  return 'golden_twin_dusk'
}

/**
 * Evaluates storm-aware posture, shelter intent and movement modulation for any archetype.
 * Civilians hustle to interior/arcade shelter when haboob or wind peaks; sandtroopers,
 * Tuskens and bounty hunters hold ground in a braced wind stance.
 */
export function getStormReaction(archetype, weather = {}) {
  const scheduleForNpc = ROUTINES[archetype]
  const haboob = Math.max(0, weather.haboobIntensity ?? weather.storm ?? 0)
  const windSpeed = Math.max(0, weather.windSpeed ?? 0)
  const severe = haboob > 0.55 || windSpeed >= 14
  const gusty = haboob > 0.25 || windSpeed >= 9
  const seeksShelter = Boolean(scheduleForNpc?.shelter?.length)
  if (severe) {
    return seeksShelter
      ? { reacting: true, severity: 'severe', seeksShelter: true, posture: 'hunched_shelter_run', speedFactor: 1.35, clothGustFactor: 2.2 }
      : { reacting: true, severity: 'severe', seeksShelter: false, posture: 'braced_wind_stance', speedFactor: 0.72, clothGustFactor: 2.5 }
  }
  if (gusty) {
    return { reacting: true, severity: 'gusty', seeksShelter: false, posture: 'shielding_eyes', speedFactor: 0.9, clothGustFactor: 1.45 }
  }
  return { reacting: false, severity: 'calm', seeksShelter: false, posture: 'normal', speedFactor: 1.0, clothGustFactor: 1.0 }
}

function anchorAt(anchors, id) {
  const anchor = anchors[id] ?? DEFAULT_DISTRICT_ANCHORS[id]
  return { destination: point(anchor.position ?? anchor), waypoints: (anchor.waypoints ?? []).map(point) }
}

export function getScheduledActivity(archetype, clock, weather = {}, anchors = {}, from) {
  const scheduleForNpc = ROUTINES[archetype]
  if (!scheduleForNpc) throw new RangeError(`Unknown Tatooine routine: ${archetype}`)
  const thermalPhase = getThermalPhase(clock)
  const phase = getThermalPhase(clock, weather)
  if (phase === 'haboob_shelter' && scheduleForNpc.shelter.length) {
    let anchorId = scheduleForNpc.shelter[0]
    if (from) {
      const position = point(from)
      for (const candidate of scheduleForNpc.shelter.slice(1)) {
        if (distanceBetween(position, anchorAt(anchors, candidate).destination)
          < distanceBetween(position, anchorAt(anchors, anchorId).destination)) anchorId = candidate
      }
    }
    return { phase, thermalPhase, activity: 'weather_shelter', anchorId, ...anchorAt(anchors, anchorId) }
  }
  const scheduled = scheduleForNpc[thermalPhase]
  return { phase, thermalPhase, ...scheduled, ...anchorAt(anchors, scheduled.anchorId) }
}

export function stepDailyRoutine(npc, tSeconds, dt, {
  seed, clock = skyTime(tSeconds, seed), weather = {}, districtAnchors = {}, paused = false, speed = 1.75,
} = {}) {
  const routine = npc.routine
  // Keep the selected refuge until the storm passes, even if the route doubles back.
  const from = routine?.phase === 'haboob_shelter' && routine.activity === 'weather_shelter'
    ? routine.destination : npc.position
  const next = getScheduledActivity(npc.archetype, clock, weather, districtAnchors, from)
  const changed = routine?.anchorId !== next.anchorId
  const waypointIndex = changed ? 0 : routine.waypointIndex
  const route = [...next.waypoints, next.destination]
  let waypoint = waypointIndex
  let remaining = Math.max(0, dt * speed)
  if (!paused) {
    while (waypoint < route.length) {
      const distance = distanceBetween(npc.position, route[waypoint])
      moveToward(npc, route[waypoint], remaining)
      if (remaining < distance) break
      remaining -= distance
      waypoint++
    }
  }
  const arrived = waypoint === route.length && distanceBetween(npc.position, next.destination) < 0.001
  npc.routine = { ...next, arrived, waypointIndex: arrived ? waypoint : Math.min(waypoint, route.length - 1) }
  return npc.routine
}
