// The Star Destroyer's crew as minds: who each one is, what they see of the
// one walked (Vader or Piett, ./people.js), how afraid, steady and loyal they
// are, what watch they keep and what they tell each other. Pure: no three.js,
// no DOM. It keeps the shape of Tatooine's townsfolk (src/tatooine/ai/
// npcPerceptionMemory.js: the same sight cones, a stare timer, a
// `memoryRecord` of trust and grudge, `gossip`), so one HUD and one ledger
// read both, and adds what a warship has and a street has not: rank, a
// watch that changes with the alarm, and dread of the Force.
//
// Distances are metres on the deck (x, z; y is height), seconds are the
// tour's clock, yaw 0 looks to the bow (−z) as ./people.js and ./deckCrew.js
// read it. Every meter is 0 … 1.
//
//   CREW_ARCHETYPES: the seven kinds of person aboard, Vader among them for
//     when Piett is the one walked
//   createCrewMember({ id, archetype, … }) → npc
//   stepCrewPerception(npc, player, dt, context) → npc.perception
//   witnessCrewEvent(npc, event, context) → { perceived, reaction }
//   nextRoutine(npc, context) → a ROUTINES state (pure);  stepRoutine(npc, dt, context)
//   setRoutine(npc, state, tSeconds);  routineBehaviour(state) → { posture, pace, chatter }
//   propagateDeckGossip(crewList, event, room, options) → ids told
//   recordCrewGrudge(npc, amount, injury?) → npc.memoryRecord
//   crewLedgerId(npc), ledgerWho(npc), crewName(id, archetype), memoryFromFacts(facts) → the living cast's ids and facts
//   peopleFor(crewList, room) → [{ id, archetype, place }]   who stands in a room (the Force's sense lights them)

import { nameFrom, worldId } from '../../lib/npc/world.js';

export const FOCAL_DOT = Math.cos((38 * Math.PI) / 180);
export const PERIPHERAL_DOT = Math.cos((78 * Math.PI) / 180);
export const ZONES = Object.freeze({ intrusion: 1.3, command: 2.8, social: 5.5 });
// a salute is given on coming into the command zone and given again only once the one saluted
// has gone this much further out than the zone's edge, so pacing at its line salutes once
export const SALUTE_LEAVE = 1.15;
// how far the eye reaches in each cone; the peripheral catches only what moves
export const SIGHT = Object.freeze({ focal: 24, peripheral: 10 });
// a stare's seconds: noticed, uneasy under it, and no longer to be borne
export const STARE = Object.freeze({ notice: 1.6, uneasy: 3.5, breaks: 6 });
export const ROUTINES = Object.freeze(['normal_watch', 'red_alert', 'post_victory', 'reprimanded', 'saluting']);
// how long a passing watch lasts before it gives way, in seconds
export const ROUTINE_SECONDS = Object.freeze({ post_victory: 20, reprimanded: 12, saluting: 1.6 });
// what the Force is heard as, and how far, by power (./force.js's names). The sense is not
// here: it reaches out and moves nothing, and nobody feels it.
export const FORCE_DREAD = Object.freeze({ push: 0.22, pull: 0.2, grip: 0.42, throw: 0.3, slam: 0.36 });
const HEARD = 12;
const WITNESSED = 6;
// a frame's step is never longer than this, however long the tab slept
export const MAX_DT = 0.1;
// a face holds its mood at least this long before it changes again (no flicker at a bound)
export const MOOD_DWELL = 1.5;
// the same happening twice within this many seconds is counted once
export const EVENT_WINDOW = 0.5;
const stepOf = (dt) => Math.min(MAX_DT, Math.max(0, Number.isFinite(dt) ? dt : 0));

export function clamp(value, min = 0, max = 1) {
  return Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));
}

function kind(data) {
  return Object.freeze({ ...data, temperaments: Object.freeze(data.temperaments) });
}

