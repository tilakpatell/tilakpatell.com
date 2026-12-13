// The models on their way: the player's figure, the crew's and the bay's
// freighter are fetched as the scene's first frames ask for them, and each
// landed just after the world was shown, with shaders the frame guard then
// held back (six programs in the first second, in software). The scene's
// prepare (./index.js) waits for the ones asked for so far, a moment at
// most, so they are made ready with the rooms.
//
//   LOADS_WAIT   ms at most the first frame waits for them (a slow line never holds it: what lands
//     later is readied behind the frames, as before)
//   createLoads() → { track(promise) → the same promise, count, started, idle(wait) → Promise<boolean> }
//     track: a load in flight until it lands or fails; count: those in flight; started: every one ever
//     tracked (the people are given figures a couple a frame: a frame that starts none is the last
//     the warm runs ahead); idle: true once none is in flight (the ones a landing load starts too),
//     false at `wait`. Pure: nothing of three.

export const LOADS_WAIT = 2500;

export function createLoads() {
  let count = 0;
  let started = 0;
  const waiting = new Set();
  const settle = () => {
    count -= 1;
    if (count > 0) return;
    for (const fn of [...waiting]) fn();
  };
  return {
    get count() {
      return count;
    },
    get started() {
      return started;
    },
    track(promise) {
      if (typeof promise?.then !== 'function') return promise;
      count += 1;
      started += 1;
      promise.then(settle, settle);
      return promise;
    },
    idle(wait = LOADS_WAIT) {
      if (count <= 0) return Promise.resolve(true);
      return new Promise((resolve) => {
        const done = (ok) => {
          clearTimeout(timer);
          waiting.delete(landed);
          resolve(ok);
        };
        // (a turn given to what the last landing started: a figure's own parts)
        const landed = () => Promise.resolve().then(() => count <= 0 && done(true));
        const timer = setTimeout(() => done(false), wait);
        waiting.add(landed);
      });
    },
  };
}
