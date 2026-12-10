// The visit's Encore (./encore.js): today's three contracts, made the first
// time a page asks, on the runtime's saves. encoreStore() is the store (the
// purse pays its contracts: ./purse.js's won); useEncore() → { contracts,
// isDone(id), left }, re-rendering as one is done.
import { useSyncExternalStore } from 'react';
import { localSaves } from '../../../runtime/local';
import { createEncore } from './encore';

let store = null;
let ticks = 0;
export function encoreStore() {
  if (store) return store;
  store = createEncore({ saves: localSaves() });
  store.on(() => (ticks += 1));
  return store;
}
const tick = () => ticks;

export function useEncore() {
  const e = encoreStore();
  useSyncExternalStore(e.on, tick, tick);
  return { contracts: e.contracts, isDone: e.isDone, left: e.left };
}
