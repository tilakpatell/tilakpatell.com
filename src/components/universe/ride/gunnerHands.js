// A gunner's hands at the guns (the hands' design, the gunner's seats): the
// arrows and W A S D lay the guns, eased in as the nose's fine aim is
// (controls.js's easeKeys); a pad's right stick aims through padShape.js's
// dead zone, RT fires and LT holds the sight past its trigger, RB picks a
// target, Y swaps seats, Start backs out and X held leaves (B is no longer
// read: read while held, a B carried into the seat left it at once). Pure:
// the seat (ride.js) hands in the keys held, the pad as the browser gives it
// and the frame's seconds.
//
//   LEAVE_HOLD → s; layKeys(held) → { turn, climb } (−1 … 1, the keys' names as press.js gives them)
//   gunnerPad(now, before) → { aim: { x, y }, fire, zoom, pick, swap, out, leave } (navigator's
//     Gamepad, standard mapping; `before` the last frame's, for the presses)
//   createGunnerHands() → { lay(held, dt) → the eased { turn, climb }, leaving(down, dt) → true
//     once, the frame the hold to leave (E or X) reaches LEAVE_HOLD }

import { easeKeys } from '../controls';
import { PAD_DEFAULTS, shapeAxis, triggerOn } from '../../../lib/input/padShape';

export const LEAVE_HOLD = 0.5;
const on = (held, a, b) => (held.has(a) || held.has(b) ? 1 : 0);

export function layKeys(held) {
  return { turn: on(held, 'arrowright', 'd') - on(held, 'arrowleft', 'a'), climb: on(held, 'arrowup', 'w') - on(held, 'arrowdown', 's') };
}

// the standard mapping's buttons the seat reads: X 2, Y 3, RB 5, LT 6, RT 7, Start 9
const down = (p, i) => Boolean(p?.buttons?.[i]?.pressed);
const value = (p, i) => {
  const v = p?.buttons?.[i]?.value;
  return Number.isFinite(v) ? v : Number(down(p, i));
};
const pressed = (now, before, i) => down(now, i) && !down(before, i);

export function gunnerPad(now, before) {
  return {
    aim: { x: shapeAxis(now?.axes?.[2] ?? 0, PAD_DEFAULTS), y: shapeAxis(now?.axes?.[3] ?? 0, PAD_DEFAULTS) },
    fire: triggerOn(value(now, 7)),
    zoom: triggerOn(value(now, 6)),
    pick: pressed(now, before, 5),
    swap: pressed(now, before, 3),
    out: pressed(now, before, 9),
    leave: down(now, 2),
  };
}

export function createGunnerHands() {
  const ease = { turn: 0, climb: 0 };
  let held = 0;
  let gone = false;
  return {
    lay: (keys, dt) => easeKeys(ease, layKeys(keys), dt, { ease: 1 }),
    leaving(isDown, dt) {
      if (!isDown) {
        held = 0;
        gone = false;
        return false;
      }
      held += Number.isFinite(dt) && dt > 0 ? dt : 0;
      if (gone || held < LEAVE_HOLD) return false;
      gone = true;
      return true;
    },
  };
}
