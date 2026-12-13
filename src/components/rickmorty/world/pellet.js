// The Pause Pellet flicked (../adventure/perks.js's stun; F outside a duel,
// ./RmWorld.jsx's fire): once a visit, if it's owned at Rick's bench, the
// nearest hunter after Morty holds still (./npc.js's pause, a place's `pause`
// action). Pure but for `act`.
//
//   flickPellet(s, { perks, used, act }) → { who, name, hold, text } | null
//     s: the sim ({ area, m, duel, fading }); used: flicked already this visit;
//     act(area, name, args): the scene's. Null, and the pellet kept, in a duel,
//     in a fade, unowned, used, or with nobody in reach.
import { PELLET_WORDS } from '../adventure/perks';

export function flickPellet(s, { perks, used = false, act } = {}) {
  if (!s || s.duel || s.fading || used || !(perks?.stun > 0) || !s.m) return null;
  const r = act?.(s.area, 'pause', { x: s.m.x, z: s.m.z }) ?? null;
  return r ? { ...r, text: PELLET_WORDS.hit(r.name, r.hold) } : null;
}
