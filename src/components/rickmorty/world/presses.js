// C-137's presses that wait for their moment (./RmWorld.jsx's): E pressed
// while the screen's fading (a door, a hatch, a blink back to the way in) or
// the cruiser's setting down acts once it's over, and F in a duel pressed
// during the gap between shots fires as the gap ends; each through
// lib/press.js's createCooldownPress, so a press is spent once. And what the
// walking keys, the touch stick and the pad's left stick ask of Morty: the
// keys held are his whatever the screen's doing, kept through a door, and
// only a fade holds him still. Pure; the windows are proved in
// proofs/Proofs/RmPress.lean.
import { createCooldownPress } from '../../../lib/press';

// how long before a fade ends an E may be pressed and still act (s): the
// slower fade, down a hatch or up a ladder, is 0.48 s, with a frame to spare
export const ACT_BUFFER = 0.6;
// a duel's shots: the least gap between two (s), and how long before it
// ends an F may be pressed and still fire as it does (s)
export const FIRE_GAP = 0.5;
export const FIRE_BUFFER = 0.25;

export const newPresses = () => ({ act: createCooldownPress({ buffer: ACT_BUFFER }), fire: createCooldownPress({ buffer: FIRE_BUFFER }) });

// whether E can do anything now, and F in a duel
export const canAct = (s) => !s.fading && !s.landing;
export const canFire = (s) => Boolean(s.duel) && !s.fading && s.t - (s.firedAt ?? -1e9) >= FIRE_GAP;

// every frame, after the sim's clock has moved by dt: a waiting press, its moment come
export function stepPresses(s, dt, { act, fire }) {
  s.presses.act.ready(canAct(s), dt);
  if (s.presses.act.take()) act();
  s.presses.fire.ready(canFire(s), dt);
  if (s.presses.fire.take()) fire();
}

// on foot: forward and to the side (each the keys' ±1 plus the sticks', not
// yet clamped) and whether he runs (Shift, the stick pushed right out, or a bumper)
export function footInput(keys, stick, pad, fading) {
  let fwd = (keys.has('up') ? 1 : 0) - (keys.has('down') ? 1 : 0) - stick.y;
  let side = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0) + stick.x;
  if (pad) {
    fwd -= pad.ly;
    side += pad.lx;
  }
  if (fading) fwd = side = 0;
  return { fwd, side, run: keys.has('run') || Math.hypot(stick.x, stick.y) > 0.92 || Boolean(pad?.rb || pad?.lb) };
}
