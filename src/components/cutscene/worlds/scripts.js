// Which worlds have an entry cutscene, and each one’s script, loaded only when it is asked for, so
// the page that does not play one pays nothing for it. Apart from index.js (which re-exports it) so
// the cutscene’s worker, which needs only this, reaches nothing of the page’s: index.js’s
// firstVisitOf reads the browser’s store through lib/hooks, and lib/hooks brings React.
//
//   scriptFor(to) → Promise<script> | null   the script for a path (`/hogwarts`), or null for a
//     place with none; the promise is the script module’s default export
//   scripted() → the paths that have one

const SCRIPTS = {
  '/hogwarts': () => import('./hogwarts/script').then((m) => m.default),
};

export const scriptFor = (to) => (SCRIPTS[to] ? SCRIPTS[to]() : null);
export const scripted = () => Object.keys(SCRIPTS);
