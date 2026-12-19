// A key's cap where a prompt is drawn (the hands' design: a prompt shows the
// visitor's own legend): caps.js's capOf in the keys' hand, with the bindings
// kept under `tp-hands` (store.js) and the legends learnt so far, the
// layout's (navigator.keyboard.getLayoutMap(), where the browser gives one)
// and those learnt from each key as it is pressed (`learn`, which the scenes'
// key handlers call). One for the page (`legends`); `createLegends` for a test.
//
//   createLegends({ storage, keyboard }) → { keyCap(fight, id), learn(keydown), ready }
//   legends: the page's, on its localStorage and navigator.keyboard

import { bindingsOf } from './remap';
import { capOf, learnKey } from './caps';
import { loadHands } from './store';

export function createLegends({ storage = null, keyboard = null } = {}) {
  let layout = null;
  let learnt = null;
  let asked;
  try {
    asked = keyboard?.getLayoutMap?.();
  } catch {
    asked = null;
  }
  const ready = Promise.resolve(asked)
    .then((m) => {
      if (m && typeof m.get === 'function') layout = m;
    })
    .catch(() => {});
  return {
    ready,
    keyCap: (fight, id) => capOf(fight, id, { hand: 'keys', bindings: bindingsOf(fight, loadHands(storage)), layout, learnt }),
    learn(e) {
      if (e) learnt = learnKey(learnt, e.code, e.key);
    },
  };
}

const page = () => {
  try {
    return { storage: globalThis.localStorage ?? null, keyboard: globalThis.navigator?.keyboard ?? null };
  } catch {
    return {};
  }
};
export const legends = createLegends(page());
