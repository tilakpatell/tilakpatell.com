// The crew's minds joined to the walked decks: whom a held focus has, the
// acts its keys speak, the HUD's model, the living cast's memory of every
// meeting, and how each figure should carry itself. tour.js owns the keys,
// the figures and the one cast; this decides and remembers. No key is bound
// here and no event listened to: the caller hands in a letter.
//
// The letters are shared with the Force (./tour.js's POWER_KEYS: Q push, F
// pull, G grip, R throw, X slam, C sense). They are the dialogue's only while
// the player holds focus (src/lib/ai/socialFocus.js's rule: a hold belongs to
// the person it found until release; losing them never addresses a
// neighbour) and the Force is holding nothing (G grips, and G again throws:
// that second G is never a word). Without a hold, the Force has every key.
// Using a power near the crew is felt by them (notifyForceEvent).
//
//   findFocusedNpc(npcs, eyePos, eyeYaw, maxDist = 4.8, maxAngleRad = 0.38) → npc | null   (pure)
//     the candidate in the eye; never by itself a lock
//   stepFocus(state, { candidate, held, forceBusy, dt }) → { target, owns }   (pure; state from createFocus())
//   forceReactions(npcs, powerName, casterPos, radius, options) → [{ id, reaction, target }]
//   createPose() / triggerPose(pose, weights, holdSeconds) / stepPose(pose, dt, targetYaw?)
//   POSE_CLIPS: the clip each pose weight plays; playablePose(pose, has) keeps only those a body has
//   createCrewInteraction({ crew, cast? | storage?, now?, hud? | container?, doc?, onResult? }) → {
//     npcs, focused, locked, hold, force, model,
//     focus(eyePos, eyeYaw, player, { held, forceBusy, dt }) → the person whose keys these are, or null
//     press(letter, down, player, world) → true when the letter was the dialogue's (the caller skips the Force)
//     interact(npcId, action, player, world), notifyForceEvent(powerName, casterPos, radius = 8, options)
//     step(dt, { tSeconds, player, world }) → the HUD model   (world.fight: 'calm' | 'fight' | 'critical')
//     peopleFor(room) → [{ id, archetype, place }], poseOf(id, has?), flush(), dispose() }

import { createWorldCast } from '../../lib/npc/world.js';
import {
  CAST_WORLD, FORCE_DREAD, MAX_DT, crewLedgerId, deckDistance, deckPoint, forwardOf, grudgeStage, isVader, ledgerWho, lookDot,
  memoryFromFacts, peopleFor, propagateDeckGossip, stepCrewPerception, stepRoutine, witnessCrewEvent, yawToward,
} from './crewAi.js';
import { HOLD_SECONDS, PROMPT_KEYS, executeCrewDialogue, getCrewPrompts } from './crewDialogue.js';
import { FORCE_COOLDOWN, createCrewHud, crewHudModel } from './crewHud.js';

export const POSE_KEYS = Object.freeze(['salute', 'attention', 'throatClutch', 'flinch', 'nod', 'kneel']);
// The clip each weight would play. The decks' 2017 bodies carry only their unarmed patrol clips
// (./deckCrew.js's STAND and WALK), so until a body has one of these (a desktop `motion` job),
// playablePose leaves its weight at 0 and nothing is drawn for it; the turn needs no clip.
export const POSE_CLIPS = Object.freeze({
  salute: 'gesture.salute', attention: 'idle.attention', throatClutch: 'react.choke', flinch: 'react.flinch', nod: 'gesture.nod', kneel: 'react.kneel',
});
const stepOf = (dt) => Math.min(MAX_DT, Math.max(0, Number.isFinite(dt) ? dt : 0));

export function findFocusedNpc(npcs = [], eyePos, eyeYaw = 0, maxDist = 4.8, maxAngleRad = 0.38) {
  if (!eyePos) return null;
  const eye = deckPoint(eyePos);
  const forward = forwardOf(eyeYaw);
  const minDot = Math.cos(maxAngleRad);
  let best = null;
  let bestScore = Infinity;
  for (const npc of npcs) {
    if (!npc || npc.hidden || npc.self) continue;
    const d = deckDistance(eye, npc.position);
    if (d > maxDist || d < 1e-6) continue;
    const dot = lookDot(eye, npc.position, forward);
    if (dot < minDot) continue;
    // nearest the middle of the view wins; nearness counts a little
    const score = Math.acos(Math.min(1, dot)) / Math.max(1e-6, maxAngleRad) + 0.35 * (d / maxDist);
    if (score < bestScore) {
      best = npc;
      bestScore = score;
    }
  }
  return best;
}