// rank: who answers to whom (the higher outranks); resolve: how little dread
// shakes them; post: where they keep watch when nothing has moved them
export const CREW_ARCHETYPES = Object.freeze({
  admiral_piett: kind({
    label: 'Admiral', body: 'admiral', person: 'piett', rank: 8, post: 'bridge',
    temperaments: ['loyal', 'cold'], fear: 0.32, morale: 0.72, loyalty: 0.92, resolve: 0.6, mindTrickSusceptibility: 0.3,
  }),
  bridge_officer: kind({
    label: 'Bridge Officer', body: 'officer', rank: 4, post: 'bridge',
    temperaments: ['loyal', 'proud', 'coward'], fear: 0.3, morale: 0.62, loyalty: 0.76, resolve: 0.4, mindTrickSusceptibility: 0.6,
  }),
  pit_tech: kind({
    label: 'Crew Pit Technician', body: 'officer', rank: 2, post: 'bridge',
    temperaments: ['coward', 'loyal', 'drifter'], fear: 0.38, morale: 0.56, loyalty: 0.62, resolve: 0.25, mindTrickSusceptibility: 0.8,
  }),
  stormtrooper: kind({
    label: 'Stormtrooper', body: 'trooper', rank: 3, post: 'hangar',
    temperaments: ['loyal', 'cold', 'proud'], fear: 0.18, morale: 0.7, loyalty: 0.86, resolve: 0.62, mindTrickSusceptibility: 0.82,
  }),
  hangar_officer: kind({
    label: 'Hangar Deck Officer', body: 'officer', rank: 5, post: 'hangar',
    temperaments: ['proud', 'hothead', 'loyal'], fear: 0.28, morale: 0.64, loyalty: 0.7, resolve: 0.45, mindTrickSusceptibility: 0.55,
  }),
  gunnery_officer: kind({
    label: 'Gunnery Officer', body: 'officer', rank: 5, post: 'gunnery',
    temperaments: ['cold', 'proud', 'loyal'], fear: 0.25, morale: 0.66, loyalty: 0.72, resolve: 0.5, mindTrickSusceptibility: 0.5,
  }),
  darth_vader: kind({
    label: 'Lord Vader', body: 'vader', person: 'vader', rank: 10, post: 'bridge',
    temperaments: ['cold', 'proud'], fear: 0, morale: 0.9, loyalty: 1, resolve: 1, mindTrickSusceptibility: 0,
  }),
});

// the ranks the two people walked hold, for whoever they meet
export const PLAYER_RANK = Object.freeze({ vader: 10, piett: 8 });

export const archetypeOf = (npc) => (Object.hasOwn(CREW_ARCHETYPES, npc?.archetype) ? CREW_ARCHETYPES[npc.archetype] : null);
export const isVader = (npc) => npc?.archetype === 'darth_vader';

// A place as the deck reads it: [x, z], [x, y, z] or { x, y?, z }.
export function deckPoint(value) {
  if (Array.isArray(value)) return value.length === 2 ? [value[0], 0, value[1]] : [value[0] ?? 0, value[1] ?? 0, value[2] ?? 0];
  return [value?.x ?? 0, value?.y ?? 0, value?.z ?? 0];
}
// the way a yaw looks, on the deck (yaw 0 to the bow, −z)
export const forwardOf = (yaw = 0) => [-Math.sin(yaw), 0, -Math.cos(yaw)];
export const yawToward = (from, to) => Math.atan2(-(to[0] - from[0]), -(to[2] - from[2]));
export const deckDistance = (a, b) => Math.hypot(b[0] - a[0], b[2] - a[2]);

// the cosine between a forward and the way to a point, on the deck's plane
export function lookDot(from, to, forward) {
  const dx = to[0] - from[0], dz = to[2] - from[2];
  const d = Math.hypot(dx, dz);
  const f = Math.hypot(forward[0], forward[2]);
  if (d === 0) return 1;
  if (f === 0) return -1;
  return (forward[0] * dx + forward[2] * dz) / (d * f);
}

export function zoneOf(distance) {
  if (distance <= ZONES.intrusion) return 'intrusion';
  if (distance <= ZONES.command) return 'command';
  if (distance <= ZONES.social) return 'social';
  return 'outside';
}

// Tatooine's stages, so a grudge reads the same in both places
export function grudgeStage(score) {
  if (score >= 75) return 'murderous_nemesis';
  if (score >= 45) return 'vengeful';
  if (score >= 20) return 'resentful';
  return 'none';
}

