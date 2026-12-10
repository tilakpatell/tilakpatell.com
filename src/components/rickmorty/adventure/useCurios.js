// The visit's curios (./curios.js), made the first time a page asks, on the
// runtime's saves: useCurios() → { found, find(id) }, re-rendering as one is found.
import { useSyncExternalStore } from 'react';
import { localSaves } from '../../../runtime/local';
import { createCurios } from './curios';

let store = null;
let snap = null;
const curios = () => {
  if (store) return store;
  store = createCurios({ saves: localSaves() });
  snap = store.found;
  store.on(() => (snap = store.found));
  return store;
};
const get = () => (curios(), snap);

export function useCurios() {
  const s = curios();
  const found = useSyncExternalStore(s.on, get, get);
  return { found, find: s.find };
}
