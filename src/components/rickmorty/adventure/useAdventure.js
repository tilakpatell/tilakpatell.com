// The one hook the Rick and Morty pages mount (C-137, its planets, the
// Citadel): the adventure's store (./adventure.js), made the first time any of
// them asks, on the visit's saves, reading what's done in C-137
// (tp-c137-done, and the tasks a planet's site took over: ../planets/saves.js's
// carriedTasks) and at the Citadel (tp-citadel-done) as each event comes.
// In a DEV build the checks drive it through window.__RMSTORY__, as they do
// C-137 through __C137__. What it's fed pays too (./purse.js's fed): an
// episode ended pays its Schmeckles, once ever, on whichever page ends it.

import { useCallback, useSyncExternalStore } from 'react';
import { local } from '../../../lib/hooks';
import { localSaves } from '../../../runtime/local';
import { createAdventure } from './adventure';
import { usePurse } from './purse';
import { carriedTasks } from '../planets/saves';

let store = null;
function adventure() {
  if (store) return store;
  store = createAdventure({ saves: localSaves(), read: { tasks: () => [...local.get('tp-c137-done', []), ...carriedTasks()], citadel: () => local.get('tp-citadel-done', []) } });
  if (import.meta.env.DEV && typeof window !== 'undefined') window.__RMSTORY__ = { get: store.get, feed: store.feed, dialOpen: store.dialOpen, jump: store.jump, reset: store.reset };
  return store;
}

// { started, intro, state, objective, feed, dialOpen, coordinates, lockNote, setFreeRoam, keepUnsaid, takeUnsaid }
export function useAdventure() {
  const a = adventure();
  // (the server's snapshot is the same: the tests render with renderToStaticMarkup)
  const state = useSyncExternalStore(a.on, a.get, a.get);
  const { fed } = usePurse();
  const feed = useCallback(
    (e) => {
      const out = a.feed(e);
      fed(e, out);
      return out;
    },
    [a, fed],
  );
  return { started: a.started, intro: a.intro, state, objective: a.objective(), feed, dialOpen: a.dialOpen, coordinates: a.coordinates, lockNote: a.lockNote, setFreeRoam: a.setFreeRoam, keepUnsaid: a.keepUnsaid, takeUnsaid: a.takeUnsaid };
}
