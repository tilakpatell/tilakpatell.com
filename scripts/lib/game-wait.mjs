/* global window */
// waitInFrames(pages, fn, frames, what): fn() until it answers, timed in the
// pages' own frames (the universe's `window.__universe().drawnFrames`, the frames
// it has drawn: scene.js's DEV hook), not the wall's: it times out once every
// page has drawn `frames` frames and fn() still hasn't answered. Two pages
// drawing in software on a slow runner can take seconds a frame, and a minute
// or more before their first frames come at all (CI, run 49487485188: Bravo's
// first pose 149 s in, Alpha's 71 s, one every 4 s after), and a wall-clock
// budget then measured the runner, not the game. (The universe's `t` is the
// wall's own, spaceTime(Date.now()), so it can't be the clock here.) The
// wall's limit (`wallMs`) stays only for a page that stops drawing at all.
// `floorMs`, the step's old wall budget, is kept as a floor: a step that
// rides the network's timers (a hello, an ally's ask) rather than the frames
// still has those seconds on a page drawing sixty frames a second, so where
// the frames are quick the bar is the old one, and only a page slow to draw is
// given its frames. `waitInFrames.last` holds the frames and wall seconds the
// last wait took.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const framesOf = (page) => page.evaluate(() => (typeof window.__universe === 'function' ? (window.__universe().drawnFrames ?? null) : null)).catch(() => null);

export async function waitInFrames(pages, fn, frames, what, { floorMs = 0, wallMs = 600000, stepMs = 250 } = {}) {
  const t0 = Date.now();
  const from = await Promise.all(pages.map(framesOf));
  // the fewest any page has drawn since: each must have had its frames
  const drawn = async () => {
    const now = await Promise.all(pages.map(framesOf));
    return Math.min(...now.map((n, i) => (n == null || from[i] == null ? 0 : n - from[i])));
  };
  for (;;) {
    const v = await fn();
    if (v) {
      waitInFrames.last = { what, frames: await drawn(), wall: (Date.now() - t0) / 1000 };
      return v;
    }
    const n = await drawn();
    if (n > frames && Date.now() - t0 > floorMs) throw new Error(`timed out: ${what} (${frames} frames of each page and ${floorMs / 1000} s; ${((Date.now() - t0) / 1000).toFixed(0)} s of the wall)`);
    if (Date.now() - t0 > wallMs) throw new Error(`timed out: ${what} (a page stopped drawing: ${n} frames in ${wallMs / 1000} s of the wall)`);
    await sleep(stepMs);
  }
}
