// What the walkway’s canvas cabinets (./Arcade.jsx: Space Mortyball and
// Cronenberg Crush) do with a key or a controller, and what each game is
// fed a step. Pure, so it's tested in Node; Plumbus Smash keeps its own
// (./cabinetPlay.js), and both share the show’s controller edges.
//
//   keyFor(game, phase, key, settling, repeat) → 'pause' | 'play' | 'leave' | 'hold' | { launch } | { zap: cell } | null
//   heldMove(held) → -1…1, the keys held down for the cruiser
//   padInput(game, pad, pressed, cursor) → { input, cursor }   a step’s input from a controller
//
// Esc pauses a run and leaves from every card; P pauses and plays on; a key
// held down does nothing again; an end card that has only just come up
// holds every key (./cabinetPlay.js’s rules, the same on every cabinet).

import { cellOfKey, moveCursor } from './cronenberg';

export { padEdges, padFor } from './schwiftyPlay';

export const LEFT = ['ArrowLeft', 'a', 'A'];
export const RIGHT = ['ArrowRight', 'd', 'D'];
export const LAUNCH = [' ', 'ArrowUp', 'w', 'W', 'Enter'];

export function keyFor(game, phase, key, settling = false, repeat = false) {
  const act = actOf(game, phase, key, settling);
  return act != null && repeat ? 'hold' : act;
}
function actOf(game, phase, key, settling) {
  if (settling && (phase === 'won' || phase === 'lost')) return 'hold';
  if (key === 'Escape') return phase === 'play' ? 'pause' : 'leave';
  if (key === 'p' || key === 'P') return phase === 'play' ? 'pause' : phase === 'paused' ? 'play' : null;
  if (phase !== 'play') return null;
  if (game === 'cabinet1') return LAUNCH.includes(key) ? { launch: true } : null;
  if (game === 'cabinet3') {
    const cell = cellOfKey(key);
    return cell == null ? null : { zap: cell };
  }
  return null;
}

// the cruiser’s keys, held: left and right together cancel out
export function heldMove(held) {
  const l = LEFT.some((k) => held.has(k)) ? 1 : 0;
  const r = RIGHT.some((k) => held.has(k)) ? 1 : 0;
  return r - l;
}

// A controller, a step: for Space Mortyball the stick or the d-pad moves
// the cruiser and A serves; for Cronenberg Crush the d-pad moves the
// cursor round the portals (`cursor`, kept by the cabinet) and A zaps
// under it. `pad` is the reading, `pressed` its buttons new this frame.
export function padInput(game, pad, pressed = {}, cursor = 4) {
  if (!pad) return { input: {}, cursor };
  if (game === 'cabinet1') {
    const dpad = (pad.right ? 1 : 0) - (pad.left ? 1 : 0);
    const move = dpad || pad.lx || 0;
    return { input: { ...(move && { move }), ...(pressed.a && { launch: true }) }, cursor };
  }
  if (game === 'cabinet3') {
    let at = cursor;
    for (const dir of ['up', 'down', 'left', 'right']) if (pressed[dir]) at = moveCursor(at, dir);
    return { input: pressed.a ? { zap: at } : {}, cursor: at };
  }
  return { input: {}, cursor };
}
