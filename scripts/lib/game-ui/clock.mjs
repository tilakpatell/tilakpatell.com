/* global window, document */
// The clock a strip of motion is shot on (scripts/game-ui-shots.mjs): put in the page with page.evaluate(installClock).
// A screen is judged in motion, and a still cannot show it; software GL draws a frame in hundreds of milliseconds,
// so the wall’s clock cannot be trusted to land a picture 50 ms after a press. So after the cause the script holds
// every animation the page runs (CSS animations and transitions, and the Web Animations the site starts) and sets
// each to the time asked, measured from the cause: window.__guxClock.cause() as the press is made, then at(ms) before
// each frame’s picture. An animation that starts after the cause (React commits it a frame later) is placed by its
// own start on the document’s timeline. What the page times with setTimeout (a toast’s life, a tab’s body arriving)
// runs on the wall’s clock and is not stepped: the strip says so, and a thing that lasts has its last frame shot by
// the wall.
//
//   window.__guxClock = { cause(), at(ms) → { animations, held }, release() }
export function installClock() {
  let t0 = null;
  let start = new WeakMap();
  const now = () => document.timeline.currentTime ?? performance.now();
  const cause = () => {
    t0 = now();
    start = new WeakMap();
  };
  const at = (ms) => {
    if (t0 == null) cause();
    const list = document.getAnimations();
    for (const a of list) {
      if (!start.has(a)) start.set(a, Math.max(0, (a.startTime ?? now()) - t0));
      a.pause();
      const local = Math.max(0, ms - start.get(a));
      const timing = a.effect?.getComputedTiming?.();
      const end = timing?.endTime ?? Infinity;
      a.currentTime = Math.min(local, Number.isFinite(end) ? end : local);
    }
    return { animations: list.length, held: list.filter((a) => a.playState === 'paused').length };
  };
  const release = () => {
    for (const a of document.getAnimations()) if (a.playState === 'paused') a.play();
    t0 = null;
  };
  window.__guxClock = { cause, at, release };
}