// --- the gate: a held focus, owned by one person until it is let go

export const createFocus = () => ({ target: null, heldFor: 0 });

// candidate: the id in the eye now (or null); held: the focus input is down;
// forceBusy: the Force holds something. A hold takes the first candidate it
// meets and keeps them, in the cone or out of it, until release; it never moves
// to a neighbour. `owns` (the letters are the dialogue's) needs a target and an idle Force.
export function stepFocus(state, { candidate = null, held = false, forceBusy = false, dt = 0 } = {}) {
  if (!held) {
    state.target = null;
    state.heldFor = 0;
    return { target: null, owns: false };
  }
  state.heldFor += stepOf(dt);
  if (state.target == null && candidate != null) state.target = candidate;
  return { target: state.target, owns: state.target != null && !forceBusy };
}

// --- how a figure carries itself: weights eased toward targets that fade

const POSE_RATE = 8;
const TURN_RATE = 4;
export function createPose() {
  const zero = Object.fromEntries(POSE_KEYS.map((k) => [k, 0]));
  return { ...zero, turnYaw: null, targets: { ...zero }, holds: { ...zero } };
}
export function triggerPose(pose, weights = {}, holdSeconds = 1.6) {
  for (const k of POSE_KEYS) {
    const w = weights[k];
    if (!(w > 0)) continue;
    pose.targets[k] = Math.max(pose.targets[k], Math.min(1, w));
    pose.holds[k] = Math.max(pose.holds[k], holdSeconds);
  }
  return pose;
}
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export function stepPose(pose, dt = 0, targetYaw = null) {
  const t = stepOf(dt);
  for (const k of POSE_KEYS) {
    pose.holds[k] = Math.max(0, pose.holds[k] - t);
    if (pose.holds[k] === 0) pose.targets[k] = 0;
    pose[k] += (pose.targets[k] - pose[k]) * Math.min(1, POSE_RATE * t);
    if (pose[k] < 1e-3) pose[k] = 0;
  }
  if (targetYaw == null) pose.turnYaw = null;
  else if (pose.turnYaw == null) pose.turnYaw = targetYaw;
  else {
    const step = wrap(targetYaw - pose.turnYaw);
    pose.turnYaw = wrap(pose.turnYaw + Math.sign(step) * Math.min(Math.abs(step), TURN_RATE * t));
  }
  return pose;
}
export function playablePose(pose, has = () => false) {
  const out = { turnYaw: pose.turnYaw };
  for (const k of POSE_KEYS) out[k] = has(POSE_CLIPS[k]) ? pose[k] : 0;
  return out;
}

const REACTION_POSE = Object.freeze({
  salute: [{ salute: 1, attention: 1 }, 1.6], attention: [{ attention: 1 }, 1.2], stand_rigid: [{ attention: 1 }, 2],
  step_back: [{ flinch: 0.5, attention: 1 }, 1.2], avert_eyes: [{ attention: 0.6, nod: 0.3 }, 1.5], nod: [{ nod: 1 }, 1],
  flinch: [{ flinch: 1 }, 0.9], gasp: [{ flinch: 1 }, 1.4], throat_clutch: [{ throatClutch: 1 }, 2.4], kneel: [{ kneel: 1 }, 3],
  brace: [{ attention: 1 }, 1.5], cheer: [{ nod: 1 }, 1.5], stiffen: [{ attention: 1 }, 1.5],
});

// The Force used near the crew: everyone in `room` within `radius` of the
// caster who perceives it reacts by the power's dread, the one it lands on
// most (options.targetId). Returns who reacted and how.
export function forceReactions(npcs = [], powerName, casterPos, radius = 8, { room = null, tSeconds = 0, targetId = null } = {}) {
  if (!Object.hasOwn(FORCE_DREAD, powerName) || !casterPos) return [];
  const at = deckPoint(casterPos);
  const out = [];
  for (const npc of npcs) {
    if (!npc || isVader(npc) || npc.self) continue;
    if (room != null && npc.room !== room) continue;
    const target = targetId != null && npc.id === targetId;
    if (!target && deckDistance(at, npc.position) > radius) continue;
    const r = witnessCrewEvent(npc, { type: 'force', power: powerName, position: at, room, targetId }, { tSeconds });
    if (r.perceived && !r.duplicate) out.push({ id: npc.id, reaction: r.reaction, target });
  }
  return out;
}

