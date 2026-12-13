// How the world keeps to the clock, whatever the frame rate: pure, tested
// beside this file and proved in proofs/Proofs/Pacing.lean.
//
// follow(x, to, rate, dt) → where x is after dt seconds of easing toward
//   `to` at `rate` a second: to + (x − to)·e^(−rate·dt). Exact in time, so two
//   frames of a and b seconds land where one of a + b does, and 30, 60 and
//   144 frames a second ease the same path. (`x += (to − x)·k` with a fixed k
//   a frame is the fault it replaces: it eases faster on a faster screen.)
// chase(x, from, to, rate, dt) → follow's ease against a target that moves
//   steadily from `from` to `to` through the step: x′ = r(g − x) solved exactly,
//   to + (x − from)·e^(−r·dt) − (v / r)(1 − e^(−r·dt)), v = (to − from) / dt. A
//   camera eased once a step toward where the walker ends it lags by a share of
//   the step's own length, so uneven frames wobble the walker against the view;
//   this lags the same however the time is cut (no time: no move).
// chasePose(prev, from, want, dt, rate, reduced) → a view ({ pos, look, up })
//   chased so, each of its numbers, up kept a unit; `want` itself with motion
//   turned down, or with nothing to ease from.
// share(rate, dt) → the part of the way such a step goes, 1 − e^(−rate·dt),
//   for a vector's lerp or an angle's turn.
// frameTime(now, last, fallback, { cap, pause }) → the seconds a frame stands
//   for, read off the clock (ms timestamps): the time since the last frame, to
//   `cap`; a gap past `pause` (the loop rested, a tab come back to) or no last
//   frame is no measure of the frames, so `fallback` (useScene's own step).
// slices(dt, step) → [n, size]: a long frame walked in n equal slices of at
//   most `step` seconds, so a slow device's stride collides as a fast one's.
// walked(h, dt, step, stride) → h after `stride(h, slice)` for each slice of
//   dt (and once with none, for no time: a stride stood still).

export const follow = (x, to, rate, dt) => to + (x - to) * Math.exp(-rate * Math.max(0, dt));

export function chase(x, from, to, rate, dt) {
  if (!(dt > 0)) return x;
  const e = Math.exp(-rate * dt);
  return to + (x - from) * e - ((to - from) / (rate * dt)) * (1 - e);
}

export function chasePose(prev, from, want, dt, rate, reduced = false) {
  if (reduced || !prev || !from) return { pos: [...want.pos], look: [...want.look], up: unit(want.up) };
  const on = (k) => [0, 1, 2].map((i) => chase(prev[k][i], from[k][i], want[k][i], rate, dt));
  return { pos: on('pos'), look: on('look'), up: unit(on('up')) };
}

const unit = ([x, y, z]) => {
  const n = Math.hypot(x, y, z) || 1;
  return [x / n, y / n, z / n];
};

export const share = (rate, dt) => 1 - Math.exp(-rate * Math.max(0, dt));

export const CAP = 1; // seconds: a frame walked whole, down to one a second
export const PAUSE = 1; // seconds: a longer gap is a pause, not a frame

export function frameTime(now, last, fallback, { cap = CAP, pause = PAUSE } = {}) {
  const gap = (now - last) / 1000;
  if (!last || !(gap > 0) || gap > pause) return fallback;
  return Math.min(cap, gap);
}

export function slices(dt, step) {
  if (!(dt > 0)) return [0, 0];
  const n = Math.ceil(dt / step - 1e-9);
  return [n, dt / n];
}

export function walked(h, dt, step, stride) {
  const [n, size] = slices(dt, step);
  if (!n) return stride(h, 0);
  for (let i = 0; i < n; i++) h = stride(h, size);
  return h;
}
