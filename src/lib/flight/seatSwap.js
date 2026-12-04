// The swap between the two seats, V: from behind the ship into its cockpit
// and back out, on the universe map and in the galaxy (each scene.js's
// setSeat and frame). The ship out there and the cockpit you sit in are two
// scenes (the cockpit is drawn over the other, in metres, from the pilot's
// eye: universe/cabs.js), so one can't be flown into the other; the swap
// is a cut, and this is how it is hidden. Going in, the camera gathers speed
// toward the hull, the picture blurs outward and dims as it closes, the
// cockpit takes the ship's place at the darkest frame, and the light comes
// back on you sitting down: the head a little off its rest, settling. Coming
// out is the same played short, the cut early, so the pull back is seen from
// outside. With reduced motion there is no swap: the other seat, at once.
//
// One clock, `k`: 0 behind the ship, 1 in the seat, moved toward `want` at a
// fixed rate, so it takes the same time at any frame rate. Pure.
//
//   stepSeat(k, want, dt, { reduced }) → the clock, dt seconds on
//   seatLook(k, want) → { inside, light, rush, settle }: whether the cockpit
//     is drawn (and the ship not), the light's share (the exposure's
//     multiplier), the outward blur (post.js's rush, 0…1), and how far off
//     its rest the head is (1 as the cockpit comes in, 0 settled)
//   seatTravel(t, to) → the camera's share of the way at the share `t` of
//     the swap's time, to 'cockpit' or to 'chase'
//   boardNow({ ready, waitedMs, reduced }) → whether to go in now: a
//     cockpit still being built is waited for behind the ship, so the swap
//     plays whole and its build's long frame is not in it, but not for long
//   stepLean(lean, leaning, dt, { reduced }) → 0…1: while the cockpit is
//     waited for, and on the way in, the camera behind the ship leans in on
//     it (SEAT_LEAN of the chase's distance), so V is answered the frame it's
//     pressed, however long the cockpit takes
//   stepBlink(b, dt, { reduced }), blinkLook(b) → { shown, light }: a
//     cockpit that arrives once you're already in the seat (the wait ran
//     out, or the view came back from the map) comes in under a blink

export const SEAT_IN_MS = 720;
export const SEAT_OUT_MS = 520;
export const CUT_IN = 0.5; // the clock's reading the cockpit comes in at
export const CUT_OUT = 0.72; // and goes at, on the way down from 1
export const DIP = 0.06; // the least of the light, at the cut
export const BOARD_WAIT_MS = 1500;
export const BLINK_MS = 420;
export const SEAT_LEAN = 0.16; // the share of the chase camera's distance closed while leaning in

const DIM = 0.3; // how far either side of the cut the light is down, in the clock's units
const BLUR = 0.46; // and the blur
const RUSH_IN = 0.75;
const RUSH_OUT = 0.5;
const ARRIVE = 0.66; // going in, the camera is there by this share of the time

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => x * x * (3 - 2 * x);
const smoother = (x) => x * x * x * (x * (x * 6 - 15) + 10);
// 1 at `c`, 0 from `w` either side of it
const bump = (x, c, w) => 1 - smooth(clamp01(Math.abs(x - c) / w));

export function stepSeat(k, want, dt, { reduced = false } = {}) {
  if (reduced || k === want) return want;
  const step = (dt * 1000) / (want > k ? SEAT_IN_MS : SEAT_OUT_MS);
  return want > k ? Math.min(want, k + step) : Math.max(want, k - step);
}

export function seatLook(k, want) {
  const going = want > 0.5;
  const cut = going ? CUT_IN : CUT_OUT;
  // (at either end the picture is as it is, whichever way it's about to go)
  const moving = k > 0 && k < 1;
  const dark = moving ? bump(k, cut, DIM) : 0;
  return {
    inside: going ? k >= CUT_IN : k > CUT_OUT,
    light: 1 - (1 - DIP) * dark,
    rush: moving ? (going ? RUSH_IN : RUSH_OUT) * bump(k, cut, BLUR) : 0,
    settle: going && k >= CUT_IN && k < 1 ? (1 - (k - CUT_IN) / (1 - CUT_IN)) ** 3 : 0,
  };
}

export function seatTravel(t, to) {
  const x = clamp01(t);
  if (to === 'cockpit') return smoother(clamp01(x / ARRIVE));
  return 1 - (1 - x) ** 3;
}

export const boardNow = ({ ready, waitedMs, reduced = false }) => Boolean(ready || reduced || waitedMs >= BOARD_WAIT_MS);

const LEAN_IN = 2.2; // the lean's ease, a second: in as you wait, and quicker back
const LEAN_OUT = 6;
export function stepLean(lean, leaning, dt, { reduced = false } = {}) {
  if (reduced) return 0;
  const next = lean + ((leaning ? 1 : 0) - lean) * (1 - Math.exp(-dt * (leaning ? LEAN_IN : LEAN_OUT)));
  return !leaning && next < 0.001 ? 0 : next;
}

export const stepBlink = (b, dt, { reduced = false } = {}) => (reduced ? 1 : Math.min(1, b + (dt * 1000) / BLINK_MS));

export function blinkLook(b) {
  return { shown: b >= 0.5, light: b <= 0 || b >= 1 ? 1 : 1 - (1 - DIP) * bump(b, 0.5, 0.5) };
}