const playerOf = (player = {}) => ({ ...player, who: player.who === 'piett' ? 'piett' : 'vader' });
const PRESSED = new Set(['fight', 'critical']);

export function createCrewInteraction({ crew = [], cast, storage, now, hud = null, container = null, doc = globalThis.document, onResult = null } = {}) {
  // one cast for the page, the tour's to own; a test or a lone use makes its own on `storage`
  const memory = cast ?? createWorldCast({ world: CAST_WORLD, ...(storage !== undefined ? { storage } : {}), ...(now ? { now } : {}) });
  const npcs = [...crew];
  const poses = new Map(npcs.map((n) => [n.id, createPose()]));
  // what earlier visits left: a grudge counted in the save is a grudge in this visit
  for (const npc of npcs) {
    const was = memoryFromFacts(memory.recall(crewLedgerId(npc)));
    const m = npc.memoryRecord;
    if (was.grudgeScore <= m.grudgeScore) continue;
    m.grudgeScore = was.grudgeScore;
    m.trust = Math.min(m.trust, was.trust);
    for (const s of was.scarsAndInjuries) if (!m.scarsAndInjuries.includes(s)) m.scarsAndInjuries.push(s);
    m.grudgeStage = grudgeStage(m.grudgeScore);
  }
  const painter = hud || (container ? createCrewHud(container, { doc }) : null);
  const gate = createFocus();
  const state = { focused: null, locked: null, hold: null, force: { readyAt: -Infinity }, clock: 0, dialogue: null, fight: 'calm', model: crewHudModel() };
  const byId = (id) => npcs.find((n) => n.id === id) ?? null;
  const forceReady = (player) => player.forceReady !== false && state.clock >= state.force.readyAt;
  // the prompts on offer: all four when calm; in a fight only the first ready, as the HUD shows
  function promptsFor(npc, player) {
    if (!npc) return [];
    const all = getCrewPrompts(npc, { who: player.who, forceReady: forceReady(player) });
    return PRESSED.has(state.fight) ? all.filter((p) => !p.cooling).slice(0, 1) : all;
  }
  // only the person addressed is written to the cast (decisions/2026-12-13-the-cast-changes-only-who-was-there.md)
  const note = (npc, entry) => memory.note(crewLedgerId(npc), ledgerWho(npc), { type: entry.type, place: entry.place ?? npc.room ?? null, ...(entry.data ? { data: entry.data } : {}) });

  function interact(npcId, action, rawPlayer = {}, world = {}) {
    const npc = byId(npcId);
    const player = playerOf(rawPlayer);
    if (!npc) return { success: false, action, reason: 'no_such_person' };
    const t = world.tSeconds ?? state.clock;
    const result = executeCrewDialogue(npc, action, { who: player.who, forceReady: forceReady(player) }, { ...world, tSeconds: t, room: world.room ?? npc.room });
    if (!result.success) return result;
    if (result.effect === 'force_probe' || result.effect === 'force_warning') state.force.readyAt = t + FORCE_COOLDOWN;
    if (result.ledger) note(npc, result.ledger);
    // those who saw or heard it for themselves grow warier, in this visit only
    if (result.gossip) {
      propagateDeckGossip(npcs, { id: `${result.gossip.type}:${npc.id}:${t}`, type: result.gossip.type, position: npc.position, severity: result.gossip.severity, sourceId: npc.id, at: t }, npc.room);
    }
    const pose = poses.get(npc.id);
    if (pose && result.pose) triggerPose(pose, result.pose, result.effect === 'force_warning' ? 2.6 : 1.8);
    state.dialogue = { speaker: result.speaker, playerLine: result.playerLine ?? null, line: result.line ?? null, at: t };
    onResult?.(result, npc);
    return result;
  }

  function focus(eyePos, eyeYaw, rawPlayer = {}, { held = false, forceBusy = false, dt = 0 } = {}) {
    const player = playerOf(rawPlayer);
    const here = npcs.filter((n) => rawPlayer.room == null || n.room === rawPlayer.room);
    const seen = findFocusedNpc(here, eyePos, eyeYaw);
    const candidate = seen && getCrewPrompts(seen, player).length ? seen.id : null;
    const { target, owns } = stepFocus(gate, { candidate, held, forceBusy, dt });
    // a target who has left the room or the deck is let go of; nobody else is taken in their place
    const npc = target != null ? byId(target) : null;
    const present = npc && here.includes(npc) && !npc.hidden;
    state.locked = present ? npc : null;
    state.focused = present && owns ? npc : null;
    if (state.hold && state.hold.npcId !== state.focused?.id) state.hold = null;
    return state.focused;
  }

  function press(letter, down, rawPlayer = {}, world = {}) {
    if (!PROMPT_KEYS.includes(letter) || !state.focused) return false;
    const player = playerOf(rawPlayer);
    const prompt = promptsFor(state.focused, player).find((p) => p.key === letter);
    if (!prompt) return false;
    if (!down) {
      if (state.hold?.key === letter) state.hold = null;
      return true;
    }
    if (prompt.cooling) return true;
    if (prompt.hold) state.hold = { key: letter, action: prompt.action, t: 0, npcId: state.focused.id };
    else interact(state.focused.id, prompt.action, player, world);
    return true;
  }

  function notifyForceEvent(powerName, casterPos, radius = 8, options = {}) {
    const t = options.tSeconds ?? state.clock;
    const reacted = forceReactions(npcs, powerName, casterPos, radius, { ...options, tSeconds: t });
    for (const { id, reaction, target } of reacted) {
      const [weights, hold] = REACTION_POSE[reaction] ?? REACTION_POSE.flinch;
      triggerPose(poses.get(id), weights, hold);
      // the one the power was turned on was met by it; the bystanders were not
      if (target) note(byId(id), { type: 'grudge', data: { act: powerName } });
    }
    return reacted;
  }

  function step(dt = 0, { tSeconds, player: rawPlayer = {}, world = {} } = {}) {
    const player = playerOf(rawPlayer);
    const t = stepOf(dt);
    state.clock = tSeconds ?? state.clock + t;
    state.fight = world.fight ?? (world.alarm === 'red' ? 'critical' : 'calm');
    // a held act lands before the figures move, so its pose starts this frame
    if (state.hold) {
      state.hold.t += t;
      const live = state.focused?.id === state.hold.npcId
        && promptsFor(state.focused, player).some((p) => p.key === state.hold.key && p.action === state.hold.action && !p.cooling);
      if (!live) state.hold = null;
      else if (state.hold.t >= HOLD_SECONDS) {
        const { npcId, action } = state.hold;
        state.hold = null;
        interact(npcId, action, player, { ...world, tSeconds: state.clock });
      }
    }
    const ctx = { tSeconds: state.clock, alarm: world.alarm ?? 'none', lineOfSight: world.lineOfSight };
    const eye = rawPlayer.position ? deckPoint(rawPlayer.position) : null;
    for (const npc of npcs) {
      stepCrewPerception(npc, player, t, ctx);
      stepRoutine(npc, t, ctx);
      const pose = poses.get(npc.id);
      const reaction = npc.perception.reaction;
      if (reaction && REACTION_POSE[reaction] && reaction !== npc.perception.lastPosed) triggerPose(pose, ...REACTION_POSE[reaction]);
      npc.perception.lastPosed = reaction;
      const looks = eye && npc.perception.canSeePlayer && (npc.perception.zone !== 'outside' || npc === state.focused);
      stepPose(pose, t, looks ? yawToward(npc.position, eye) : null);
    }
    const f = state.focused;
    state.model = crewHudModel({
      focused: f ? { id: f.id, name: f.name, title: f.title ?? '', mood: f.mood, meters: isVader(f) ? null : f.meters } : null,
      prompts: f ? getCrewPrompts(f, { who: player.who, forceReady: forceReady(player) }) : [],
      hold: state.hold, dialogue: state.dialogue, now: state.clock, force: state.force, fight: state.fight,
    });
    painter?.update(state.model);
    return state.model;
  }

  return {
    npcs,
    get focused() { return state.focused; },
    get locked() { return state.locked; },
    get hold() { return state.hold; },
    get force() { return state.force; },
    get model() { return state.model; },
    focus, press, interact, notifyForceEvent, step,
    peopleFor: (room) => peopleFor(npcs, room),
    poseOf(id, has = null) {
      const p = poses.get(id);
      if (!p) return null;
      return has ? playablePose(p, has) : { ...Object.fromEntries(POSE_KEYS.map((k) => [k, p[k]])), turnYaw: p.turnYaw };
    },
    flush: () => memory.flush(),
    dispose() {
      memory.flush();
      painter?.dispose?.();
    },
  };
}
