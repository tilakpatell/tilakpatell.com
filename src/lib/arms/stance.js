// The stance a figure stands and walks in for what it carries: a gun's
// (walrusSets/stance.js's pistol, rifle or heavy), a blade's guard, or its
// set as it came. No figure holds a saber in a rifle's walk, and none keeps
// a fencer's guard under a gun:
//
// - a saber on a set with a blade of its own (a 2017 hero who fences: its
//   set has a block) stays in that set, whose idle is its guard;
// - a saber on any other (the site's Meshy figures, the 2017 game's generic
//   set, whose walk is a rifle's) takes the owner's Seven Forms guard, GUARD:
//   the duel's idle (Sword_Parry) and its fighting walk, moved onto the
//   figure's rig (lib/three/bladeGuard.js);
// - a gun takes its class's stance; a gun of no class on a fencer the
//   pistol's, so its guard is never left under it;
// - nothing in its hands (or Artoo's arc, from his body) leaves it as it came.
//
//   carryStance(weapon, { fences }) → 'humanoid' (the set as it came) | 'blade' | 'p' | 't' | 'l'
//   fences(has) → whether a set has a blade's guard of its own (has(name): the figure's animator's)
//   GUARD: { base name: the Seven Forms clip it stands in with }
//
// Pure.

import { stanceFor, weaponClassOf } from '../three/walrusSets/stance';
import { armOf } from './hand';

export const GUARD = Object.freeze({
  idle: 'Sword_Parry',
  walk: 'Walk_Fight_Forward',
  // (no run of its own: the fighting walk, quickened to the run's pace by locomotion's stride)
  run: 'Walk_Fight_Forward',
  // (locomotion's three alone: it walks backward and aside on its walk, so leaving the blade puts back all it took)
});

const BLADES = new Set(['saber']);

export const fences = (has) => typeof has === 'function' && Boolean(has('sword.block') || has('sword.block.left'));

export function carryStance(weapon, { fences: own = false } = {}) {
  if (BLADES.has(weapon)) return own ? 'humanoid' : 'blade';
  const arm = armOf(weapon);
  if (!arm || arm.melee) return 'humanoid';
  const key = stanceFor(weaponClassOf(weapon));
  return key === 'humanoid' && own ? 'p' : key;
}
