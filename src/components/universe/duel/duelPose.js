// A Seven Forms fighter drawn: which of the game's clips, at what second, for
// the state lib/combat/sevenFormsFight.js has them in. A strike plays its
// move's clip at the fight's own clip time (act.t), so the blade is where the
// fight says its edge is; anything else plays from when it began (`since`,
// kept by the caller). Walking reads how they move against the way they face.
//
//   IDLE_CLIP, CLIPS (every clip a duel can ask for)
//   poseOf(f, since, motion, { dodge }) → { clip, t, loop }
//     f: a fighter ({ state, act, dodgeT, dead? }); since: seconds in this state;
//     motion: { along, across } (m/s, + forward, + right), the step it took;
//     dodge: 'back' (the hop back, its 0.93 s played over the rules' dodge) or 'side' (./duelRun.js's)

import { MOVES } from '../../../lib/combat/sevenForms';
import { PACE } from '../../../lib/combat/sevenFormsFight';

export const IDLE_CLIP = 'Sword_Parry';
const HELD = { block: { clip: 'Sword_Parry', at: 0.32 } };
const ONCE = { hit: 'Hit_Reaction_1', stagger: 'Face_Punch_Reaction_1', dead: 'dying_backwards' };
const WALKS = { fwd: 'Walk_Fight_Forward', back: 'Walk_Fight_Back', left: 'Cautious_Crouch_Walk_Left', right: 'Cautious_Crouch_Walk_Right' };
const STILL = 0.15; // m/s: slower than this is standing
const HOP = 0.93 / PACE.dodge; // the hop back played over the rules' dodge

export const CLIPS = Object.freeze([...new Set([IDLE_CLIP, ...Object.values(MOVES).map((m) => m.clip), ...Object.values(ONCE), ...Object.values(WALKS), 'Stand_Dodge', 'Back_Jump'])]);

export function poseOf(f, since = 0, { along = 0, across = 0 } = {}, { dodge = null } = {}) {
  if (f.dead || f.state === 'dead' || f.hp <= 0) return { clip: ONCE.dead, t: since, loop: false };
  if (f.state === 'attack' && f.act && MOVES[f.act.id]) return { clip: MOVES[f.act.id].clip, t: f.act.t, loop: false };
  if (f.dodgeT > 0) return dodge === 'back' ? { clip: 'Back_Jump', t: since * HOP, loop: false } : { clip: 'Stand_Dodge', t: since, loop: false };
  if (ONCE[f.state]) return { clip: ONCE[f.state], t: since, loop: false };
  if (HELD[f.state]) return { clip: HELD[f.state].clip, t: HELD[f.state].at, loop: false };
  if (Math.hypot(along, across) > STILL) {
    const walk = Math.abs(along) >= Math.abs(across) ? (along > 0 ? WALKS.fwd : WALKS.back) : across > 0 ? WALKS.right : WALKS.left;
    return { clip: walk, t: since, loop: true };
  }
  return { clip: IDLE_CLIP, t: since, loop: true };
}
