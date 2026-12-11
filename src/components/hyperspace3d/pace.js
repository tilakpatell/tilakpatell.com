// What the jump’s overlay draws, and how sharp, kept to what its frames
// carry. Pure, so it’s tested in Node; scene.js reads it each frame.
//
// A full-screen pass costs every pixel of the screen whether it shows
// anything or not, and a pass with nothing to show was drawn all the same:
// through the Star Wars gate the films’ tunnel (three cloud lookups, two
// filaments and a cellular shade a pixel) ran from the first frame, a
// second before it comes in, and on through the four seconds of the galaxy
// flown over after its far end had opened past every corner. `shows` says
// which passes have something to draw this frame.
//
// And a crossing, which is long (the gate’s is 25 s), steps its sharpness
// down while its frames run slow: `paced` reads the gaps between the frames
// drawn, PACE.frames at a time, and a run whose middle gap is over
// PACE.slow ms (under about 40 a second) gives back PACE.step of the pixel
// ratio, never below PACE.floor (nor below 1 on a screen it started over 1
// on: the ship drawn soft reads worse than a frame missed). The middle gap,
// so the page under it stopping the thread now and then (the next page
// made behind the crossing) is not taken for the overlay’s own cost.

export const PACE = Object.freeze({ frames: 18, slow: 25, step: 0.25, floor: 0.75 });

// The passes with something to draw: `flash`, `glow` and `streaks` by how
// much of each shows; the tunnel while some of it is in (`amount`) and its
// far end (`hole`, in half-heights, tunnel.js’s uHole and its soft edge,
// 0.02 inside it) has not opened past the screen’s corners (`aspect`).
export function shows({ flash = 0, glow = 0, streaks = 0, amount = 0, hole = 0, aspect = 16 / 9 }) {
  const corner = Math.hypot(Math.max(aspect, 1e-3), 1);
  return {
    flash: flash > 0,
    glow: glow > 0,
    streaks: streaks > 0,
    tunnel: amount > 0 && !(hole > 0 && hole - 0.02 >= corner),
  };
}

// The new pixel ratio for the frames `gaps` (ms between the frames drawn),
// or null to keep `ratio`. `from` is the ratio the jump began at.
export function paced(gaps, ratio, from = ratio, pace = PACE) {
  if (!Array.isArray(gaps) || gaps.length < pace.frames) return null;
  const run = gaps.slice(-pace.frames).sort((a, b) => a - b);
  const middle = run[Math.floor(run.length / 2)];
  if (!(middle > pace.slow)) return null;
  const floor = from > 1 ? Math.max(pace.floor, 1) : pace.floor;
  const next = Math.max(floor, Math.round((ratio - pace.step) * 4) / 4);
  return next < ratio ? next : null;
}

// A pacer for one jump: `frame(now)` once a frame drawn → a ratio to draw at
// from now on, or null. Only through a crossing (`on`), and not over its
// first frames, which link and send what’s left.
export function createPace(ratio, { on = true, pace = PACE } = {}) {
  const from = ratio;
  let now = ratio;
  let last = 0;
  let seen = 0;
  const gaps = [];
  return {
    frame(at) {
      if (!on) return null;
      const gap = last ? at - last : 0;
      last = at;
      seen += 1;
      if (seen <= 3) return null;
      gaps.push(gap);
      if (gaps.length > pace.frames) gaps.shift();
      const next = paced(gaps, now, from, pace);
      if (next === null) return null;
      now = next;
      gaps.length = 0;
      return next;
    },
    get ratio() {
      return now;
    },
  };
}
