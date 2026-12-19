// The crew's minds joined to the walked decks: whom a held focus has, the
// acts its keys speak, the HUD's model, the living cast's memory of every
// meeting, and how each figure should carry itself. tour.js owns the keys,
// the figures and the one cast; this decides and remembers. No key is bound
// here and no event listened to: the caller hands in a letter.
//
// The acts are four slots (./crewDialogue.js's SLOTS). The caller hands in a
// slot, or a letter that the caps table (DEFAULT_CAPS until Wave 2 reads
// src/lib/input/'s rows) turns into one. The letters are shared with the
// Force (./tour.js's POWER_KEYS: Q push, F pull, G grip, R throw, X slam, C
// sense). They are the dialogue's only while the player holds focus
// (src/lib/ai/socialFocus.js's rule: a hold belongs to the person it found
// until release; losing them never addresses a neighbour) and the Force is
// holding nothing (G grips, and G again throws: that second G is never a
// word). Without a hold, the Force has every key. A key's down is taken once:
// a repeated key-down (the keyboard's auto-repeat) is still the dialogue's
// but starts nothing and leaves a hold's clock running; its up lets it go.
// Using a power near the crew is felt by them (notifyForceEvent), all but the
// sense, which nobody feels.
//
// Whether a fight is on is presence's (src/runtime/hud/presence.js), handed
// in as its state; the keys take what the screen offers (./crewHud.js's
// offered), so nothing is offered in down. The Force is the tour's one meter:
// `player.forceReady` says whether it can pay, and a Force act's result says
// what it `spends`, for the tour to take from ./force.js's meter.
//
//   findFocusedNpc(npcs, eyePos, eyeYaw, maxDist = 4.8, maxAngleRad = 0.38) → npc | null   (pure)
//     the candidate in the eye; never by itself a lock
//   stepFocus(state, { candidate, held, forceBusy, dt }) → { target, owns }   (pure; state from createFocus())
//   forceReactions(npcs, powerName, casterPos, radius, options) → [{ id, reaction, target }]
//   createPose() / triggerPose(pose, weights, holdSeconds) / stepPose(pose, dt, targetYaw?)
//   POSE_CLIPS: the recorded clip (src/lib/three/clipLibrary.js's CLIPS) each weight plays, null
//     where none is recorded yet (NEEDS_MOTION, for a desktop `motion` job); POSE_AFTER: the clip
//     a weight's end plays; playablePose(pose, has) keeps only the weights a body has the clip of
//   createCrewInteraction({ crew, cast? | storage?, now?, caps?, hud? | container?, doc?, onResult? }) → {
//     npcs, focused, locked, hold, model,
//     focus(eyePos, eyeYaw, player, { held, forceBusy, dt }) → the person whose keys these are, or null
//     press(slotOrLetter, down, player, world) → true when the key was the dialogue's (the caller skips the Force)
//     interact(npcId, action, player, world), notifyForceEvent(powerName, casterPos, radius = 8, options)
//     step(dt, { tSeconds, player, world, presence, force }) → the HUD model
//       presence: presence.js's state (calm | alert | fight | critical | down);  force: ./force.js's state(now)
//     peopleFor(room) → [{ id, archetype, place }], poseOf(id, has?), flush(), dispose() }

import { createWorldCast } from '../../lib/npc/world.js';
import {
  CAST_WORLD, FORCE_DREAD, MAX_DT, crewLedgerId, deckDistance, deckPoint, forwardOf, grudgeStage, isVader, ledgerWho, lookDot,
  memoryFromFacts, peopleFor, propagateDeckGossip, stepCrewPerception, stepRoutine, witnessCrewEvent, yawToward,
} from './crewAi.js';
import { DEFAULT_CAPS, HOLD_SECONDS, executeCrewDialogue, getCrewPrompts, slotOf } from './crewDialogue.js';
import { createCrewHud, crewHudModel, offered } from './crewHud.js';

export const POSE_KEYS = Object.freeze(['salute', 'attention', 'throatClutch', 'flinch', 'nod', 'kneel', 'cower']);
// The recorded clip each weight plays, by its name in src/lib/three/clipLibrary.js's CLIPS (loaded
// with loadClip and fitted to a deck body with retarget, as the Emperor's call plays its clips).
// There is no salute recorded, so a salute plays as attention (act-alert); a flinch is act-hit.face,
// a nod ual-nod, a kneel ual-kneel.fix (risen from with act-stand.up), the fear that shows on a
// figure clips-scared. Only the throat held has no clip: it waits on a desktop `motion` job, and
// until then playablePose leaves it at 0. The turn needs no clip.
export const POSE_CLIPS = Object.freeze({
  salute: 'alert', attention: 'alert', throatClutch: null, flinch: 'hit.face', nod: 'nod', kneel: 'kneel.fix', cower: 'scared',
});
export const POSE_AFTER = Object.freeze({ kneel: 'stand.up' });
export const NEEDS_MOTION = Object.freeze(POSE_KEYS.filter((k) => POSE_CLIPS[k] == null));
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
  for (const k of POSE_KEYS) out[k] = POSE_CLIPS[k] != null && has(POSE_CLIPS[k]) ? pose[k] : 0;
  return out;
}

