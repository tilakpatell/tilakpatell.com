// The crew met on the walk: ./crewInteract.js's minds joined to the figures each room stands
// (./deckCrew.js's posts and beats), so the one walked can hold a crewman in focus and speak to
// him. The right button held on someone takes them (the hold belongs to them until it is let go);
// while it does, G, R, F and Q are the four acts (./tourKeys.js's npc-focus mode) and the Force
// keeps its letters back. A Force act is paid from the tour's one meter (./force.js's `pay`: the
// warning a grip's cost, the probe a sense's), Vader raises his hand (his figure's `force`
// gesture) and the one it is turned on staggers and, as it passes, breathes again; a power used
// near the crew (`felt`) is felt by everyone in reach. What is said is a caption (./crewHud.js,
// written straight into the page's own element): no voice is played until the owner has passed
// one. Pure where it can be; the figures' clips are the crew's own (lib/three/walrusSets/npc.js),
// played only where a body has them.
//
//   archetypeOf(roomId, post) → a ./crewAi.js archetype for a deck's post (pure)
//   REACTION_CLIPS: { pose weight → the crew's own clip }, RELIEF: the clip a fright ends on
//   presenceOf(alarm) → presence.js's state for the alarm ('calm', 'alert' under red)
//   membersOf(room, stood?) → [{ npc, figure }]   the room's crew as minds, the one stood with them
//   createTourCrew({ container, cast, can, pay, gesture, world }) → {
//     show(room, stood?)   the room drawn and whoever stands in it (one interaction a room, one cast)
//     hold(on)             the focus input held or let go
//     talking() → bool     a held focus owns G, R, F and Q now
//     press(slot, down, who) → bool   an act's key (answer1 … answer4) taken by the talk
//     felt(power, at, yaw, who)       a power used where the crew are
//     step(dt, { eye, yaw, who, now, force, free }) → the HUD's model   free: the walker is on foot and
//       his own (not at the helm, the plot, a call, a duel): a hold takes nobody otherwise
//     npcs() → the room's minds (the dev hook's), dispose()
//   }
//     can(power, now) / pay(power, now): the tour's one meter; gesture(name): the one walked's figure;
//     world(): the battle as the dialogue reads it (./crewDialogue.js's world)

import * as T from 'three';
import { createWorldCast } from '../../lib/npc/world.js';
import { CAST_WORLD, createCrewMember } from './crewAi.js';
import { FORCE_SPENDS } from './crewDialogue.js';
import { createCrewInteraction, findFocusedNpc } from './crewInteract.js';

export const REACTION_CLIPS = Object.freeze({
  throatClutch: 'ai.rifle.hit', flinch: 'ai.rifle.hit', cower: 'ai.rifle.hit', attention: 'aware.alert', salute: 'aware.alert', nod: 'aware.look',
});
export const RELIEF = 'aware.relax';
const FRIGHT = new Set(['throatClutch', 'flinch', 'cower']);
// (a weight is played as it rises past ON, and let go of once it falls under OFF)
const ON = 0.5, OFF = 0.2;
// metres round the caster a power is felt in
const REACH = 8;

export function archetypeOf(roomId, post = {}) {
  if (post.kind === 'trooper') return 'stormtrooper';
  if (post.kind === 'admiral' || post.known === 'piett') return 'admiral_piett';
  if (roomId === 'bridge') return (post.y ?? 0) < -0.5 ? 'pit_tech' : 'bridge_officer';
  if (roomId === 'hangar' || roomId === 'control' || roomId === 'flightway') return 'hangar_officer';
  if (roomId === 'gunnery' || roomId === 'batteryway') return 'gunnery_officer';
  return 'bridge_officer';
}

export const presenceOf = (alarm) => (alarm === 'red' ? 'alert' : 'calm');

const STOOD = Object.freeze({ vader: 'darth_vader', piett: 'admiral_piett' });
export function membersOf(room, stood = null) {
  const out = [];
  for (const figure of room?.crew?.figures ?? []) {
    const { post, holder } = figure;
    const npc = createCrewMember({ id: post.id, archetype: archetypeOf(room.id, post), room: room.id, at: [holder?.position.x ?? post.at[0], post.y ?? 0, holder?.position.z ?? post.at[1]], yaw: post.yaw ?? 0 });
    out.push({ npc, figure });
  }
  if (stood && STOOD[stood.who]) {
    out.push({ npc: createCrewMember({ id: stood.who, archetype: STOOD[stood.who], room: room.id, at: [stood.x, stood.floor ?? 0, stood.z], yaw: stood.yaw ?? 0 }), figure: null });
  }
  return out;
}

