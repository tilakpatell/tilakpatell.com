// How the Tiffin House's doors move, as plain numbers (no three.js, so it's
// tested in Node; ./doors.js draws the leaves from it): the front's pair of
// glass doors open inward as someone comes up to them, from either side,
// and close behind them, and the kitchen's swing door into the kitchen the
// same (`oneWay`); a double-acting door (no `oneWay`) is pushed open away
// from whoever comes to it and swings shut once they're through. Every ease is on the world's clock (`settle`), so a
// door swings the same at 30 and 144 frames a second; under reduced motion
// a door is where it's going at once, with no swing.
//
// near(door, people) → the person nearest the door's middle within its
//   reach: { d, side } (side +1 on the door's +normal side, −1 the other),
//   or null. `door`: { mid: [x, z], normal: [nx, nz], reach, half }; a person
//   [x, z]. Only those within `half` + 0.6 m of the middle along the door's
//   line count: someone walking past along the wall doesn't open it.
// aim(door, state, people) → where the door wants to be, −1 to 1 (1 wide
//   open toward +normal): the front's pair (`oneWay`: +1, inward) open while
//   anyone is near; the swing door chooses its way only while it's near shut
//   (away from the nearest), and keeps it while anyone is still in reach, so
//   it never flips through someone passing.
// step(state, to, dt, { reduced }) → the state after dt seconds: `open`
//   eased toward `to`, faster opening than closing (a push, then a closer's
//   pull), straight there under reduced motion.
// settle(gap, rate, dt) → how far from its stop a leaf is after dt seconds,
//   `gap` from it: eased at `rate` (../pacing.js's `follow`) but never slower
//   than STOP_SPEED, so it meets its stop in a set time (untilShut(gap, rate))
//   and stands still there. The ease alone crept on for a second at less than
//   a pixel a frame, and the leaves' stiles, a few pixels wide, shimmered as
//   they crawled across them. Read as time left to the stop: the time is cut
//   down and turned back into a gap, so frames of any length land alike
//   (proofs/Proofs/DoorStop.lean).

export const OPEN_RATE = 7; // a second: a door pushed open, most of the way in a third of a second
export const CLOSE_RATE = 3.2; // and drawn shut by its closer, more slowly
export const STOP_SPEED = 0.4; // of a full swing a second: the slowest a leaf goes before its stop (about 36°)

export function near(door, people) {
  const [mx, mz] = door.mid;
  const [nx, nz] = door.normal;
  let best = null;
  for (const p of people) {
    if (!p) continue;
    const dx = p[0] - mx;
    const dz = p[1] - mz;
    const across = dx * nx + dz * nz; // (through the door)
    const along = Math.abs(dx * -nz + dz * nx); // (along its line)
    const d = Math.hypot(dx, dz);
    if (d > door.reach || along > door.half + 0.6) continue;
    if (!best || d < best.d) best = { d, side: across >= 0 ? 1 : -1 };
  }
  return best;
}

export function aim(door, state, people) {
  const who = near(door, people);
  if (!who) return 0;
  if (door.oneWay) return 1;
  // (its way kept while it's open and someone's still in reach: never flipped through them)
  if (Math.abs(state.open) > 0.08 && state.way) return state.way;
  return -who.side; // (away from them)
}

// the time a leaf `gap` from its stop takes to it, and the gap that's that time out: an ease down
// to the gap where it would go slower than STOP_SPEED (`tail`), then that pace
const tailOf = (rate, stop) => stop / rate;
export function untilShut(gap, rate, stop = STOP_SPEED) {
  const tail = tailOf(rate, stop);
  return gap <= tail ? gap / stop : Math.log(gap / tail) / rate + tail / stop;
}
function gapIn(time, rate, stop) {
  const tail = tailOf(rate, stop);
  return time <= tail / stop ? stop * time : tail * Math.exp(rate * (time - tail / stop));
}
export function settle(gap, rate, dt, stop = STOP_SPEED) {
  if (gap <= 0) return 0;
  const left = untilShut(gap, rate, stop) - Math.max(0, dt);
  return left <= 0 ? 0 : gapIn(left, rate, stop);
}

export function step(state, to, dt, { reduced = false } = {}) {
  const way = to !== 0 ? Math.sign(to) : Math.abs(state.open) > 0.02 ? state.way : 0;
  if (reduced) return { open: to, way };
  const rate = Math.abs(to) > Math.abs(state.open) ? OPEN_RATE : CLOSE_RATE;
  const off = state.open - to;
  const open = to + Math.sign(off) * settle(Math.abs(off), rate, dt);
  return { open, way };
}