// A nameless crewman is called by the ship's own designation for their post,
// drawn from their seed (world.js's nameFrom): the same seed, the same name.
const DESIGNATION = Object.freeze({
  bridge_officer: 'BR-', pit_tech: 'PT-', stormtrooper: 'TK-', hangar_officer: 'HG-', gunnery_officer: 'GN-',
});
const DIGITS = Object.freeze({
  middles: ['1', '2', '3', '4', '5', '6', '7', '8', '9'],
  ends: ['07', '15', '30', '38', '44', '52', '63', '76', '88', '93'],
});
const KNOWN_NAME = Object.freeze({ admiral_piett: 'Admiral Piett', darth_vader: 'Darth Vader' });
export function crewName(id, archetype) {
  if (KNOWN_NAME[archetype]) return KNOWN_NAME[archetype];
  const start = DESIGNATION[archetype] ?? DESIGNATION.bridge_officer;
  return nameFrom(String(id), { world: 'destroyer', parts: { starts: [start], ...DIGITS } });
}

export function createCrewMember({
  id, archetype = 'bridge_officer', name = null, temperament = null, room = null,
  at = [0, 0], yaw = 0, memoryRecord = {}, meters = {},
} = {}) {
  const data = CREW_ARCHETYPES[archetype] ?? CREW_ARCHETYPES.bridge_officer;
  const grudgeScore = clamp(memoryRecord.grudgeScore ?? 0, 0, 100);
  return {
    id, name: name ?? crewName(id, CREW_ARCHETYPES[archetype] ? archetype : 'bridge_officer'), title: data.label,
    archetype: CREW_ARCHETYPES[archetype] ? archetype : 'bridge_officer',
    temperament: temperament ?? data.temperaments[0], faction: 'imperial', rank: data.rank,
    room: room ?? data.post, position: deckPoint(at), facing: forwardOf(yaw), yaw, mood: 'calm', moodAt: -Infinity,
    meters: {
      fear: clamp(meters.fear ?? data.fear), morale: clamp(meters.morale ?? data.morale), loyalty: clamp(meters.loyalty ?? data.loyalty),
    },
    memoryRecord: {
      trust: clamp(memoryRecord.trust ?? 0, -100, 100), grudgeScore, grudgeStage: grudgeStage(grudgeScore),
      scarsAndInjuries: [...(memoryRecord.scarsAndInjuries ?? [])],
      lastSeenTrespassAt: null, lastSeenTrespassIdentity: null,
    },
    perception: {
      stareSeconds: 0, zone: 'outside', sector: null, canSeePlayer: false, recognizedPlayer: false,
      distance: Infinity, reaction: null, saluted: false, witnessed: [], recent: [],
    },
    witness: { state: 'none' },
    gossip: { received: new Set(), suspicion: 0, caution: 0 },
    routine: { state: 'normal_watch', since: 0, before: 'normal_watch' },
  };
}

// The cone a point falls in, or null: focal at any pace, peripheral only for what moves.
export function sightOf(npc, position, { moving = false, lineOfSight } = {}) {
  const distance = deckDistance(npc.position, position);
  const dot = lookDot(npc.position, position, npc.facing);
  const sector = distance <= SIGHT.focal && dot >= FOCAL_DOT ? 'focal'
    : moving && distance <= SIGHT.peripheral && dot >= PERIPHERAL_DOT ? 'peripheral' : null;
  return sector && (lineOfSight?.(npc.position, position) ?? true) ? sector : null;
}

export function recordCrewGrudge(npc, amount, injury) {
  const memory = npc.memoryRecord;
  if (injury && !memory.scarsAndInjuries.includes(injury)) memory.scarsAndInjuries.push(injury);
  memory.grudgeScore = clamp(memory.grudgeScore + amount, 0, 100);
  memory.grudgeStage = grudgeStage(memory.grudgeScore);
  memory.trust = clamp(memory.trust - amount * 0.6, -100, 100);
  return memory;
}

