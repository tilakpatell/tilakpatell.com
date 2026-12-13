// The entry cutscene worker’s frame loop: the one place in the cutscene’s code that asks for
// frames. A worker that draws on an OffscreenCanvas has requestAnimationFrame of its own, paced
// by the screen and never by the page’s main thread; where one has none, a timer at 60 a second.
//
// Exports:
//   runLoop(step) → stop()
//     step(now): called once a frame, `now` in ms on performance.now()’s clock; it returns false
//     to end the loop. stop() ends it from outside, before the next step.

const TICK = 1000 / 60;

export function runLoop(step) {
  const raf = typeof requestAnimationFrame === 'function';
  let on = true;
  let pending = null;
  const next = () => (pending = raf ? requestAnimationFrame(tick) : setTimeout(tick, TICK));
  function tick(now) {
    pending = null;
    if (!on) return;
    if (step(raf ? now : performance.now()) === false) on = false;
    else if (on) next();
  }
  next();
  return () => {
    on = false;
    if (pending == null) return;
    if (raf) cancelAnimationFrame(pending);
    else clearTimeout(pending);
    pending = null;
  };
}
