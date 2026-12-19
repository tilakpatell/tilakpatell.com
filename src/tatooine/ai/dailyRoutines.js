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