// The mood a face shows, from the meters and what is being said: Tatooine's
// words where they mean the same (calm, cautious, panicked), and one of the
// ship's own for a crew that has stopped believing (shaken).
export function moodOf(npc) {
  if (isVader(npc)) return npc.perception.stareSeconds >= STARE.uneasy ? 'impatient' : 'calm';
  const { fear, morale } = npc.meters;
  if (fear >= 0.78) return 'panicked';
  if (morale <= 0.25) return 'shaken';
  if (fear >= 0.5 || npc.gossip.caution >= 0.1 || npc.memoryRecord.grudgeScore >= 20) return 'cautious';
  return 'calm';
}

// The mood shown changes only once the last has held MOOD_DWELL seconds, so a
// meter sat on a bound does not flicker the face between two tiers.
export function settleMood(npc, tSeconds = 0) {
  const want = moodOf(npc);
  if (want !== npc.mood && tSeconds - (npc.moodAt ?? -Infinity) >= MOOD_DWELL) {
    npc.mood = want;
    npc.moodAt = tSeconds;
  }
  return npc.mood;
}

const ease = (value, toward, rate, dt) => value + (toward - value) * Math.min(1, rate * dt);

// What the face does about the one walked this frame, or null.
function reactionTo(npc, player, p, data, entered) {
  if (isVader(npc)) {
    if (!p.canSeePlayer) return null;
    if (p.zone === 'intrusion') return 'loom';
    return p.stareSeconds >= STARE.uneasy ? 'impatient' : p.zone === 'command' ? 'regard' : null;
  }
  if (!p.canSeePlayer) return null;
  const outranked = (PLAYER_RANK[player.who] ?? 0) > data.rank;
  if (outranked && entered && !p.saluted) return 'salute';
  if (player.who === 'vader') {
    if (p.zone === 'intrusion' && npc.meters.fear >= 0.55) return 'step_back';
    if (p.stareSeconds >= STARE.breaks) return npc.temperament === 'coward' ? 'avert_eyes' : 'stand_rigid';
    if (p.stareSeconds >= STARE.notice || p.zone === 'command' || p.zone === 'intrusion') return 'attention';
    return null;
  }
  if (p.zone === 'intrusion' || p.zone === 'command') return outranked ? 'attention' : 'nod';
  return p.stareSeconds >= STARE.uneasy ? 'nod' : null;
}

// Each frame: where the one walked is to this person, how long they have
// been stared at, what it does to their nerve, and how their face answers.
// player: { who: 'vader' | 'piett', position, yaw? | facing?, isMoving?, room? }
// context: { tSeconds?, lineOfSight? }
export function stepCrewPerception(npc, player = {}, dt = 0, context = {}) {
  const p = npc.perception;
  const data = archetypeOf(npc) ?? CREW_ARCHETYPES.bridge_officer;
  const elapsed = stepOf(dt);
  const here = player.room == null || npc.room == null || player.room === npc.room;
  const at = player.position && here ? deckPoint(player.position) : null;
  // the walked one is never seen by his own figure: Piett walking is not the admiral standing
  const self = data.person && data.person === player.who;
  const distance = at && !self ? deckDistance(npc.position, at) : Infinity;
  const sector = at && !self ? sightOf(npc, at, { moving: player.isMoving, lineOfSight: context.lineOfSight }) : null;
  const zone = zoneOf(distance);
  const forward = player.facing ? deckPoint(player.facing) : forwardOf(player.yaw ?? 0);
  const staring = Boolean(sector) && distance < 8.5 && lookDot(at, npc.position, forward) > 0.92;
  const wasNear = p.zone === 'command' || p.zone === 'intrusion';
  const near = zone === 'command' || zone === 'intrusion';
  p.distance = distance;
  p.zone = zone;
  p.sector = sector;
  p.canSeePlayer = Boolean(sector);
  p.recognizedPlayer = Boolean(sector);
  p.stareSeconds = staring ? p.stareSeconds + elapsed : 0;
  if (distance > ZONES.command * SALUTE_LEAVE) p.saluted = false;

  // Vader near is dread for all but those who fear little; Piett near is only a superior's eye
  if (!isVader(npc)) {
    const base = data.fear;
    const presence = player.who === 'vader' && sector && near ? (zone === 'intrusion' ? 0.14 : 0.08)
      : player.who === 'vader' && sector ? 0.025 : 0;
    const stare = staring && p.stareSeconds >= STARE.notice ? (player.who === 'vader' ? 0.06 : 0.02) : 0;
    const rise = (presence + stare) * (1 - data.resolve * 0.7) * elapsed;
    npc.meters.fear = rise > 0 ? clamp(npc.meters.fear + rise) : clamp(ease(npc.meters.fear, base, 0.04, elapsed));
    npc.meters.morale = clamp(ease(npc.meters.morale, data.morale, 0.01, elapsed));
  }
  const reaction = reactionTo(npc, player, p, data, near && !wasNear);
  if (reaction === 'salute') {
    p.saluted = true;
    setRoutine(npc, 'saluting', context.tSeconds ?? 0);
  }
  p.reaction = reaction;
  settleMood(npc, context.tSeconds ?? 0);
  return p;
}

