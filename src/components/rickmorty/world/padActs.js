// C-137 on a controller, beside RmWorld.jsx (which is past its size): what a
// frame's presses do, on their edges (../games/pad.js's readings, this
// frame's and the last). On foot A uses whatever the prompt says, X jumps, Y
// opens or shuts Things to do and B shuts it, right on the d-pad goes to
// the next thing in reach (rules.js's nextTarget); up turns the view (V),
// left the portal gun (P), down strikes the last emote (B's tap) and L3
// the wardrobe (C); in the cruiser the bumpers are its powers (G, X) and
// right its next weapon (R); in a fight RT fires and LT
// locks on (the lock-on's Tab, ./rmLockOn.js); in Total Rickall X or RT
// shoots and LT locks on; in the cruiser held X keeps the guns firing (RT
// and LT are its throttle). Things to do open holds the world: no jump, shot
// or lock under it. With an episode's card up, any press or the stick's first move closes it, and
// does nothing else.
//
//   padActs(now, before, { card, list, duel, rickall, flying }) → the acts,
//     of 'closeCard', 'act', 'jump', 'shoot', 'fire', 'lock', 'cycle', 'view',
//     'gun', 'emote', 'wardrobe', 'power1', 'power2', 'weapon', 'openList', 'closeList'
//   stickCurve(v) → a stick's reading bent by its square (sign kept, held to ±1)
//   padFiring(now, { flying }) → whether the cruiser's guns are held on

import { edges, stirs } from '../../games/pad';
import { activePadModal } from '../../games/padModal';
import { createPadRest } from '../../../lib/padRest';

export function sampleRmPad(s, raw, { blocked, card, list, dial }) {
  const owner = blocked ? 'panel' : card ? 'card' : list ? 'journal' : dial ? 'dial' : 'world';
  s.rmPadGate ??= createPadRest();
  if (owner !== s.rmPadOwner) s.rmPadGate(null, true);
  s.rmPadOwner = owner;
  const modal = raw && activePadModal();
  const covered = blocked || document.hidden || !document.hasFocus() || (modal && !(list && modal.matches('.rm-list, .hud-list')));
  return s.rmPadGate(raw, covered);
}

export function padActs(now, before, { card = false, list = false, duel = false, rickall = false, flying = false } = {}) {
  if (!now) return [];
  if (card) return stirs(now, before) ? ['closeCard'] : [];
  const e = edges(now, before);
  const out = [];
  if (e.a && !list) out.push('act');
  if (rickall && !list && (e.x || e.rt)) out.push('shoot');
  else if (!list) {
    if (e.x && !flying) out.push('jump');
    if (e.rt && duel) out.push('fire');
  }
  if (e.lt && (duel || rickall) && !list) out.push('lock');
  if (e.right && !flying && !rickall && !list) out.push('cycle');
  if (!list) {
    if (e.up) out.push('view');
    if (flying) {
      if (e.lb) out.push('power1');
      if (e.rb) out.push('power2');
      if (e.right) out.push('weapon');
    } else {
      if (e.left) out.push('gun');
      if (e.down && !duel && !rickall) out.push('emote');
      if (e.l3 && !duel && !rickall) out.push('wardrobe');
    }
  }
  if (e.y) out.push(list ? 'closeList' : 'openList');
  else if (e.b && list) out.push('closeList');
  return out;
}

export const padFiring = (now, { flying = false } = {}) => Boolean(flying && now?.x);

// a stick's reading, bent by its square: fine near the middle, whole at the
// edge, its sign kept (proofs/Proofs/RmMove.lean's `curve_*`)
export const stickCurve = (v) => {
  const a = Math.min(1, Math.abs(v));
  return Math.sign(v) * a * a;
};
