// What the pilot's body does through a launch (./pilot.js draws it), pure:
// at a moment `t` (ms from the go) of a vehicle's plan (./timeline.js), how
// far each move has got, 0…1.
//
// The Falcon (falconHands): you lean in over the console, your right hand
// leaves the yoke for the hyperdrive levers and pushes them home, Chewie's
// hand beside yours; then, the ship away, your hand goes back to the yoke and
// the jump presses you back into the seat.
//
//   lean    the back bent towards the console (1: all the way in); under
//           0 it's pressed back into the seat by the jump
//   reach   the right hand on the levers (0: on the yoke)
//   push    the levers pushed forward under it (they stay there)
//
// And flown, from the seat (falconYoke): the map's `fly` (lib/flight/
// seatControls.js) as the yoke takes it, both hands on it.
//
//   over    radians the yoke is turned (anticlockwise as you see it, for a
//           turn or a roll to the left), half a radian at most each way
//   pull    metres it comes back towards you with the nose coming up (out
//           with it going down)
//   squeeze 0…1: the hands closing harder on it with the boost (none with
//           reduced motion)

import { clamp01, smooth } from './timeline';

const REST = { lean: 0, reach: 0, push: 0 };

export function falconHands(plan, t, { launching = true } = {}) {
  if (!launching || t <= 0) return { ...REST };
  // (in from the moment you go, the hand on the levers a quarter of a second
  // later, and the push under it as it lands)
  const lean = 0.8 * smooth(t / 320) * (1 - smooth((t - 1050) / 500)) - pressed(plan, t);
  const reach = smooth(t / 280) * (1 - smooth((t - 1150) / 450));
  const push = smooth((t - 200) / 420);
  return { lean, reach, push };
}

// the jump's push back into the seat: building with the go, eased off as
// the flash comes
const pressed = (plan, t) => 0.3 * smooth((t - plan.spool) / 700) * (1 - smooth((t - (plan.peak - 300)) / 300));

// the yoke's reach: half a radian over each way, and 35 mm in or out
const OVER = 0.5;
const PULL = 0.035;
const clamp1 = (x) => Math.max(-1, Math.min(1, x || 0));

export function falconYoke(fly, { reduced = false } = {}) {
  if (!fly) return { over: 0, pull: 0, squeeze: 0 };
  const over = clamp1(-(fly.turn || 0) * 0.7 - (fly.roll || 0) * 0.6) * OVER;
  const pull = clamp1(fly.climb) * PULL;
  const squeeze = reduced ? 0 : clamp01(fly.boost || 0);
  return { over, pull, squeeze };
}
