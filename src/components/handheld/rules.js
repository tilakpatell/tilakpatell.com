import { matchRoutes } from 'react-router-dom';
import { classicPathFor } from '../../lib/view';
import { UNLISTED_WORLDS } from '../universe/online/whereKey';
import { byPath } from '../universe/universes';
import { WORLDS, needsGpu, worldAt } from '../worlds/worlds';

// What a phone is shown (lib/handheld): the classic site, and for the
// universe and its worlds a card saying they need a bigger screen
// (BigScreen.jsx). Pure, so it can be tested.

// Use the router's own decoding and case-insensitive matching for both
// addresses and tapped links. The unlisted world and the stream receiver
// are reachable by address even though neither appears on the map.
const worlds = new Set([...WORLDS.map((world) => world.to), '/universe', '/battlefront', ...UNLISTED_WORLDS, '/stream']);
const routes = [{ path: '/' }, ...Array.from(worlds, (to) => ({ path: `${to}/*` }))];
const match = (pathname) => matchRoutes(routes, { pathname })?.[0];
export const bigScreenOnly = (pathname) => Boolean(match(pathname));
// A world's page: one of those, and not the universe map itself. On a bigger
// screen it is the game alone, the site's bar put away (App.jsx marks
// html[data-world]; Nav.jsx leaves the view switch, on the HUD's glass).
const MAP = new Set(['/', '/universe/*']);
export const worldPage = (pathname) => {
  const m = match(pathname);
  return Boolean(m) && !MAP.has(m.route.path);
};
const placePath = (pathname) => (match(pathname)?.pathname ?? pathname).toLowerCase().replace(/\/+$/, '') || '/';

// The place the card names: a world ("Hogwarts"), a Rick and Morty planet
// by its own name, or null for the universe as a whole.
export function placeName(pathname) {
  const path = placePath(pathname);
  const moon = byPath(path);
  if (moon?.kind === 'moon' && moon.place) return moon.place;
  return worldAt(path)?.label ?? (needsGpu(path) ? 'Battlefront' : null);
}

// Where a phone asking for a big-screen place stays: the page it was on (a
// link tapped on the classic site goes nowhere), or, come straight from an
// address, that place's classic page (a station's own page, or home).
export const stayAt = (pathname, from = null) => (from && !bigScreenOnly(from) ? from : classicPathFor(placePath(pathname)));

// The address of a place on this site, to open on a bigger screen: the
// place asked for, or the universe.
export function linkFor(asked, origin = 'https://tilakpatell.com') {
  const path = asked && asked !== '/' ? asked : '/universe';
  return `${origin.replace(/\/$/, '')}/#${path}`;
}

// The path of an address on this site, as the hash router reads it ('#/galaxy'
// → '/galaxy'), or null for an address that goes elsewhere.
export function routeOf(href, here) {
  try {
    const url = new URL(href, here);
    const at = new URL(here);
    if (url.origin !== at.origin || url.pathname !== at.pathname) return null;
    // (a bare '#', or '#main', is no page: only '#/…' is)
    const path = url.hash.replace(/^#/, '').split('?')[0];
    return path.startsWith('/') ? path : null;
  } catch {
    return null;
  }
}
