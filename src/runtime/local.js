// The page visit's own small keys (localStorage through rt.saves) and store
// (IndexedDB through rt.store), one each, made the first time anything asks:
// the runtime takes them, and a page with no world (/worlds) reads the same
// ones without making a runtime. universeStore() is the universe's own
// database, `tp-universe`, holding the places you know (`universe-known`):
// apart from tp-store so that store keeps its version and no older tab of it
// is closed (store.js says why), and with no fallback, so it is never
// mirrored into the small keys (a few thousand ids would rewrite the key
// index on every write). With no IndexedDB it is kept for the visit only.

import { createSaves } from './saves';
import { createStore } from './store';

let saves = null;
let store = null;
let universe = null;

export const winOf = () => (typeof window !== 'undefined' ? window : null);
const storage = (win, name) => {
  try {
    return win[name];
  } catch {
    return null;
  }
};
export function localSaves() {
  const win = winOf();
  saves ??= createSaves({ local: storage(win, 'localStorage'), session: storage(win, 'sessionStorage'), win });
  return saves;
}
const idbOf = () => {
  try {
    return winOf()?.indexedDB ?? null;
  } catch {
    return null;
  }
};
export function worldStore() {
  store ??= createStore({ indexedDB: idbOf(), fallback: localSaves() });
  return store;
}
export function universeStore() {
  universe ??= createStore({ indexedDB: idbOf(), name: 'tp-universe', tables: ['universe-known'] });
  return universe;
}
