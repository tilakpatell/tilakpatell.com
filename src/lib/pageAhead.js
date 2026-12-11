// A page’s code fetched ahead of its route, by its path. Only App.jsx may import a page
// (scripts/health/boundary-breaks.mjs), so it hands over the same loaders its lazy() routes use,
// and whoever knows a visit is coming (the entry cutscene’s cutscene/ahead.js, at the press that
// goes into a world) asks for one by its path: the browser fetches the page and everything it
// imports, which for a world is its module, and the route finds it all there when it comes.
//
//   setPageLoaders({ [path]: () => import(…) }) → adds them (App.jsx, once)
//   pageAhead(path) → Promise: the page’s code fetched, or at once for a path with no loader;
//     a loader that fails is let go (the route will ask again, and say so itself)

const loaders = new Map();

export function setPageLoaders(map) {
  for (const [path, load] of Object.entries(map)) if (typeof load === 'function') loaders.set(path, load);
}

export function pageAhead(path) {
  const load = loaders.get(path);
  if (!load) return Promise.resolve();
  return Promise.resolve()
    .then(load)
    .then(
      () => undefined,
      () => undefined,
    );
}
