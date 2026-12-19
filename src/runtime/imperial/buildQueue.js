// The rooms ahead of the walker, built one at a time while nobody is looking. The tour (./tour.js's
// stream) used to start every room a doorway or two away at once, half a second after a room was
// entered: four builds in parallel (the bridge's passage, training room, lift and holocomm), each
// a module, its scans and a scene made on the page's thread, landed together in the frames the
// walker had just begun to look about in, a stall of seconds. Now the room entered is left to draw
// smoothly first (`settle`), and then one room is built at a time, each in an idle slice and only
// while the walker stands still (`ready`: not walking, not turning), the next only once the last is
// in, with another idle slice between. A walker who never stops is not kept waiting at a closed
// door for ever: past `patience` the next room is built anyway.
//
// A new list (another room entered) replaces the old; a pause (the tour put away, its canvas
// parked) or a cancel drops what is pending; a build already under way runs to its end. A build
// that fails is told to `onError`, and the queue goes on.
//
//   createBuildQueue({ build(id) → Promise, ready?() → bool, onError?(err, id), settle?, wait?, patience?,
//     idle?(fn) → handle, cancelIdle?(handle), later?(fn, ms) → handle, clear?(handle), now?() → ms }) → {
//     want(ids)   the rooms to build, in order (those already built left out by the caller)
//     cancel()    nothing pending; pause() / resume()   while put away
//     pending → [ids], busy → bool, paused → bool }

export const QUEUE = Object.freeze({ settle: 800, wait: 250, patience: 3000 });

const browserIdle = (fn) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 1000 }) : setTimeout(fn, 16));
const browserCancelIdle = (id) => (typeof cancelIdleCallback === 'function' ? cancelIdleCallback(id) : clearTimeout(id));

export function createBuildQueue({
  build,
  ready = () => true,
  onError = () => {},
  settle = QUEUE.settle,
  wait = QUEUE.wait,
  patience = QUEUE.patience,
  idle = browserIdle,
  cancelIdle = browserCancelIdle,
  later = (fn, ms) => setTimeout(fn, ms),
  clear = (id) => clearTimeout(id),
  now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
} = {}) {
  let list = [];
  let timer = null;
  let slice = null;
  let running = false;
  let paused = false;
  let since = 0; // when the next build became due: past `patience`, it goes whether or not the walker stands still
  let gen = 0;

  function unschedule() {
    if (timer !== null) clear(timer);
    if (slice !== null) cancelIdle(slice);
    timer = null;
    slice = null;
  }
  function schedule(delay) {
    unschedule();
    if (paused || !list.length) return;
    const g = gen;
    timer = later(() => {
      timer = null;
      slice = idle(() => {
        slice = null;
        if (g === gen) next();
      });
    }, delay);
  }
  function next() {
    if (paused || !list.length) return;
    if (running) return schedule(wait);
    if (!since) since = now();
    if (!ready() && now() - since < patience) return schedule(wait);
    const id = list.shift();
    const g = gen;
    running = true;
    since = 0;
    Promise.resolve()
      .then(() => build(id))
      .catch((err) => onError(err, id))
      .finally(() => {
        running = false;
        // (another idle slice before the next: the frame the room landed in is the walker's)
        if (g === gen) schedule(0);
      });
  }
  return {
    want(ids = []) {
      gen += 1;
      list = [...new Set(ids)];
      since = 0;
      schedule(settle);
    },
    cancel() {
      gen += 1;
      list = [];
      since = 0;
      unschedule();
    },
    pause() {
      paused = true;
      unschedule();
    },
    resume() {
      if (!paused) return;
      paused = false;
      since = 0;
      schedule(settle);
    },
    get pending() {
      return [...list];
    },
    get busy() {
      return running;
    },
    get paused() {
      return paused;
    },
  };
}
