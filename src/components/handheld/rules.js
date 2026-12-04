import { classicPathFor } from '../../lib/view';
import { byPath } from '../universe/universes';
import { flownAt, needsGpu, worldAt } from '../worlds/worlds';

// What a phone is shown (lib/handheld): the classic site, and for the
// universe and its worlds a card saying they need a bigger screen
// (BigScreen.jsx). Pure, so it can be tested.

// The places that are for bigger screens: the universe map (the front door
// and /universe/…), every world (worlds.js's flownAt) and Battlefront,
// which is bf2-web's engine on a page of its own (needsGpu).
export const bigScreenOnly = (pathname) => flownAt(pathname) || needsGpu(pathname);

// The place the card names: a world ("Hogwarts"), a Rick and Morty planet
// by its own name, or null for the universe as a whole.
export function placeName(pathname) {
  const moon = byPath(pathname);
  if (moon?.kind === 'moon' && moon.place) return moon.place;
  return worldAt(pathname)?.label ?? (needsGpu(pathname) ? 'Battlefront' : null);
}

// Where a phone asking for a big-screen place stays: the page it was on (a
// link tapped on the classic site goes nowhere), or, come straight from an
// address, that place's classic page (a station's own page, or home).
export const stayAt = (pathname, from = null) => (from && !bigScreenOnly(from) ? from : classicPathFor(pathname));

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
