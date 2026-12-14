// The runtime's quality level (its governor, through the world's
// lowerQuality) as Cybertron's world draws it: each of lib/three/pace's
// steps a little softer through the post (its sharpness, over a canvas that
// keeps its size: ./module.js's `sharpness: 'own'`), which is all the pace
// it had before the runtime's did; past the last step, the last.
//
// A level is where to be, not a step down from where it was: worked out whole.
//
// On a device that keeps its sharpness (`held`, lib/device's holdsSharp: High
// and Ultra) it is 1 at every level.
//
// sharpnessAt(level, { held }) → the post's sharpness, 1 at level 0

import { STEPS } from '../../../lib/three/pace';

export function sharpnessAt(level, { held = false } = {}) {
  if (held) return 1;
  const l = Number.isFinite(level) ? Math.max(0, Math.floor(level)) : STEPS.length;
  return STEPS[Math.min(l, STEPS.length - 1)];
}