export function createTourCrew({ container = null, cast = null, can = () => false, pay = () => ({ ok: false }), gesture = () => false, world = () => ({}) } = {}) {
  const memory = cast ?? createWorldCast({ world: CAST_WORLD });
  let room = null, key = '', members = [], talk = null, held = false;
  const played = new Map();
  const looking = new Map();
  const head = new T.Vector3();
  let clock = 0;
  // the one meter, as the dialogue asks it: whether every Force act can be paid for now (so none
  // is ever said unpaid: the warning a grip's cost and rest, the probe a sense's)
  const ready = (who) => who === 'vader' && Object.values(FORCE_SPENDS).every((p) => can(p, clock));
  function letGo() {
    // (the cast written, the room's caption and acts taken off the page)
    talk?.dispose();
    talk = null;
    played.clear();
    for (const [anim] of looking) anim.look(null);
    looking.clear();
  }
  function onResult(result) {
    if (!result?.spends) return;
    // (the act was offered because the meter could pay: it is paid now, and the hand raised)
    pay(result.spends, clock);
    gesture('force');
  }
  return {
    show(next, stood = null) {
      const now = `${next?.id ?? ''}:${stood ? `${stood.who}@${stood.x.toFixed(2)},${stood.z.toFixed(2)}` : ''}`;
      if (next === room && now === key) return;
      letGo();
      room = next;
      key = now;
      members = membersOf(room, stood);
      if (!members.length) return;
      talk = createCrewInteraction({ crew: members.map((m) => m.npc), cast: memory, container, onResult });
    },
    hold(on) {
      held = Boolean(on);
    },
    talking: () => Boolean(talk?.focused),
    press(slot, down, who) {
      if (!talk) return false;
      return talk.press(slot, down, { who, forceReady: ready(who), room: room?.id }, { ...world(), tSeconds: clock, room: room?.id });
    },
    felt(power, at, yaw, who) {
      if (!talk || who !== 'vader') return [];
      const here = talk.npcs.filter((n) => n.room === room?.id);
      const struck = findFocusedNpc(here, at, yaw, 12, 0.3);
      return talk.notifyForceEvent(power, at, REACH, { room: room?.id, tSeconds: clock, targetId: struck?.id ?? null });
    },
    step(dt, { eye, yaw = 0, who = 'vader', now = clock + dt, force = null, free = true } = {}) {
      clock = now;
      if (!talk) return null;
      // the figures as they stand this frame: their beats move them
      for (const { npc, figure } of members) {
        const h = figure?.holder;
        if (!h) continue;
        npc.position[0] = h.position.x;
        npc.position[1] = h.position.y;
        npc.position[2] = h.position.z;
        npc.yaw = h.rotation.y - Math.PI;
        npc.facing = [-Math.sin(npc.yaw), 0, -Math.cos(npc.yaw)];
      }
      const player = { who, room: room?.id, position: eye, yaw, forceReady: ready(who) };
      talk.focus(eye, yaw, player, { held: held && free, forceBusy: Boolean(force?.gripping), dt });
      const model = talk.step(dt, { tSeconds: clock, player, world: { ...world(), room: room?.id }, presence: presenceOf(world().alarm), force });
      // how each one carries himself: a clip of his own as a weight rises, his head toward the walker
      head.set(eye[0], eye[1], eye[2]);
      for (const { npc, figure } of members) {
        const anim = figure?.anim;
        if (!anim) continue;
        const pose = talk.poseOf(npc.id);
        const was = played.get(npc.id) ?? new Set();
        for (const [weight, clip] of Object.entries(REACTION_CLIPS)) {
          if (pose[weight] > ON && !was.has(weight)) {
            was.add(weight);
            if (anim.has(clip)) anim.play(clip, { layer: 'full', fade: 0.2 });
          } else if (pose[weight] < OFF && was.has(weight)) {
            was.delete(weight);
            if (FRIGHT.has(weight) && anim.has(RELIEF)) anim.play(RELIEF, { layer: 'full', fade: 0.3 });
          }
        }
        played.set(npc.id, was);
        const looks = pose.turnYaw != null;
        if (looks) {
          anim.look(head);
          looking.set(anim, true);
        } else if (looking.has(anim)) {
          anim.look(null);
          looking.delete(anim);
        }
      }
      return model;
    },
    npcs: () => talk?.npcs ?? [],
    dispose() {
      letGo();
      room = null;
    },
  };
}
