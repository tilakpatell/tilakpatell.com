// The arrival, built when it is first played and not before. Its sets (the
// station and its train, the boats and the forty in them, the steps, the
// Hat: world/arrival.js) were built at every boot, for the visitor who has
// been sorted and will never see them again as much as for the first-year;
// so the world opened later, held more on the graphics chip and downloaded
// more, for nothing. The module (module.js) holds this in the arrival’s
// place: the same face, the sets made at the first start() and the save
// read straight from the store until then.
//
//   arrivalLater(make, saves) → { built, active, save, start(at), skip(),
//     answer(i), step(dt, pressed), info(), jump(at), dispose() }
//     make() → world/arrival.js’s createArrival(…), called once, at the first start() or jump()

import { SAVE, migrate } from './rules/save';

const IDLE = { beat: null, part: null, t: null, since: 0, asking: null, sorted: null, flotilla: null, skippable: false };

export function arrivalLater(make, saves = null) {
  let made = null;
  const get = () => (made ??= make());
  saves?.register?.({ ...SAVE, migrate });
  return {
    get built() {
      return Boolean(made);
    },
    get active() {
      return made?.active ?? false;
    },
    get save() {
      return made ? made.save : migrate(saves?.get?.(SAVE.key, null));
    },
    start: (at = null) => get().start(at),
    jump: (at) => get().jump?.(at),
    skip: () => made?.skip() ?? false,
    answer: (i) => made?.answer(i),
    step: (dt, pressed) => made?.step(dt, pressed),
    info: () => made?.info() ?? { ...IDLE },
    dispose: () => made?.dispose(),
  };
}
