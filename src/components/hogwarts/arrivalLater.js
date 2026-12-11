// The arrival, built when it is first played and not before. Its sets (the
// station and its train, the boats and the forty in them, the steps, the
// Hat: world/arrival.js) were built at every boot, for the visitor who has
// been sorted and will never see them again as much as for the first-year;
// so the world opened later, held more on the graphics chip and downloaded
// more, for nothing. The module (module.js) holds this in the arrival’s
// place: the same face, the sets made at the first start() and the save
// read straight from the store until then. And when a ride is over its
// sets are let go again (a few seconds after, so nothing is taken down in
// the frame the Sorting ends): the station, the boats and the forty in them
// were otherwise held on the graphics chip for the rest of the visit, hidden.
// Its save is kept as it was left; the Menu’s “The arrival” builds them again.
//
//   arrivalLater(make, saves) → { built, active, held, opening, save, start(at, { held }?), release(),
//     skip(), answer(i), step(dt, pressed), idle(dt), info(), jump(at), dispose() }
//     (held, release: an entry cutscene’s cue, world/arrival.js’s)
//     make() → world/arrival.js’s createArrival(…), called at the first start() or jump(), and
//       again at the first after a ride has ended and its sets have gone
//   REST: seconds after a ride’s end before its sets are disposed

import { SAVE, migrate } from './rules/save';

export const REST = 4;
const IDLE = { beat: null, part: null, t: null, since: 0, asking: null, sorted: null, flotilla: null, skippable: false };

export function arrivalLater(make, saves = null) {
  let made = null;
  let kept = null; // the save a ride left, once its sets have gone
  let rode = false; // a ride has been under way since the sets were built
  let rest = 0;
  const get = () => {
    if (!made) {
      made = make();
      rode = false;
      rest = 0;
    }
    return made;
  };
  saves?.register?.({ ...SAVE, migrate });
  return {
    get built() {
      return Boolean(made);
    },
    get active() {
      return made?.active ?? false;
    },
    get held() {
      return made?.held ?? false;
    },
    // (a promise of what the ride's first shot waits on, or null: world/arrival.js's `opening`)
    get opening() {
      return made?.opening ?? null;
    },
    get save() {
      return made ? made.save : (kept ?? migrate(saves?.get?.(SAVE.key, null)));
    },
    start: (at = null, opts) => (opts ? get().start(at, opts) : get().start(at)), // (the call as it always was, with no cue)
    release: () => made?.release?.() ?? false,
    jump: (at) => get().jump?.(at),
    skip: () => made?.skip() ?? false,
    answer: (i) => made?.answer(i),
    step(dt, pressed) {
      if (!made) return undefined;
      rode = rode || made.active;
      rest = 0;
      return made.step(dt, pressed);
    },
    // a frame with no ride under way (the module steps the arrival only while it is): the
    // seconds since one ended counted, and its sets let go at REST
    idle(dt) {
      if (!made || !rode || made.active) return;
      rest += dt;
      if (rest < REST) return;
      kept = made.save;
      made.dispose();
      made = null;
    },
    info: () => made?.info() ?? { ...IDLE },
    dispose: () => made?.dispose(),
  };
}
