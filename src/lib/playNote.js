import { useSyncExternalStore } from 'react';
import { subscribeSet } from './storeBus';

// What you're playing with the others just now, in a few words ("Hunt 2/5",
// "You're it"): one line for the whole page, written by whoever holds the
// link to them (universe/online/OnlineProvider.jsx, from the expansions'
// views) and read by any players chip, in whatever world it's drawn
// (runtime/hud/PlayersChip.jsx: the runtime may not import the universe, and
// a world needn't pass it along). Null while nothing's on.
//
// setPlayNote(text | null), getPlayNote(), usePlayNote() → the line now.

let note = null;
const heard = new Set();

export function setPlayNote(text) {
  const next = typeof text === 'string' && text.trim() ? text.trim() : null;
  if (next === note) return;
  note = next;
  for (const fn of heard) fn();
}
export const getPlayNote = () => note;
const listen = (fn) => subscribeSet(heard, fn);
const none = () => null; // (on the server, and in a first render before hydration)
export const usePlayNote = () => useSyncExternalStore(listen, getPlayNote, none);
