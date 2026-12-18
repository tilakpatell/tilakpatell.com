// The visitor's hands kept between visits, under `tp-hands`: remap.js's
// stored form in the browser's storage, read and written where either may
// fail (a private window, a full store, a blocked one), so a fight always
// has its bindings: the defaults when nothing can be read. Pure but for the
// storage handed in.
//
//   HANDS_KEY; loadHands(storage) → changes ({} for nothing kept or unreadable)
//   saveHands(storage, changes) → whether they were kept

import { readStore, writeStore } from './remap';

export const HANDS_KEY = 'tp-hands';

export function loadHands(storage) {
  try {
    const raw = storage?.getItem(HANDS_KEY);
    return raw ? readStore(JSON.parse(raw)) : {};
  } catch {
    return {};
  }
}

export function saveHands(storage, changes) {
  try {
    if (!storage) return false;
    storage.setItem(HANDS_KEY, JSON.stringify(writeStore(changes)));
    return true;
  } catch {
    return false;
  }
}