const REACTION_POSE = Object.freeze({
  salute: [{ salute: 1, attention: 1 }, 1.6], attention: [{ attention: 1 }, 1.2], stand_rigid: [{ attention: 1 }, 2],
  step_back: [{ flinch: 0.5, cower: 0.5, attention: 1 }, 1.2], avert_eyes: [{ attention: 0.6, cower: 0.4 }, 1.5], nod: [{ nod: 1 }, 1],
  flinch: [{ flinch: 1 }, 0.9], gasp: [{ flinch: 0.6, cower: 1 }, 1.4], throat_clutch: [{ throatClutch: 1 }, 2.4], kneel: [{ kneel: 1 }, 3],
  brace: [{ attention: 1 }, 1.5], cheer: [{ nod: 1 }, 1.5], stiffen: [{ attention: 1 }, 1.5],
});

// The Force used near the crew: everyone in `room` within `radius` of the
// caster who perceives it reacts by the power's dread, the one it lands on
// most (options.targetId). The sense has no dread (./crewAi.js's FORCE_DREAD):
// nobody feels it, and nobody is turned against you by it. Returns who reacted and how.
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
// a face that has gone to panic shows it in how it stands, refreshed while it lasts
const PANIC_POSE = Object.freeze({ cower: 0.7 });

export function createCrewInteraction({
  crew = [], cast, storage, now, caps = DEFAULT_CAPS, hud = null, container = null, doc = globalThis.document, onResult = null,
} = {}) {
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
  // down: the slots whose key is down and was taken by the dialogue
  const state = { focused: null, locked: null, hold: null, down: new Set(), clock: 0, dialogue: null, presence: 'calm', model: crewHudModel() };
  const byId = (id) => npcs.find((n) => n.id === id) ?? null;
  const forceReady = (player) => player.forceReady !== false;
  const allPrompts = (npc, player) => (npc ? getCrewPrompts(npc, { who: player.who, forceReady: forceReady(player) }, caps) : []);
  // the prompts on offer are the ones the screen shows (presence's state decides)
  const promptsFor = (npc, player) => offered(allPrompts(npc, player), state.presence);
  // only the person addressed is written to the cast (decisions/2026-12-13-the-cast-changes-only-who-was-there.md)
  const note = (npc, entry) => memory.note(crewLedgerId(npc), ledgerWho(npc), { type: entry.type, place: entry.place ?? npc.room ?? null, ...(entry.data ? { data: entry.data } : {}) });

  function interact(npcId, action, rawPlayer = {}, world = {}) {
    const npc = byId(npcId);
    const player = playerOf(rawPlayer);
    if (!npc) return { success: false, action, reason: 'no_such_person' };
    const t = world.tSeconds ?? state.clock;
    const result = executeCrewDialogue(npc, action, { who: player.who, forceReady: forceReady(player) }, { ...world, tSeconds: t, room: world.room ?? npc.room });
    if (!result.success) return result;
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

  function press(input, down, rawPlayer = {}, world = {}) {
    const slot = slotOf(input, caps);
    if (!slot) return false;
    // an up lets go of a down the dialogue took, and of its hold
    if (!down) {
      if (state.hold?.slot === slot) state.hold = null;
      return state.down.delete(slot);
    }
    if (!state.focused) return false;
    const player = playerOf(rawPlayer);
    const prompt = promptsFor(state.focused, player).find((p) => p.slot === slot);
    if (!prompt) return false;
    // a repeated down (auto-repeat) is the dialogue's still, and starts nothing again
    if (state.down.has(slot)) return true;
    state.down.add(slot);
    if (prompt.cooling) return true;
    if (prompt.hold) state.hold = { slot, key: prompt.key, action: prompt.action, t: 0, npcId: state.focused.id };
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

  function step(dt = 0, { tSeconds, player: rawPlayer = {}, world = {}, presence = 'calm', force = null } = {}) {
    const player = playerOf(rawPlayer);
    const t = stepOf(dt);
    state.clock = tSeconds ?? state.clock + t;
    state.presence = presence;
    // a held act lands before the figures move, so its pose starts this frame
    if (state.hold) {
      state.hold.t += t;
      const live = state.focused?.id === state.hold.npcId
        && promptsFor(state.focused, player).some((p) => p.slot === state.hold.slot && p.action === state.hold.action && !p.cooling);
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
      if (npc.mood === 'panicked') triggerPose(pose, PANIC_POSE, 0.5);
      const looks = eye && npc.perception.canSeePlayer && (npc.perception.zone !== 'outside' || npc === state.focused);
      stepPose(pose, t, looks ? yawToward(npc.position, eye) : null);
    }
    const f = state.focused;
    state.model = crewHudModel({
      focused: f ? { id: f.id, name: f.name, title: f.title ?? '' } : null,
      prompts: allPrompts(f, player), hold: state.hold, dialogue: state.dialogue, now: state.clock, force, state: state.presence,
    });
    painter?.update(state.model);
    return state.model;
  }

  return {
    npcs,
    get focused() { return state.focused; },
    get locked() { return state.locked; },
    get hold() { return state.hold; },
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