// what each happening does: [fear, morale, loyalty] added for one who saw it
// whole (severity 1), and the face it draws
const EVENT_EFFECT = Object.freeze({
  force: { fear: 0.3, morale: -0.05, loyalty: 0, reaction: 'flinch' },
  red_alert: { fear: 0.06, morale: -0.04, loyalty: 0, reaction: 'brace' },
  hit: { fear: 0.1, morale: -0.07, loyalty: 0, reaction: 'brace' },
  victory: { fear: -0.15, morale: 0.22, loyalty: 0.04, reaction: 'cheer' },
  reprimand: { fear: 0.12, morale: -0.04, loyalty: 0, reaction: 'stiffen' },
  dismissed: { fear: -0.12, morale: 0.08, loyalty: 0.02, reaction: 'nod' },
});
// what the whole ship knows at once, by klaxon or by the shake of the hull
const SHIPWIDE = new Set(['red_alert', 'hit', 'victory']);

// Something happened near this person, or to the whole ship. event:
// { id?, type: 'force' | 'red_alert' | 'hit' | 'victory' | 'reprimand' | 'dismissed',
//   power?, position?, room?, severity? (0 … 1), targetId?, by? }
export function witnessCrewEvent(npc, event = {}, context = {}) {
  const effect = EVENT_EFFECT[event.type];
  if (!effect || isVader(npc)) return { perceived: false, reaction: null };
  // a power nobody feels (the sense) is no happening at all
  if (event.type === 'force' && !Object.hasOwn(FORCE_DREAD, event.power)) return { perceived: false, reaction: null };
  const data = archetypeOf(npc) ?? CREW_ARCHETYPES.bridge_officer;
  const t = context.tSeconds ?? 0;
  const target = event.targetId != null && event.targetId === npc.id;
  let perceived = SHIPWIDE.has(event.type) || target;
  if (!perceived && (event.room == null || event.room === npc.room)) {
    const at = event.position ? deckPoint(event.position) : null;
    perceived = !at || Boolean(sightOf(npc, at, { moving: true, lineOfSight: context.lineOfSight })) || deckDistance(npc.position, at) <= HEARD;
  }
  if (!perceived) return { perceived: false, reaction: null };
  const key = event.id != null ? `id:${event.id}` : `${event.type}:${event.power ?? ''}:${event.targetId ?? ''}`;
  const recent = npc.perception.recent;
  if (recent.some((r) => r.key === key && (event.id != null || Math.abs(t - r.at) < EVENT_WINDOW))) {
    return { perceived: true, reaction: null, duplicate: true };
  }
  npc.perception.recent = [...recent.filter((r) => Math.abs(t - r.at) < 30), { key, at: t }].slice(-WITNESSED * 2);
  const severity = clamp(event.severity ?? (event.type === 'force' ? FORCE_DREAD[event.power] / FORCE_DREAD.grip : 1));
  const dread = 1 - data.resolve * 0.5;
  const weight = target ? 1.6 : 1;
  npc.meters.fear = clamp(npc.meters.fear + effect.fear * severity * weight * (effect.fear > 0 ? dread : 1));
  npc.meters.morale = clamp(npc.meters.morale + effect.morale * severity * weight);
  npc.meters.loyalty = clamp(npc.meters.loyalty + effect.loyalty * severity);
  let reaction = effect.reaction;
  if (event.type === 'force') {
    if (target && event.power === 'grip') {
      reaction = 'throat_clutch';
      recordCrewGrudge(npc, 6, 'bruised_throat');
      // a proud officer choked before his juniors serves a little less willingly after
      if (npc.temperament === 'proud') npc.meters.loyalty = clamp(npc.meters.loyalty - 0.04);
    } else if (npc.meters.fear >= 0.7) reaction = 'gasp';
  } else if (event.type === 'reprimand' && target) {
    reaction = 'kneel';
    npc.meters.fear = clamp(npc.meters.fear + 0.18);
    npc.meters.morale = clamp(npc.meters.morale - 0.1);
    recordCrewGrudge(npc, 4);
    setRoutine(npc, 'reprimanded', t);
  } else if (event.type === 'victory') setRoutine(npc, 'post_victory', t);
  else if (event.type === 'red_alert') setRoutine(npc, 'red_alert', t);
  else if (event.type === 'dismissed' && target && npc.routine.state === 'reprimanded') setRoutine(npc, 'normal_watch', t);
  npc.perception.witnessed = [...npc.perception.witnessed, { type: event.type, power: event.power ?? null, at: t, target }].slice(-WITNESSED);
  settleMood(npc, t);
  return { perceived: true, reaction };
}

