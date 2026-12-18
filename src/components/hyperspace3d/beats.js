// The jump's five beats, the same in every jump, gate and portal (the ships' manager's "one
// standard for every jump", 17 December 2026), read from the jump's own clock (timeline.js's T):
//   open    the stars stretch, the place you are leaving still in view
//   in      the ship goes in, to the flash
//   inside  the tunnel, to its far end opening
//   out     through the far end onto the place beyond
//   arrive  ARRIVE ms more: the door shut behind, its light gone off the hull
// A hold (the next place still loading) keeps the clock inside, so a held jump stays `inside`.
//
// beatOf(t) → { beat, into, progress }: which beat at `t` ms, how far through it (0 … 1), how far
//   through the whole jump (0 … 1). Pure, tested.
// jumpBeat() → the running jump's { beat, into, progress }, or null between jumps; the stage
//   (scene.js) says it every frame with setJumpBeat. onJumpBeat(fn) → undo: fn hears each new beat
//   (and null as the jump ends), not every frame; read jumpBeat() for the numbers between.
// It draws nothing: it is the page's word for where the jump is (the HUD, the sound, the cutscenes).

import { T, clamp } from './timeline';

export const BEATS = Object.freeze(['open', 'in', 'inside', 'out', 'arrive']);
export const ARRIVE = 600;

const EDGES = [0, T.jump, T.flash, T.tunnel, T.end, T.end + ARRIVE];

export function beatOf(t) {
  const at = Math.max(0, Number(t) || 0);
  let i = BEATS.length - 1;
  while (i > 0 && at < EDGES[i]) i--;
  return { beat: BEATS[i], into: clamp((at - EDGES[i]) / (EDGES[i + 1] - EDGES[i])), progress: clamp(at / EDGES[BEATS.length]) };
}

let now = null;
const hearing = new Set();
export const jumpBeat = () => now;
export function onJumpBeat(fn) {
  hearing.add(fn);
  return () => hearing.delete(fn);
}
export function setJumpBeat(b) {
  const was = now?.beat ?? null;
  now = b ? { beat: b.beat, into: b.into, progress: b.progress } : null;
  if ((now?.beat ?? null) !== was) for (const fn of [...hearing]) fn(now);
}
