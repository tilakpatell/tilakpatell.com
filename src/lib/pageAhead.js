// A page’s code fetched ahead of its route, by its path. Only App.jsx may import a page
// (scripts/health/boundary-breaks.mjs), so it hands over the same loaders its lazy() routes use,
// and whoever knows a visit is coming (the entry cutscene’s cutscene/ahead.js, at the press that
// goes into a world) asks for one by its path: the browser fetches the page and everything it
// imports, which for a world is its module, and the route finds it all there when it comes.
//
//   setPageLoaders({ [path]: () => import(…) }) → adds them (App.jsx, once)
//     a loader may name a page’s deep parts too (the design’s lane C, 2026-12-13): it returns a list,
//     [import(page), import(world), () => import(scene)], each an import or a function that makes one,
//     all asked for at once, so they come together rather than one after another as each imports the next;
//     a path ending '/*' is every page one part deeper ('/c-137/*': a planet’s), the exact row first
//   pageAhead(path) → Promise: the page’s code fetched (every part a loader names), or at once for a
//     path with no loader; a loader or a part that fails is let go (the route will ask again, and say so).
//     Asked for once a path: a second press, or the entry cutscene asking after the map has, runs no loader
//     again; one that failed is asked again next time. A query on the path is not part of it
//   partsAhead([() => import(…), …]) → Promise: a list of parts with no page to them (a Middle-earth
//     chapter’s town and its scene, from the map already on the page), asked for at once, a failed one let go
//   mayFetchAhead({ ask, phone, three }) → whether a press may fetch a world ahead (pure): not where the
//     world gate would ask first (lib/device.js’s worldCheck(…).ask), not on a phone (Classic only), not with 3D off

const loaders = new Map();
const asked = new Map(); // the row’s key → its fetch, kept so a path is asked for once

export function setPageLoaders(map) {
  for (const [path, load] of Object.entries(map)) if (typeof load === 'function') loaders.set(path, load);
}

export const mayFetchAhead = ({ ask = false, phone = false, three = false } = {}) => Boolean(three && !ask && !phone);

// each part asked for now (a function is called, here, in the caller’s turn), and all of them waited for
const settle = (parts) =>
  Promise.allSettled(
    parts.map((part) => {
      if (typeof part !== 'function') return part;
      try {
        return part();
      } catch (e) {
        return Promise.reject(e);
      }
    }),
  );

export function partsAhead(parts) {
  if (!Array.isArray(parts) || !parts.length) return Promise.resolve();
  return settle(parts).then(() => undefined);
}

// the row for a path: its own, one part above ('/x/*'), or an inner wildcard ('/x/*/y')
function rowFor(path) {
  const at = String(path ?? '').split(/[?#]/)[0];
  if (loaders.has(at)) return at;
  const slash = at.lastIndexOf('/');
  if (slash <= 0) return null;
  const up = `${at.slice(0, slash)}/*`;
  if (loaders.has(up)) return up;
  const prev = at.lastIndexOf('/', slash - 1);
  if (prev >= 0) {
    const inner = `${at.slice(0, prev)}/*${at.slice(slash)}`;
    if (loaders.has(inner)) return inner;
  }
  return null;
}

export function pageAhead(path) {
  const key = rowFor(path);
  if (!key) return Promise.resolve();
  if (asked.has(key) && asked.get(key).load === loaders.get(key)) return asked.get(key).fetch;
  const load = loaders.get(key);
  const forget = () => {
    if (asked.get(key)?.load === load) asked.delete(key);
  };
  let got;
  try {
    got = load(); // (in the caller’s turn: the press itself asks, not a task after it)
  } catch {
    return Promise.resolve();
  }
  const fetch = (Array.isArray(got) ? settle(got).then((all) => all.some((r) => r.status === 'rejected') && forget()) : Promise.resolve(got).then(() => {}, forget)).then(
    () => undefined,
    () => undefined,
  );
  asked.set(key, { load, fetch });
  return fetch;
}
