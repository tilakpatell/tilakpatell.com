// Which worlds have an entry cutscene, and whether a visit to one is the first. Each world’s script
// is loaded only when it is asked for (./scripts.js, apart so the worker reaches no lib/hooks), so
// the page that does not play one pays nothing for it.
//
//   scriptFor(to) → Promise<script> | null   the script for a path (`/hogwarts`), or null for a
//     place with none; the promise is the script module’s default export (./scripts.js’s);
//     scripted() → the paths that have one
//   firstVisitOf(world) → () => boolean   asks the world’s own save whether this visit is its
//     first: Hogwarts’ is `landsInArrival(migrate(save))`, as module.js decides it, read through
//     hogwarts/shared/cutscene.js, from the browser’s store (rt.saves keeps it as { v, data }, or bare before the key is registered)

import { local } from '../../../lib/hooks';
import { SAVE, landsInArrival, migrate } from '../../hogwarts/shared/cutscene';

export { scriptFor, scripted } from './scripts';

const unwrap = (raw) => (raw && typeof raw === 'object' && 'v' in raw && 'data' in raw ? raw.data : raw);

const FIRST = {
  hogwarts: () => landsInArrival(migrate(unwrap(local.get(SAVE.key, null)))),
};

// (a world with no way of telling is taken to be visited before: the later outro never skips a world’s own opening)
export const firstVisitOf = (world) => FIRST[world] ?? (() => false);