export function setRoutine(npc, state, tSeconds = 0) {
  if (!ROUTINES.includes(state)) return npc.routine;
  const r = npc.routine;
  if (r.state === state) return r;
  if (state === 'saluting') r.before = r.state;
  r.state = state;
  r.since = tSeconds;
  return r;
}

// The watch this person should keep now (pure). The alarm outranks a quiet
// watch, a reprimand outranks the alarm until it has been served, and a salute
// is a moment taken from whatever came before it.
// context: { tSeconds, alarm: 'none' | 'alert' | 'red' }
export function nextRoutine(npc, { tSeconds = 0, alarm = 'none' } = {}) {
  const { state, since, before } = npc.routine;
  const age = tSeconds - since;
  const settled = alarm === 'red' ? 'red_alert' : 'normal_watch';
  switch (state) {
    case 'saluting': return age >= ROUTINE_SECONDS.saluting ? (before === 'saluting' ? settled : before) : state;
    case 'reprimanded': return age >= ROUTINE_SECONDS.reprimanded ? settled : state;
    case 'post_victory': return alarm === 'red' ? 'red_alert' : age >= ROUTINE_SECONDS.post_victory ? 'normal_watch' : state;
    case 'red_alert': return alarm === 'red' ? state : 'normal_watch';
    default: return settled;
  }
}

export function stepRoutine(npc, dt = 0, context = {}) {
  const next = nextRoutine(npc, context);
  if (next !== npc.routine.state) {
    const r = npc.routine;
    r.state = next;
    r.since = context.tSeconds ?? 0;
  }
  if (npc.routine.state === 'post_victory') npc.meters.morale = clamp(npc.meters.morale + 0.004 * stepOf(dt));
  return npc.routine;
}

// How a watch is carried: the stance, a beat's pace as a share of its own, and
// whether the crew talk among themselves.
const BEHAVIOUR = Object.freeze({
  normal_watch: Object.freeze({ posture: 'at_ease', pace: 1, chatter: true }),
  red_alert: Object.freeze({ posture: 'action_station', pace: 1.6, chatter: false }),
  post_victory: Object.freeze({ posture: 'relaxed', pace: 0.9, chatter: true }),
  reprimanded: Object.freeze({ posture: 'rigid', pace: 0, chatter: false }),
  saluting: Object.freeze({ posture: 'salute', pace: 0, chatter: false }),
});
export const routineBehaviour = (state) => BEHAVIOUR[state] ?? BEHAVIOUR.normal_watch;

