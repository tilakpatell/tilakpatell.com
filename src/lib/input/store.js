// The visitor's hands kept between visits, under `tp-hands` (bindings &
// toggles, remap.js's stored form) and `tp-pad` (controller layout, dead zone,
// response curve and trigger threshold, padShape.js's form), read and written
// where either may fail (a private window, a full store, a blocked one), so a
// fight always has its bindings and pad feel: the defaults when nothing can be
// read. Every write notifies in-process listeners and dispatches a CustomEvent
// (`tp:hands` / `tp:pad`) so live prompts and HUD caps update immediately.
//
//   HANDS_KEY, HANDS_EVENT; loadHands(storage); saveHands(storage, changes); onHandsChange(fn)
//   PAD_KEY, PAD_EVENT; loadPadSettings(storage); savePadSettings(storage, settings); onPadSettingsChange(fn)

import { readStore, writeStore } from './remap';
import { PAD_DEFAULTS, readPadSettings } from './padShape';

export const HANDS_KEY = 'tp-hands';
export const HANDS_EVENT = 'tp:hands';
export const PAD_KEY = 'tp-pad';
export const PAD_EVENT = 'tp:pad';

const handsListeners = new Set();
const padListeners = new Set();

function emit(eventName, listeners, detail) {
  for (const fn of listeners) {
    try {
      fn(detail);
    } catch {
      // keep notifying remaining subscribers
    }
  }
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent(eventName, { detail }));
    }
  } catch {
    // ignore dispatch errors outside a browser window
  }
}

function subscribe(key, listeners, read, fn) {
  listeners.add(fn);
  const onStorage = (e) => {
    if (e.key !== key) return;
    fn(read(e.storageArea ?? null));
  };
  const hasWindow = typeof window !== 'undefined' && typeof window.addEventListener === 'function';
  if (hasWindow) window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(fn);
    if (hasWindow) window.removeEventListener('storage', onStorage);
  };
}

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
    const stored = writeStore(changes);
    storage.setItem(HANDS_KEY, JSON.stringify(stored));
    emit(HANDS_EVENT, handsListeners, stored.fights);
    return true;
  } catch {
    return false;
  }
}

export const onHandsChange = (fn) => subscribe(HANDS_KEY, handsListeners, loadHands, fn);

export function loadPadSettings(storage) {
  try {
    const raw = storage?.getItem(PAD_KEY);
    return raw ? readPadSettings(JSON.parse(raw)) : { ...PAD_DEFAULTS };
  } catch {
    return { ...PAD_DEFAULTS };
  }
}

export function savePadSettings(storage, settings) {
  try {
    if (!storage) return false;
    const next = readPadSettings(settings);
    storage.setItem(PAD_KEY, JSON.stringify({ v: 1, ...next }));
    emit(PAD_EVENT, padListeners, next);
    return true;
  } catch {
    return false;
  }
}

export const onPadSettingsChange = (fn) => subscribe(PAD_KEY, padListeners, loadPadSettings, fn);