// how much a piece of deck gossip unsettles a listener at the source's side (severity 1)
const GOSSIP_WEIGHT = Object.freeze({ force: 0.32, force_intimidation: 0.4, reprimand: 0.24, throat_grip: 0.5, dismissed: -0.1 });
const GOSSIP_FALLOFF = 8;

// What Vader did, as each officer in `room` perceived it for themselves: one
// who saw it (in their sight, within `radius`) or heard it (within `hearing`)
// grows warier, the nearer the more; one who did neither learns nothing
// (decisions/2026-12-13-the-cast-changes-only-who-was-there.md: only those
// present change, and only in this visit's state, never the saved cast).
// Not the source, not Vader, nobody twice for one happening. event: { id,
// type, position?, severity?, sourceId?, at? }. Returns the ids who perceived
// it. Caution is capped, and fear rises by half of it.
export function propagateDeckGossip(crewList = [], event = {}, room = null, { radius = 12, hearing = 8, lineOfSight } = {}) {
  const weight = GOSSIP_WEIGHT[event.type];
  if (weight == null) return [];
  const id = event.id ?? `${event.type}@${event.at ?? 0}`;
  const source = deckPoint(event.position ?? [0, 0]);
  const severity = clamp(event.severity ?? 1);
  const told = [];
  for (const npc of crewList) {
    if (!npc || isVader(npc) || npc.id === event.sourceId || npc.gossip.received.has(id)) continue;
    if (room != null && npc.room !== room) continue;
    const distance = deckDistance(source, npc.position);
    if (distance > radius) continue;
    const saw = Boolean(sightOf(npc, source, { moving: true, lineOfSight }));
    if (!saw && distance > hearing) continue;
    const amount = weight * severity * Math.exp(-distance / GOSSIP_FALLOFF);
    npc.gossip.received.add(id);
    npc.gossip.caution = clamp(npc.gossip.caution + amount, 0, 0.8);
    npc.gossip.suspicion = clamp(npc.gossip.suspicion + Math.max(0, amount) * 100, 0, 100);
    if (amount > 0) npc.meters.fear = clamp(npc.meters.fear + amount * 0.5 * (1 - (archetypeOf(npc)?.resolve ?? 0.4) * 0.5));
    else npc.meters.morale = clamp(npc.meters.morale - amount * 0.5);
    settleMood(npc, event.at ?? 0);
    told.push(npc.id);
  }
  return told;
}

// The living cast's names (src/lib/npc/world.js): the two known people by the
// home universe's ids (bare `vader` and `piett`, as the map has them),
// everyone else as the Destroyer's own nameless, by room and post.
export const CAST_WORLD = 'destroyer';
// each kind's part in a fight, in persona.js's roles (src/lib/npc/peoples.js's ROLES)
export const CAST_ROLE = Object.freeze({
  bridge_officer: 'caller', pit_tech: 'watcher', stormtrooper: 'fodder', hangar_officer: 'caller', gunnery_officer: 'heavy',
});
export function crewLedgerId(npc) {
  const person = archetypeOf(npc)?.person;
  return person ?? worldId(CAST_WORLD, `${npc.room ?? 'deck'}:${npc.id}`);
}
export function ledgerWho(npc) {
  const person = archetypeOf(npc)?.person;
  if (person) return { seed: person, authored: true };
  return { seed: String(npc.id), role: CAST_ROLE[npc.archetype] ?? 'watcher' };
}

// Who stands in a room, for whatever lights or counts them (the Force's sense).
export function peopleFor(crewList = [], room = null) {
  return crewList.filter((n) => n && !n.hidden && (room == null || n.room === room))
    .map((n) => ({ id: n.id, archetype: n.archetype, place: [...n.position] }));
}

// What a person remembers of earlier visits (world.js's factsOf) as the
// memory this module keeps: a grudge counted there is a grudge here.
export function memoryFromFacts(facts = {}) {
  const grudge = Math.max(0, facts.grudge ?? 0);
  const kind = Math.max(0, facts.spoke ?? 0) - grudge;
  const grudgeScore = clamp(grudge * 12, 0, 100);
  return { grudgeScore, trust: clamp(kind * 6 - grudge * 8, -100, 100), scarsAndInjuries: grudge >= 2 ? ['bruised_throat'] : [] };
}
